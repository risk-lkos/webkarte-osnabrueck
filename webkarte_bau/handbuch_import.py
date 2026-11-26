# -*- coding: utf-8 -*-
"""Einmaliger Import des alten Theorieblocks (Whole Draft) in Kapiteldateien des Handbuchs.

    & "C:\\Users\\slidd\\miniforge3\\envs\\ox\\python.exe" -m webkarte_bau.handbuch_import [--ueberschreiben]

Der Wortlaut bleibt erhalten (Festlegung des Nutzers vom 26.11.2026). Angeglichen werden nur Begriffe, die die
abgegebene Fassung anders fuehrt (Verbindungsbedeutung, Standortbetroffenheit); Arbeitsnotizen in Ueberschriften,
Obsidian-Markierungen und Abbildungsverweise von pandoc-crossref werden bereinigt. Belege ohne Seitenangabe erhalten
die Seite aus ``Literaturverweise.md``, wenn dort derselbe Citekey mit einer Aussage steht, die dem Satz im
Theorieblock hinreichend gleicht. Jede Aenderung steht in ``_Import_Theorie_Pruefliste.md`` im Handbuch-Ordner.
Bestehende Kapiteldateien werden nur mit ``--ueberschreiben`` ersetzt, damit Handarbeit nicht verloren geht.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime
from pathlib import Path

from webkarte_bau.handbuch import HB_MD, MA

WHOLE_DRAFT = MA / "02_Theorie" / "Theoriekapitel_MA" / "Draft" / "Whole Draft.md"
LITERATURVERWEISE = MA / "00_Drafts" / "Literatur" / "Literaturverweise.md"
PRUEFLISTE = HB_MD / "_Import_Theorie_Pruefliste.md"
MIN_WOERTER = 110            # kuerzere Abschnitte werden mit dem folgenden zu einer Folie zusammengelegt

KAPITEL = [
    {"datei": "50_Strassennetze.md", "id": "theorie-strasse", "titel": "Straßennetze", "reihenfolge": 50,
     "kurz": "Was Straßen sind, wie sich Straßennetze als Graphen beschreiben lassen, was ländliche von urbanen Netzen unterscheidet und welche Herausforderungen auf sie zukommen.",
     "von": r"^## Was sind Straßen", "bis": r"^## Road Network Performance"},
    {"datei": "51_Road_Network_Performance.md", "id": "theorie-rnp", "titel": "Road Network Performance", "reihenfolge": 51,
     "kurz": "Die Konzepte, mit denen die Forschung die Leistungsfähigkeit von Straßennetzen beschreibt: Konnektivität, Redundanz, Zuverlässigkeit, Robustheit, Erreichbarkeit und Vulnerabilität.",
     "von": r"^## Road Network Performance", "bis": r"^### Resilienz\s*$"},
    {"datei": "52_Resilienz_und_Risiko.md", "id": "theorie-resilienz", "titel": "Resilienz und Risiko", "reihenfolge": 52,
     "kurz": "Herkunft und Spielarten der Resilienz, die Ball-und-Tal-Heuristik, das Verhältnis von Resilienz und Vulnerabilität und der Risikobegriff.",
     "von": r"^### Resilienz\s*$", "bis": r"^## Netzwerkresilienz und kritische Infrastruktur"},
    {"datei": "53_Kritische_Infrastruktur.md", "id": "theorie-kritis", "titel": "Kritische Infrastruktur", "reihenfolge": 53,
     "kurz": "Straßennetze als kritische Infrastruktur und komplexes System, ihre Versagensmodi und der Wechsel vom Fail-Safe zum Safe-to-Fail.",
     "von": r"^## Netzwerkresilienz und kritische Infrastruktur", "bis": r"^## Komplexe Klimarisiken"},
    {"datei": "54_Komplexe_Klimarisiken.md", "id": "theorie-klimarisiken", "titel": "Komplexe Klimarisiken", "reihenfolge": 54,
     "kurz": "Das Framework von Simpson et al.: vom IPCC-Risikobegriff zu vier interagierenden Determinanten, Compound Events und die Zuordnung zum Straßennetz.",
     "von": r"^## Komplexe Klimarisiken", "bis": None},
]

# Zeilen mit diesen Arbeitsnotizen fallen beim Import ganz weg
ARBEITSNOTIZEN = ["Erst Methodik schreiben und anwenden"]

# Folientitel: Arbeitsnotizen und englische Doppeltitel weg
TITEL = {
    "Was sind Straßen? – Historische Einordnung und Funktion": "Was sind Straßen?",
    "hier einfügen von Ball Tall Heuristikbild": "Die Ball-und-Tal-Heuristik",
    "RISK-Framework Grundlage: Vom IPCC AR5 zum AR6": "Vom IPCC AR5 zum AR6",
    "Von der Konzeption zur Anwendung: Weiterentwicklung des Frameworks": "Von der Konzeption zur Anwendung",
    "Synthese: Das Simpson-Framework als analytisches Gerüst": "Das Simpson-Framework als analytisches Gerüst",
    "Die vier Komponenten: Gefahr, Exposition, Verwundbarkeit, Reaktion": "Die vier Determinanten",
    "Komplexe Klimarisiken: Framework und Anwendungsperspektive": "Komplexe Klimarisiken",
    "Netzwerkresilienz und kritische Infrastruktur": "Netzwerkresilienz und kritische Infrastruktur",
}

# Kartenansichten und Schaubilder fuer einzelne Folien (nach bereinigtem Titel)
FOLIEN_ZUSATZ = {
    "Eigenschaften ländlicher Straßennetze": "karte: {leer: true, kontext: gesamt_dunkel, ebenen: [gemeinden]}",
    "Redundanz": "karte: {preset: importance_quintil}",
    "Erreichbarkeit": "karte: {preset: importance_grau}",
    "Vulnerabilität im Kontext von Straßennetzen (RNP)": "karte: {preset: importance_grau}",
    "Die Ball-und-Tal-Heuristik": "schaubild: {typ: balltal}",
    "Die vier Determinanten": "schaubild: {typ: simpson}\nkarte: {preset: belastungsprofil}",
    "Compound Events": "karte: {preset: belastungsprofil}",
    "Zuordnung der vier Determinanten": "schaubild: {typ: simpson}\nkarte: {preset: belastungsprofil}",
}

# Begriffe der abgegebenen Fassung (Reihenfolge wichtig: Spezielles vor Allgemeinem)
ERSETZUNGEN = [
    (r"die Konzepte Verbindungsbedeutung \(\*Link Importance\*\) und Expositionsgefährdung \(\*Site Exposure\*\)",
     "die Konzepte Verbindungsbedeutung (link importance) und Standortbetroffenheit (site exposure)"),
    (r"Konzepte der \*Link Importance\* und \*Site Exposure\*", "Konzepte der Verbindungsbedeutung (link importance) und der Standortbetroffenheit (site exposure)"),
    (r"(?<=[.:] )\*Link Importance\* fragt", "Die Verbindungsbedeutung fragt"),
    (r"(?<=[.:] )\*Site Exposure\* fragt", "Die Standortbetroffenheit fragt"),
    (r"von \*Link Importance\* und \*Site Exposure\*", "von Verbindungsbedeutung und Standortbetroffenheit"),
    (r"Konzepte der Link Importance und Site Exposure", "Konzepte der Verbindungsbedeutung und der Standortbetroffenheit"),
    (r"\*Link Importance\*", "Verbindungsbedeutung"),
    (r"\*Site Exposure\*", "Standortbetroffenheit"),
    (r"Link[ -]Importance", "Verbindungsbedeutung"),
    (r"Site[ -]Exposure", "Standortbetroffenheit"),
    (r"Expositionsgefährdung", "Standortbetroffenheit"),
]

STOPP = set("""aber alle allem allen aller alles also auch auf aus bei beim bereits beide beiden bis bzw dabei damit
dann darauf daran darin darüber dass dazu dem den denen der deren des dessen die dies diese diesem diesen dieser dieses
doch dort durch eine einem einen einer eines einige eines etwa für gegen hier ihre ihrem ihren ihrer ihres immer indem
innerhalb insbesondere jedoch kann können könnte mehr nach nicht noch nur ob oder ohne sehr sein seine seinem seinen seiner
sich sie sind so sowie über um und unter vom von vor während was weil welche welchen welcher wenn werden wird wie wieder
wo zu zum zur zwar zwischen sodass somit""".split())


def _norm(s: str) -> str:
    return s.lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")


def _tokens(s: str) -> set[str]:
    s = re.sub(r"\[[^\]]*@[^\]]*\]", " ", s)
    s = re.sub(r"[*_`=]", " ", s)
    return {w for w in re.findall(r"[a-zäöüß0-9]{4,}", s.lower()) if w not in STOPP and _norm(w) not in STOPP}


def literaturverweise() -> dict[str, list[dict]]:
    """Citekey -> [{claim, seite, tokens}] aus der Tabelle Literaturverweise.md."""
    aus: dict[str, list[dict]] = {}
    if not LITERATURVERWEISE.exists():
        return aus
    for z in LITERATURVERWEISE.read_text(encoding="utf-8").splitlines():
        if not z.startswith("|") or set(z.replace("|", "").strip()) <= {"-", " ", ":"}:
            continue
        c = [x.strip() for x in z.strip().strip("|").split("|")]
        if len(c) < 3 or c[0] == "Claim":
            continue
        seite = c[2].strip()
        if not seite:
            continue
        for key in re.findall(r"@([A-Za-z0-9_:\-]+)", c[1]):
            aus.setdefault(key, []).append({"claim": c[0], "seite": seite, "tokens": _tokens(c[0])})
    return aus


def _satz_um(text: str, pos: int) -> str:
    a = max(text.rfind(". ", 0, pos), text.rfind("\n", 0, pos))
    b = text.find(". ", pos)
    return text[a + 1: b if b > 0 else len(text)]


def seiten_ergaenzen(text: str, lv: dict, log: list[str]) -> tuple[str, int, int]:
    """Belege ohne Seitenangabe: Seite aus der Literaturverweis-Tabelle, wenn die Aussage passt."""
    gesetzt = offen = 0

    def ersetzen(m):
        nonlocal gesetzt, offen
        inhalt = m.group(1)
        satz = _satz_um(text, m.start())
        st = _tokens(satz)
        teile = []
        for teil in inhalt.split(";"):
            t = teil.strip()
            km = re.match(r"^(-?)@([A-Za-z0-9_:\-]+)$", t)
            if not km or km.group(2).startswith(("fig:", "tbl:", "sec:", "eq:")):
                teile.append(t)
                continue
            key = km.group(2)
            best, bs = None, 0.0
            for kandidat in lv.get(key, []):
                ct = kandidat["tokens"]
                if not ct or not st:
                    continue
                gemeinsam = len(st & ct)
                dice = 2 * gemeinsam / (len(st) + len(ct))
                if gemeinsam >= 4 and dice > bs:
                    best, bs = kandidat, dice
            if best and bs >= 0.42:
                seite = best["seite"].replace("S.", "").strip()
                teile.append(f"{t}{{{seite}}}")
                gesetzt += 1
                log.append(f"`{key}` → Seite {seite} (Ähnlichkeit {bs:.2f}): „{satz.strip()[:110]}…“ ≈ „{best['claim'][:110]}…“")
            else:
                teile.append(t)
                offen += 1
        return "[" + "; ".join(teile) + "]"

    neu = re.sub(r"\[((?:-?@[A-Za-z0-9_:\-]+)(?:\s*;\s*-?@[A-Za-z0-9_:\-]+)*)\]", ersetzen, text)
    return neu, gesetzt, offen


def bereinigen(text: str, log: list[str]) -> str:
    text = re.sub(r"%%.*?%%", "", text, flags=re.S)
    # Hervorhebungen duerfen ein einzelnes = enthalten (etwa eine Formel im Absatz), nur kein ==
    hervor = r"==((?:(?!==)[^\n])+)=="
    n = len(re.findall(hervor, text))
    if n:
        log.append(f"{n} Obsidian-Hervorhebungen (==…==) entfernt, Text bleibt")
        text = re.sub(hervor, r"\1", text)
    for notiz in ARBEITSNOTIZEN:
        zeilen = [z for z in text.splitlines() if notiz in z]
        if zeilen:
            log.append(f"Arbeitsnotiz entfernt: „{zeilen[0].strip()[:80]}“")
            text = "\n".join(z for z in text.splitlines() if notiz not in z)
    for muster in (r"\(siehe Abbildung @fig:[\w-]+\)\s*", r"\(vgl\. Abbildung @fig:[\w-]+\)\s*"):
        n = len(re.findall(muster, text))
        if n:
            log.append(f"{n}× Abbildungsverweis „{muster[3:16]}…“ entfernt")
            text = re.sub(muster, "", text)
    text = re.sub(r"\s+([.,;:])", r"\1", text.replace(" )", ")"))
    text = re.sub(r"\{#fig:[\w-]+\}", "", text)
    for alt, neu in ERSETZUNGEN:
        n = len(re.findall(alt, text))
        if n:
            log.append(f"{n}× „{alt.replace(chr(92), '')[:60]}“ → „{neu}“")
            text = re.sub(alt, neu, text)
    return text


def abschnitte(text: str) -> list[tuple[int, str, str]]:
    """(Ebene, Titel, Text) je Ueberschrift ab Ebene 2."""
    aus, ebene, titel, zeilen = [], None, None, []
    for z in text.splitlines():
        m = re.match(r"^(#{2,6})\s+(.+?)\s*$", z)
        if m:
            if titel is not None:
                aus.append((ebene, titel, "\n".join(zeilen).strip()))
            ebene, titel, zeilen = len(m.group(1)), m.group(2).strip(), []
        else:
            zeilen.append(z)
    if titel is not None:
        aus.append((ebene, titel, "\n".join(zeilen).strip()))
    return aus


def titel_bereinigen(t: str, log: list[str]) -> str:
    if t in TITEL:
        if TITEL[t] != t:
            log.append(f"Folientitel „{t}“ → „{TITEL[t]}“")
        return TITEL[t]
    neu = re.sub(r"\s+-\s+hier.*$", "", t)
    neu = re.split(r"\s+[–-]\s+", neu)[0].strip()
    if neu != t:
        log.append(f"Folientitel „{t}“ → „{neu}“")
    return neu


def kapitel_bauen(k: dict, text: str, lv: dict) -> tuple[str, list[str]]:
    log: list[str] = []
    text = bereinigen(text, log)
    teile = abschnitte(text)
    folien: list[dict] = []
    for ebene, titel, body in teile:
        titel = titel_bereinigen(titel, log)
        woerter = len(body.split())
        if folien and folien[-1]["woerter"] < MIN_WOERTER:
            # zu kurze vorige Folie: dieser Abschnitt kommt als Zwischenueberschrift dazu
            folien[-1]["md"] += f"\n\n### {titel}\n\n{body}"
            folien[-1]["woerter"] += woerter
            continue
        folien.append({"titel": titel, "md": body, "woerter": woerter})
    md_teile = []
    seiten_log: list[str] = []
    gesetzt = offen = 0
    for f in folien:
        body, g, o = seiten_ergaenzen(f["md"], lv, seiten_log)
        gesetzt += g
        offen += o
        zusatz = FOLIEN_ZUSATZ.get(f["titel"])
        block = f"```handbuch\n{zusatz}\n```\n\n" if zusatz else ""
        if f["titel"] == "Die Ball-und-Tal-Heuristik" and "theo_resilienz_ball_tal" not in body:
            body += "\n\n![Ball-und-Tal-Heuristik der Resilienz aus der Arbeit. Quelle: eigene Darstellung.](theo_resilienz_ball_tal.png)"
        md_teile.append(f"## {f['titel']}\n\n{block}{body.strip()}\n")
    q = lambda s: json.dumps(s, ensure_ascii=False)                        # noqa: E731  (YAML-sicherer String)
    kopf = ("---\n"
            f"id: {k['id']}\ntitel: {q(k['titel'])}\nteil: Theorie\nreihenfolge: {k['reihenfolge']}\n"
            f"kurz: {q(k['kurz'])}\n"
            "karte: {leer: true, kontext: gesamt, basemap: topplus_grau, ansicht: landkreis}\n"
            f"quelle: {q('alter Theorieblock (Whole Draft.md, 22.06.2026), Wortlaut mit angeglichenen Begriffen')}\n"
            "---\n\n")
    log.append(f"{len(folien)} Folien, Seiten ergänzt bei {gesetzt} Belegen, ohne Seite geblieben: {offen}")
    return kopf + "\n".join(md_teile), log + seiten_log


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Theorieblock ins Handbuch importieren")
    ap.add_argument("--ueberschreiben", action="store_true")
    args = ap.parse_args(argv)
    roh = WHOLE_DRAFT.read_text(encoding="utf-8")
    zeilen = roh.splitlines()
    lv = literaturverweise()
    bericht = [f"# Prüfliste: Import des alten Theorieblocks\n",
               f"Erzeugt am {datetime.now():%d.%m.%Y %H:%M} aus `{WHOLE_DRAFT.name}`. Literaturverweise mit Seite: "
               f"{sum(len(v) for v in lv.values())} Aussagen zu {len(lv)} Citekeys.\n",
               "Jede Seitenangabe beruht auf einer Aussage derselben Quelle in `Literaturverweise.md`, die dem Satz im "
               "Theorieblock ähnelt. Die Ähnlichkeit (Dice-Koeffizient der Inhaltswörter) steht dabei. Bitte die Zuordnungen "
               "mit niedriger Ähnlichkeit gegenlesen.\n"]
    for k in KAPITEL:
        a = next(i for i, z in enumerate(zeilen) if re.match(k["von"], z))
        b = next((i for i, z in enumerate(zeilen) if i > a and k["bis"] and re.match(k["bis"], z)), len(zeilen))
        md, log = kapitel_bauen(k, "\n".join(zeilen[a:b]), lv)
        ziel = HB_MD / k["datei"]
        if ziel.exists() and not args.ueberschreiben:
            bericht.append(f"## {k['titel']}\n\nDatei `{k['datei']}` besteht schon und bleibt unverändert (ohne --ueberschreiben).\n")
            continue
        ziel.write_text(md, encoding="utf-8", newline="\n")
        bericht.append(f"## {k['titel']} (`{k['datei']}`)\n\n" + "\n".join(f"- {z}" for z in log) + "\n")
        print(f"{k['datei']}: {log[-len(log)] if log else ''}")
    PRUEFLISTE.write_text("\n".join(bericht), encoding="utf-8", newline="\n")
    print(f"Prüfliste: {PRUEFLISTE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
