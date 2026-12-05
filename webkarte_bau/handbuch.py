# -*- coding: utf-8 -*-
"""Handbuch der Web-Karte: Markdown-Kapitel aus dem Obsidian-Vault -> ``docs/data/handbuch/*.json``.

Die Texte werden in Obsidian gepflegt, je Kapitel eine Datei im Ordner ``Webkarte_Handbuch`` der Arbeit:

    ---
    id: worum
    titel: Worum es geht
    teil: Einstieg
    reihenfolge: 20
    kurz: Ein Satz fuer die Kachel.
    karte: {kontext: gesamt, basemap: topplus_grau, ansicht: landkreis}
    ---
    Text vor der ersten Folie (optional) wird zur Folie "Überblick".

    ## Titel der Folie
    ```handbuch
    karte: {preset: heat_index}
    schaubild: {typ: canvas, quelle: Forschungsablauf_Mixed-Methods_C-M112_v1}
    ```
    Fliesstext mit Belegen [@key, 12], Kartenlinks [Text](karte:preset=heat_index) und
    Begriffen [Text](begriff:redundanz).

Alle Kapitel gehen in einem pandoc-Lauf mit citeproc durch (Bibliothek und GEO-UOS-Zitierstil wie beim
PDF-Export der Arbeit). Belege werden zu ``<span class="citation" data-cites=...>``, die Literatureintraege
landen in ``literatur.json``. Bilder werden aus dem Vault kopiert und verkleinert. Ein Pruefbericht
``_Pruefbericht.md`` im selben Ordner listet offene Belege, ungueltige Karten- und Begriffsverweise sowie
Treffer der Begriffs- und Anonymisierungspruefung. Die Suchlisten dafuer liegen ebenfalls im Vault
(``_Begriffsabgleich.md``, ``_Anonymisierung.md``) und nicht im oeffentlichen Repository.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import unicodedata
from datetime import datetime
from pathlib import Path

import yaml
from bs4 import BeautifulSoup, NavigableString

from . import quellen_themen

HIER = Path(__file__).resolve().parents[1]
DOCS = HIER / "docs"
ZIEL = DOCS / "data" / "handbuch"
BILDER_ZIEL = ZIEL / "bilder"

MA = Path(r"C:\Obsidian\MyAwesomeLife\6_Full_Notes_Zettelkasten_Atomic_Notes\0_Masterarbeit")
HB_MD = MA / "Webkarte_Handbuch"
BIB = Path(r"C:\Obsidian\MyAwesomeLife\new_my_lib9.bib")
CSL = MA / "00_Drafts" / "Literatur" / "uni-osnabrueck-geographie.csl"
BILDQUELLEN = [HB_MD / "bilder", Path(r"C:\Obsidian\MyAwesomeLife\2-source_material")]
BILD_MAX_PX = 2400

MARKE = "HB"
SONDERTYPEN = {"bedienung", "glossar"}
SCHAUBILD_MD = HB_MD / "schaubilder"
SCHAUBILD_ZIEL = ZIEL / "schaubilder"
# Schaubild-Typen und die Datendatei in schaubilder/, die sie brauchen (None = rechnet mit den Kartendaten)
SCHAUBILD_TYPEN = {"canvas": None, "balltal": None, "simpson": "simpson", "dijkstra": "beispielnetz",
                   "perzentil": None, "verschneidung": None, "hschema": "hschema", "komposit": "komposit",
                   "belastungsprofil": None, "rechenweg": None, "trichter": None, "failsafe": None,
                   "leistungskurve": None, "compound": None, "abtastung": None, "netzform": None,
                   "risikomatrix": None, "stufenfolge": "simpson", "rundgang": "rundgang",
                   "quellen": "quellen_themen"}
SCHAUBILD_MODI = {"dijkstra": {"saum", "vereinfachen", "dijkstra", "sperren", "mittel"},
                  "hschema": {"pluvial", "fluvial"}, "komposit": {"stapel", "puffer"},
                  "verschneidung": {"pluvial", "fluvial", "hitze", "compound_hitze"},
                  "perzentil": {"importance", "pluvial", "hitze"},
                  "rechenweg": {"pluvial", "fluvial", "hitze"},
                  "leistungskurve": {"robustheit", "vulnerabilitaet", "zuverlaessigkeit", "resilienz", "zyklus"},
                  "compound": {"allgemein", "hitze", "aggregation"},
                  "abtastung": {"pluvial", "fluvial"},
                  "netzform": {"vergleich", "graph"},
                  "risikomatrix": {"matrix", "strategien", "konditional"},
                  "stufenfolge": {"ar4", "srex", "ar5", "luecken", "simpson"},
                  "simpson": {"bluete", "wechsel"},
                  "rundgang": {"achsen", "versiegelung", "gewaesser"},
                  "quellen": {"netz", "matrix", "upset", "sehnen"}}
# Quellen und Themen: Zuordnung (YAML-Block) und eigener Pruefbericht im Vault, siehe quellen_themen.py
THEMENZUORDNUNG = HB_MD / "_Themenzuordnung.md"
QUELLEN_BERICHT = HB_MD / "_Pruefbericht_Quellen.md"
# Rechenweg je Kante: Index = Perzentilrang Verbindungsbedeutung x Perzentilrang Gefahr (Datei, Spalten)
RECHENWEG = {
    "Starkregen": ("attr_pluvial.json", "imp_pct_pluvial", "attr_pluvial.json", "dv_pct", "vi_pct"),
    "Flusshochwasser": ("attr_fluvial.json", "imp_pct_nb", "attr_fluvial.json", "haz_pct_nb", "vi_pct_fluvial"),
    "Hitze": ("attr_importance.json", "imp_pct", "attr_heat.json", "heat_pct", "vi_pct_heat"),
}
SEITEN = {"top", "bottom", "left", "right"}


def _slug(text: str) -> str:
    t = unicodedata.normalize("NFKD", text.lower().replace("ß", "ss"))
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t[:48] or "folie"


def _bildname(name: str) -> str:
    stamm, _, endung = name.rpartition(".")
    return f"{_slug(stamm)}.{endung.lower()}"


def kapitel_lesen(pfad: Path) -> dict:
    roh = pfad.read_text(encoding="utf-8")
    kopf, body = {}, roh
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n?", roh, re.S)
    if m:
        kopf = yaml.safe_load(m.group(1)) or {}
        body = roh[m.end():]
    body = re.sub(r"%%.*?%%", "", body, flags=re.S)                      # Obsidian-Kommentare
    body = re.sub(r"!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]", lambda mm: f"![]({mm.group(1).strip().replace(' ', '%20')})", body)
    kopf.setdefault("id", _slug(pfad.stem))
    kopf.setdefault("titel", pfad.stem)
    kopf["datei"] = pfad.name
    kopf["body"] = body
    return kopf


def folien_teilen(body: str, kapitel_titel: str) -> list[dict]:
    """Zerlegt den Kapiteltext an den Ueberschriften zweiter Ebene."""
    folien, aktuell = [], {"titel": None, "zeilen": []}
    for zeile in body.splitlines():
        m = re.match(r"^##\s+(.+?)\s*$", zeile)
        if m and not zeile.startswith("###"):
            folien.append(aktuell)
            aktuell = {"titel": m.group(1).strip(), "zeilen": []}
        else:
            aktuell["zeilen"].append(zeile)
    folien.append(aktuell)
    aus, ids = [], set()
    for f in folien:
        md = "\n".join(f["zeilen"])
        meta = {}
        mm = re.search(r"```handbuch\s*\n(.*?)\n```", md, re.S)
        if mm:
            meta = yaml.safe_load(mm.group(1)) or {}
            md = md[:mm.start()] + md[mm.end():]
        if f["titel"] is None:
            if not md.strip():
                continue
            f["titel"] = "Überblick"
        fid = str(meta.get("id") or _slug(f["titel"]))
        while fid in ids:
            fid += "-2"
        ids.add(fid)
        aus.append({"id": fid, "titel": f["titel"], "md": md.strip(), "meta": meta})
    return aus


def _pandoc(md: str) -> tuple[str, list[str]]:
    cmd = ["pandoc", "-f", "markdown", "-t", "html5", "--wrap=none", "-M", "lang=de-DE"]
    if BIB.exists() and CSL.exists():
        cmd += ["--citeproc", "--bibliography", str(BIB), "--csl", str(CSL)]
    r = subprocess.run(cmd, input=md.encode("utf-8"), capture_output=True)
    if r.returncode != 0:
        raise RuntimeError("pandoc: " + r.stderr.decode("utf-8", "replace"))
    warn = [z for z in r.stderr.decode("utf-8", "replace").splitlines() if z.strip()]
    return r.stdout.decode("utf-8"), warn


def _text(html: str) -> str:
    return re.sub(r"\s+", " ", BeautifulSoup(html, "html.parser").get_text(" ")).strip()


def _liste_aus_md(pfad: Path) -> list[str]:
    """Suchbegriffe aus einer Vault-Datei: Listenpunkte '- Begriff' oder erste Tabellenspalte."""
    if not pfad.exists():
        return []
    aus = []
    for z in pfad.read_text(encoding="utf-8").splitlines():
        z = z.strip()
        if z.startswith("- "):
            aus.append(z[2:].strip())
        elif z.startswith("|") and not set(z.replace("|", "").strip()) <= {"-", " ", ":"}:
            zellen = [c.strip() for c in z.strip("|").split("|")]
            if zellen and zellen[0] and zellen[0].lower() not in {"falsch", "begriff"}:
                aus.append(zellen[0])
    return [a for a in aus if a]


def _treffer(begriff: str, text: str) -> int:
    """Fundstellen eines Begriffs als ganzes Wort. Grossgeschriebene Begriffe (Substantive) nur in dieser
    Schreibung, damit die gewollte englische Erstnennung in Kleinschreibung, etwa (link importance), nicht anschlaegt."""
    muster = r"(?<![\wäöüß])" + re.escape(begriff) + r"(?![\wäöüß])"
    flags = 0 if begriff[:1].isupper() else re.IGNORECASE
    return len(re.findall(muster, text, flags))


def _begriffsabgleich() -> list[tuple[str, str, str]]:
    pfad = HB_MD / "_Begriffsabgleich.md"
    if not pfad.exists():
        return []
    aus = []
    for z in pfad.read_text(encoding="utf-8").splitlines():
        if not z.strip().startswith("|") or set(z.replace("|", "").strip()) <= {"-", " ", ":"}:
            continue
        c = [x.strip() for x in z.strip().strip("|").split("|")]
        if len(c) >= 2 and c[0] and c[0].lower() != "falsch":
            aus.append((c[0], c[1], c[2] if len(c) > 2 else ""))
    return aus


def _bilder(html: str, warnungen: list[str], ort: str) -> str:
    soup = BeautifulSoup(html, "html.parser")
    for img in soup.find_all("img"):
        src = img.get("src", "")
        if src.startswith(("http:", "https:", "data:")):
            continue
        name = Path(re.sub(r"%20", " ", src)).name
        quelle = next((q / name for q in BILDQUELLEN if (q / name).exists()), None)
        if quelle is None:
            warnungen.append(f"{ort}: Bild nicht gefunden: {name}")
            continue
        ziel_name = _bildname(name)
        ziel = BILDER_ZIEL / ziel_name
        BILDER_ZIEL.mkdir(parents=True, exist_ok=True)
        if not ziel.exists() or ziel.stat().st_mtime < quelle.stat().st_mtime:
            # Original uebernehmen; nur sehr breite Bilder verkleinern, und nur wenn die Datei dadurch kleiner wird
            shutil.copyfile(quelle, ziel)
            try:
                from PIL import Image
                with Image.open(quelle) as im:
                    if im.width > BILD_MAX_PX:
                        klein = im.resize((BILD_MAX_PX, round(im.height * BILD_MAX_PX / im.width)), Image.LANCZOS)
                        tmp = ziel.with_suffix(".tmp" + ziel.suffix)
                        klein.save(tmp, optimize=True)
                        if tmp.stat().st_size < ziel.stat().st_size:
                            tmp.replace(ziel)
                        else:
                            tmp.unlink()
            except Exception:                                            # noqa: BLE001
                pass
        img["src"] = f"./data/handbuch/bilder/{ziel_name}"
        img["data-hb-bild"] = ziel_name
        img["loading"] = "eager"
        if not img.get("alt"):
            img["alt"] = ""
    return str(soup)


# Begriffe automatisch verlinken (wie Wikipedia): erste Nennung je Folie bzw. je Erklaerung eines Canvas-Knotens.
# Die Wortformen stehen in glossar.json unter begriffe[k].formen, dieselben nutzt glossar.js fuer die Glossartexte.
AUTO_AUSLASSEN = {"a", "code", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "script", "style", "button", "sup", "math"}


def _begriff_muster() -> tuple[re.Pattern | None, list[str]]:
    b = json.loads((DOCS / "data" / "glossar.json").read_text(encoding="utf-8")).get("begriffe", {})
    teile = sorted(((f, k) for k, e in b.items() for f in e.get("formen", [])), key=lambda x: -len(x[0]))
    if not teile:
        return None, []
    rx = re.compile(r"(?<![\w-])(?:" + "|".join(f"({f})" for f, _ in teile) + r")(?![\w])", re.I)
    return rx, [k for _, k in teile]


def _begriffe_verlinken(html: str, muster: tuple) -> tuple[str, int]:
    """Setzt <a href="begriff:k" class="hb-auto"> um die erste Nennung jedes Begriffs. Von Hand gesetzte
    Begriffslinks zaehlen als Nennung. Ausgelassen werden Links, Ueberschriften, Code, Formeln und Belege."""
    rx, keys = muster
    if not rx or not html:
        return html, 0
    soup = BeautifulSoup(html, "html.parser")
    gesehen = {a["href"].split(":", 1)[1] for a in soup.find_all("a", href=True) if a["href"].startswith("begriff:")}
    n = 0
    for knoten in list(soup.find_all(string=True)):
        if type(knoten) is not NavigableString:                              # Kommentare, CDATA usw.
            continue
        if any(p.name in AUTO_AUSLASSEN or {"citation", "math"} & set(p.get("class") or []) for p in knoten.parents if p.name):
            continue
        text, teile, pos = str(knoten), [], 0
        for m in rx.finditer(text):
            k = keys[next(i for i, x in enumerate(m.groups()) if x is not None)]
            if k in gesehen:
                continue
            gesehen.add(k)
            a = soup.new_tag("a", href=f"begriff:{k}")
            a["class"] = "hb-auto"
            a.string = m.group(0)
            teile += [NavigableString(text[pos:m.start()]), a]
            pos = m.end()
            n += 1
        if teile:
            teile.append(NavigableString(text[pos:]))
            knoten.replace_with(*teile)
    return str(soup), n


def _links_pruefen(html: str, kontext: dict, warnungen: list[str], ort: str) -> None:
    soup = BeautifulSoup(html, "html.parser")
    for a in soup.find_all("a"):
        href = a.get("href", "")
        if href.startswith("karte:"):
            warnungen += [f"{ort}: {w}" for w in karte_pruefen(_karte_aus_link(href), kontext)]
        elif href.startswith("begriff:"):
            k = href.split(":", 1)[1]
            if k not in kontext["begriffe"]:
                warnungen.append(f"{ort}: Begriff unbekannt: {k}")
        elif href.startswith("kapitel:"):
            kid = href.split(":", 1)[1].split("#")[0]
            if kid not in kontext["kapitel"]:
                warnungen.append(f"{ort}: Kapitelverweis unbekannt: {kid}")


def _karte_aus_link(href: str) -> dict:
    aus = {}
    for teil in href.split(":", 1)[1].split("&"):
        if "=" in teil:
            k, v = teil.split("=", 1)
            aus[k] = v.split(",") if k == "ebenen" else v
    return aus


def karte_pruefen(k: dict | None, kontext: dict) -> list[str]:
    if not k:
        return []
    aus = []
    if k.get("preset") and k["preset"] not in kontext["presets"]:
        aus.append(f"Preset unbekannt: {k['preset']}")
    if k.get("variable") and k["variable"] not in kontext["variablen"]:
        aus.append(f"Variable unbekannt: {k['variable']}")
    if k.get("basemap") and k["basemap"] not in kontext["basemaps"]:
        aus.append(f"Hintergrund unbekannt: {k['basemap']}")
    for e in k.get("ebenen") or []:
        if e not in kontext["ebenen"]:
            aus.append(f"Ebene unbekannt: {e}")
    if k.get("kontext") and k["kontext"] not in {"aktiv", "gesamt", "gesamt_dunkel", "aktiv_dunkel", "keiner"}:
        aus.append(f"Kontextnetz unbekannt: {k['kontext']}")
    # menge: {spalte: wert} blendet nur die Kanten ein, die alle Bedingungen erfuellen
    menge = k.get("menge")
    if menge is not None:
        if not isinstance(menge, dict) or not menge:
            aus.append("menge muss eine Zuordnung Spalte: Wert sein")
        else:
            for sp in menge:
                if sp not in kontext["spalten"]:
                    aus.append(f"Spalte unbekannt in menge: {sp}")
    # klassen: nur diese Klassen der kategorialen Variable zeigen
    if k.get("klassen") is not None:
        var = k.get("variable") or kontext["preset_variable"].get(k.get("preset"))
        werte = kontext["werte"].get(var)
        if not werte:
            aus.append(f"klassen braucht eine kategoriale Variable, gefunden: {var}")
        else:
            for w in k["klassen"]:
                if str(w) not in werte:
                    aus.append(f"Klasse unbekannt für {var}: {w}")
    if "kante" in k:
        aus += _kante_pruefen(k.get("kante"), kontext)
    return aus


def _spalten_laden(datei: str, spalten: list[str]) -> dict[str, dict]:
    """Kompakte Attributtabelle der Karte -> {spalte: {kanten_id: wert}} (nur belegte Werte)."""
    t = json.loads((DOCS / "data" / datei).read_text(encoding="utf-8"))
    ids, aus = t["id"], {}
    for sp in spalten:
        roh = t["spalten"].get(sp)
        if roh is None:
            aus[sp] = {}
        elif isinstance(roh, list):
            aus[sp] = {ids[i]: v for i, v in enumerate(roh) if v is not None}
        else:
            w = roh["w"]
            aus[sp] = {ids[i]: (w[k] if isinstance(w, list) else w) for k, i in enumerate(roh["i"])}
    return aus


def rechenweg_pruefen() -> tuple[list[str], list[str]]:
    """Prueft je Gefahr, dass Rang x Rang den gespeicherten Index ergibt und jeder Rang ganz- oder halbzahlig ist.
    Das Schaubild rechnet dasselbe Produkt im Browser nach."""
    zeilen, warnungen = [], []
    for gefahr, (f_imp, c_imp, f_haz, c_haz, c_idx) in RECHENWEG.items():
        a = _spalten_laden(f_imp, [c_imp])[c_imp]
        b = _spalten_laden(f_haz, [c_haz, c_idx])
        h, idx = b[c_haz], b[c_idx]
        n = len(idx)
        fehlt = [k for k in idx if k not in a or k not in h]
        abw = max((abs(a[k] * h[k] - v) for k, v in idx.items() if k in a and k in h), default=0.0)
        schief = 0
        for werte in (a, h):
            for k in idx:
                if k in werte:
                    r = werte[k] * n
                    if abs(r - round(r * 2) / 2) > 0.02:
                        schief += 1
        zeilen.append(f"{gefahr}: {n} Kanten, größte Abweichung Rang × Rang zum Index {abw:.1e}, "
                      f"{len(fehlt)} ohne Faktor, {schief} Ränge nicht ganz- oder halbzahlig")
        if fehlt or abw > 5e-6 or schief:
            warnungen.append(f"Rechenweg {gefahr}: Index lässt sich nicht aus den Rängen nachrechnen "
                             f"(Abweichung {abw:.1e}, {len(fehlt)} ohne Faktor, {schief} schiefe Ränge)")
    return zeilen, warnungen


def _kante_pruefen(spec, kontext: dict) -> list[str]:
    """Kante als Nummer oder max:/min:<spalte>."""
    if spec is None or spec == "":
        return []
    m = re.fullmatch(r"(max|min):(\w+)", str(spec))
    if m:
        return [] if m.group(2) in kontext["spalten"] else [f"Spalte unbekannt in kante: {spec}"]
    try:
        nr = int(spec)
    except (TypeError, ValueError):
        return [f"Kante unbekannt: {spec}"]
    return [] if nr in kontext["kanten_ids"] else [f"Kante gibt es nicht: {spec}"]


def _kontext() -> dict:
    meta = json.loads((DOCS / "data" / "meta.json").read_text(encoding="utf-8"))
    glossar = json.loads((DOCS / "data" / "glossar.json").read_text(encoding="utf-8"))
    config = (DOCS / "js" / "config.js").read_text(encoding="utf-8")
    layers = (DOCS / "js" / "layers.js").read_text(encoding="utf-8")
    ebenen = set(re.findall(r"\bid:\s*'([a-z0-9_]+)'", config + layers))
    return {"presets": {p["id"] for p in meta["presets"]}, "variablen": {v["id"] for v in meta["variablen"]},
            "preset_variable": {p["id"]: p.get("variable") for p in meta["presets"]},
            "werte": {v["id"]: [str(w) for w in v["werte"]] for v in meta["variablen"] if v.get("werte")},
            "spalten": set(meta.get("spalten", {})),
            "basemaps": {b["id"] for b in meta["basemaps"]}, "ebenen": ebenen,
            "begriffe": set(glossar.get("begriffe", {})), "bedienung": set(glossar.get("bedienung", {})),
            "kanten_ids": set(json.loads((DOCS / "data" / "kanten.json").read_text(encoding="utf-8"))["id"]),
            "kapitel": set(), "begriff_muster": _begriff_muster(), "autolinks": 0}


def _stil_pruefen(md: str) -> list[str]:
    """Schreibregeln der Arbeit im Fliesstext: keine Gedankenstriche, keine Semikolons ausserhalb von Belegen."""
    aus = []
    for z in md.splitlines():
        s = z.strip()
        if not s or s.startswith(("|", "```", "#", "!", "-", ">")):
            continue
        ohne_belege = re.sub(r"\[@[^\]]*\]", "", s)
        if re.search(r"\s[–—]\s", ohne_belege):
            aus.append(f"Gedankenstrich: „{s[:90]}…“")
        if ";" in ohne_belege:
            aus.append(f"Semikolon: „{s[:90]}…“")
    return aus


# ------------------------------------------------------------------------------------------- Schaubilder (Canvas)
def _canvas_md(text: str) -> str:
    """Obsidian-Canvas-Text nach pandoc-Markdown: einfache Zeilenumbrueche bleiben Umbrueche, Listen bleiben Listen."""
    zeilen = text.replace("\r", "").split("\n")
    aus = []
    for i, z in enumerate(zeilen):
        liste = bool(re.match(r"^\s*(\d+\.|[-*])\s", z))
        if liste and aus and aus[-1] != "" and not re.match(r"^\s*(\d+\.|[-*])\s", aus[-1].rstrip("\\")):
            aus[-1] = aus[-1].rstrip("\\")
            aus.append("")
        naechste = zeilen[i + 1] if i + 1 < len(zeilen) else None
        harter_umbruch = (naechste is not None and naechste.strip() and not liste
                          and not re.match(r"^\s*(\d+\.|[-*])\s", naechste))
        aus.append(z + ("\\" if harter_umbruch else ""))
    return "\n".join(aus)


def _erklaerungen(pfad: Path) -> tuple[dict, dict]:
    """Begleitdatei: Kopf (titel, abspielen) und je Knoten-id Markdown und Angaben (karte)."""
    if not pfad.exists():
        return {}, {}
    roh = re.sub(r"%%.*?%%", "", pfad.read_text(encoding="utf-8"), flags=re.S)
    kopf = {}
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n?", roh, re.S)
    if m:
        kopf = yaml.safe_load(m.group(1)) or {}
        roh = roh[m.end():]
    abschnitte = {}
    for teil in re.split(r"(?m)^##\s+", roh)[1:]:
        kid, _, md = teil.partition("\n")
        meta = {}
        mm = re.search(r"```handbuch\s*\n(.*?)\n```", md, re.S)
        if mm:
            meta = yaml.safe_load(mm.group(1)) or {}
            md = md[:mm.start()] + md[mm.end():]
        abschnitte[kid.strip()] = {"md": md.strip(), "meta": meta}
    return kopf, abschnitte


def _reihenfolge(knoten: list[dict], kanten: list[dict]) -> list[str]:
    """Abspielreihenfolge ohne Vorgabe: topologisch entlang der Kanten, sonst von oben nach unten."""
    texte = {k["id"]: k for k in knoten if k["typ"] == "text" and k.get("erkl")}
    ein = {i: 0 for i in texte}
    nach = {i: [] for i in texte}
    for e in kanten:
        if e["von"] in texte and e["nach"] in texte:
            nach[e["von"]].append(e["nach"])
            ein[e["nach"]] += 1
    lage = lambda i: (texte[i]["y"], texte[i]["x"])                        # noqa: E731
    frei = sorted([i for i, n in ein.items() if n == 0], key=lage)
    aus = []
    while frei:
        i = frei.pop(0)
        aus.append(i)
        for j in nach[i]:
            ein[j] -= 1
            if ein[j] == 0:
                frei.append(j)
        frei.sort(key=lage)
    return aus + sorted([i for i in texte if i not in aus], key=lage)


def schaubilder_bauen(kontext: dict, warnungen: list[str], stil: list[str], begriff_treffer: list[str],
                      anonym_treffer: list[str], abgleich, anonym) -> tuple[dict, dict]:
    """Liest alle Canvas aus Webkarte_Handbuch/schaubilder, schreibt docs/data/handbuch/schaubilder/<name>.json.
    Gibt (Namen -> Kurzinfo, Literatur) zurueck."""
    aus, literatur = {}, {}
    if not SCHAUBILD_MD.exists():
        return aus, literatur
    roh = []
    for cpfad in sorted(SCHAUBILD_MD.glob("*.canvas")):
        try:
            canvas = json.loads(cpfad.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            warnungen.append(f"{cpfad.name}: kein gültiges JSON ({e})")
            continue
        kopf, erkl = _erklaerungen(cpfad.with_suffix(".md"))
        roh.append((cpfad, canvas, kopf, erkl))
    teile_md = []
    for cpfad, canvas, kopf, erkl in roh:
        name = cpfad.stem
        ids = {n.get("id") for n in canvas.get("nodes", [])}
        for n in canvas.get("nodes", []):
            if n.get("type") == "text" and n.get("text"):
                teile_md.append(f"<!--{MARKE}:{name}~t:{n['id']}-->\n\n{_canvas_md(n['text'])}\n")
        for kid, e in erkl.items():
            ort = f"schaubilder/{cpfad.with_suffix('.md').name} › {kid}"
            if kid not in ids:
                warnungen.append(f"{ort}: Knoten gibt es im Canvas nicht")
                continue
            teile_md.append(f"<!--{MARKE}:{name}~e:{kid}-->\n\n{e['md']}\n")
            stil.extend(f"{ort}: {s}" for s in _stil_pruefen(e["md"]))
            warnungen.extend(f"{ort}: {w}" for w in karte_pruefen(e["meta"].get("karte"), kontext))
        for e in canvas.get("edges", []):
            if e.get("fromNode") not in ids or e.get("toNode") not in ids:
                warnungen.append(f"{cpfad.name}: Verbindung {e.get('id')} zeigt auf einen fehlenden Knoten")
        for kid in kopf.get("abspielen") or []:
            if kid not in ids:
                warnungen.append(f"{cpfad.with_suffix('.md').name}: abspielen nennt unbekannten Knoten {kid}")
        texte = " ".join(n.get("text", "") for n in canvas.get("nodes", [])) + " " + " ".join(e["md"] for e in erkl.values())
        klein = texte.lower()
        for falsch, richtig, hinweis in abgleich:
            n = _treffer(falsch, texte)
            if n:
                begriff_treffer.append(f"schaubilder/{cpfad.name}: „{falsch}“ ({n}×) → {richtig or 'prüfen'}")
        for t in anonym:
            if t.lower() in klein:
                anonym_treffer.append(f"schaubilder/{cpfad.name}: „{t}“")
    if not teile_md:
        return aus, literatur
    html, pandoc_warn = _pandoc("\n".join(teile_md))
    warnungen.extend(f"pandoc (Schaubilder): {w}" for w in pandoc_warn)
    i = html.find('<div id="refs"')
    if i >= 0:
        soup = BeautifulSoup(html[i:], "html.parser")
        for d in soup.select("div.csl-entry"):
            key = (d.get("id") or "").removeprefix("ref-")
            if key:
                literatur[key] = d.decode_contents().strip()
        html = html[:i]
    stuecke = re.split(r"<!--" + MARKE + r":([^~>]+)~([te]):([^>]+)-->", html)
    teile = {}
    for j in range(1, len(stuecke), 4):
        teile[(stuecke[j], stuecke[j + 1], stuecke[j + 2])] = stuecke[j + 3].strip()
    SCHAUBILD_ZIEL.mkdir(parents=True, exist_ok=True)
    geschrieben = set()
    for cpfad, canvas, kopf, erkl in roh:
        name = cpfad.stem
        knoten = []
        for n in canvas.get("nodes", []):
            typ = n.get("type", "text")
            k = {"id": n["id"], "typ": typ, "x": n.get("x", 0), "y": n.get("y", 0), "b": n.get("width", 250),
                 "h": n.get("height", 60), "farbe": n.get("color") or None}
            if typ == "group":
                k["label"] = n.get("label") or ""
            elif typ == "text":
                k["html"] = teile.get((name, "t", n["id"]), "")
                k["text"] = _text(k["html"])
            else:
                k["html"] = f"<p>{n.get('file') or n.get('url') or ''}</p>"
            e = erkl.get(n["id"])
            if e:
                h, n_auto = _begriffe_verlinken(teile.get((name, "e", n["id"]), ""), kontext["begriff_muster"])
                kontext["autolinks"] += n_auto
                _links_pruefen(h, kontext, warnungen, f"schaubilder/{name} › {n['id']}")
                k["erkl"] = h
                for schl in ("karte", "notiz", "schaubild"):
                    if e["meta"].get(schl) is not None:
                        k[schl] = e["meta"][schl]
            knoten.append(k)
        kanten = []
        for e in canvas.get("edges", []):
            kanten.append({"id": e.get("id"), "von": e.get("fromNode"), "nach": e.get("toNode"),
                           "vonSeite": e.get("fromSide") if e.get("fromSide") in SEITEN else None,
                           "nachSeite": e.get("toSide") if e.get("toSide") in SEITEN else None,
                           "farbe": e.get("color") or None, "label": e.get("label") or None,
                           "gestrichelt": ((e.get("styleAttributes") or {}).get("path") in {"dotted", "short-dashed", "long-dashed"}),
                           "ende": e.get("toEnd", "arrow"), "anfang": e.get("fromEnd", "none")})
        xs = [k["x"] for k in knoten] + [k["x"] + k["b"] for k in knoten]
        ys = [k["y"] - (40 if k["typ"] == "group" and k.get("label") else 0) for k in knoten] + [k["y"] + k["h"] for k in knoten]
        abspielen = [i for i in (kopf.get("abspielen") or []) if any(k["id"] == i for k in knoten)] or _reihenfolge(knoten, kanten)
        daten = {"format": 1, "name": name, "titel": kopf.get("titel") or name,
                 "rahmen": [min(xs), min(ys), max(xs), max(ys)] if xs else [0, 0, 100, 100],
                 "knoten": knoten, "kanten": kanten, "abspielen": abspielen}
        (SCHAUBILD_ZIEL / f"{name}.json").write_text(json.dumps(daten, ensure_ascii=False, separators=(",", ":")) + "\n",
                                                     encoding="utf-8", newline="\n")
        geschrieben.add(f"{name}.json")
        aus[name] = {"titel": daten["titel"], "knoten": len(knoten), "erklaert": sum(1 for k in knoten if k.get("erkl"))}
    # Datendateien fuer eigene Schaubild-Typen (etwa simpson.json): pruefen und unveraendert uebernehmen
    for jpfad in sorted(SCHAUBILD_MD.glob("*.json")):
        try:
            daten = json.loads(jpfad.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            warnungen.append(f"schaubilder/{jpfad.name}: kein gültiges JSON ({e})")
            continue

        def gehen(o, ort):
            if isinstance(o, dict):
                if "karte" in o and isinstance(o["karte"], dict):
                    warnungen.extend(f"schaubilder/{jpfad.name} › {ort}: {w}" for w in karte_pruefen(o["karte"], kontext))
                for k, v in o.items():
                    gehen(v, o.get("id", ort))
            elif isinstance(o, list):
                for v in o:
                    gehen(v, ort)
        gehen(daten, jpfad.stem)
        text = json.dumps(daten, ensure_ascii=False)
        for falsch, richtig, hinweis in abgleich:
            n = _treffer(falsch, text)
            if n:
                begriff_treffer.append(f"schaubilder/{jpfad.name}: „{falsch}“ ({n}×) → {richtig or 'prüfen'}")
        for t in anonym:
            if t.lower() in text.lower():
                anonym_treffer.append(f"schaubilder/{jpfad.name}: „{t}“")
        SCHAUBILD_ZIEL.mkdir(parents=True, exist_ok=True)
        (SCHAUBILD_ZIEL / jpfad.name).write_text(json.dumps(daten, ensure_ascii=False, separators=(",", ":")) + "\n",
                                                 encoding="utf-8", newline="\n")
        geschrieben.add(jpfad.name)
        aus[jpfad.stem] = {"titel": daten.get("titel", jpfad.stem), "daten": True}
    for p in SCHAUBILD_ZIEL.glob("*.json"):
        if p.name not in geschrieben:
            p.unlink()
    return aus, literatur


def bauen() -> dict:
    info = {"vorhanden": HB_MD.exists(), "kapitel": 0, "folien": 0, "belege": 0, "warnungen": 0, "bericht": None}
    if not HB_MD.exists():
        return info
    dateien = sorted(p for p in HB_MD.glob("*.md") if not p.name.startswith("_"))
    kapitel, kopf_fehler = [], []
    for p in dateien:
        try:
            kapitel.append(kapitel_lesen(p))
        except yaml.YAMLError as e:                                       # Kopf kaputt: Kapitel auslassen, melden
            kopf_fehler.append(f"{p.name}: Kopf (YAML) nicht lesbar, Kapitel ausgelassen. Werte mit Doppelpunkt in Anführungszeichen setzen. {str(e).splitlines()[0]}")
    kapitel.sort(key=lambda k: (float(k.get("reihenfolge", 999)), k["id"]))
    kontext = _kontext()
    kontext["kapitel"] = {k["id"] for k in kapitel}
    warnungen: list[str] = list(kopf_fehler)
    stil: list[str] = []
    abgleich = _begriffsabgleich()
    anonym = _liste_aus_md(HB_MD / "_Anonymisierung.md")
    begriff_treffer: list[str] = []
    anonym_treffer: list[str] = []

    # alle Folien in einen pandoc-Lauf
    teile_md = []
    for k in kapitel:
        k["folien"] = folien_teilen(k.pop("body"), k["titel"])
        for f in k["folien"]:
            teile_md.append(f"<!--{MARKE}:{k['id']}:{f['id']}-->\n\n{f['md']}\n")
            ort = f"{k['datei']} › {f['titel']}"
            stil += [f"{ort}: {s}" for s in _stil_pruefen(f["md"])]
            # Obsidian-Hervorhebungen ==...== erscheinen im Handbuch als rohe Gleichheitszeichen
            hervor = r"==((?:(?!==)[^\n])+)=="
            for treffer in re.findall(hervor, f["md"]):
                warnungen.append(f"{ort}: Hervorhebung ==…== entfernen: „{treffer[:50]}…“")
            if "==" in re.sub(hervor, "", f["md"]):
                warnungen.append(f"{ort}: einzelnes == im Text, vermutlich eine nicht geschlossene Hervorhebung")
            text_klein = f["md"].lower()
            for falsch, richtig, hinweis in abgleich:
                n = _treffer(falsch, f["md"])
                if n:
                    begriff_treffer.append(f"{ort}: „{falsch}“ ({n}×) → {richtig or 'prüfen'}" + (f" ({hinweis})" if hinweis else ""))
            for t in anonym:
                if t.lower() in text_klein:
                    anonym_treffer.append(f"{ort}: „{t}“")
            for w in karte_pruefen(f["meta"].get("karte"), kontext):
                warnungen.append(f"{ort}: {w}")
            for b in f["meta"].get("bedienung") or []:
                if b not in kontext["bedienung"]:
                    warnungen.append(f"{ort}: Bedienungstext unbekannt: {b}")
        for w in karte_pruefen(k.get("karte"), kontext):
            warnungen.append(f"{k['datei']}: {w}")
    html, pandoc_warn = _pandoc("\n".join(teile_md)) if teile_md else ("", [])
    warnungen += [f"pandoc: {w}" for w in pandoc_warn]

    refs_html = ""
    i = html.find('<div id="refs"')
    if i >= 0:
        html, refs_html = html[:i], html[i:]
    if 'id="footnotes"' in html or 'class="footnotes' in html:
        warnungen.append("Fußnoten gefunden: sie werden im Handbuch nicht unterstützt.")
    stuecke = re.split(r"<!--" + MARKE + r":([^:>]+):([^>]+)-->", html)
    folien_html = {}
    for j in range(1, len(stuecke), 3):
        folien_html[(stuecke[j], stuecke[j + 1])] = stuecke[j + 2].strip()

    literatur = {}
    if refs_html:
        soup = BeautifulSoup(refs_html, "html.parser")
        for d in soup.select("div.csl-entry"):
            key = (d.get("id") or "").removeprefix("ref-")
            if key:
                literatur[key] = d.decode_contents().strip()

    aus_kapitel = []
    zitiert = set()
    for k in kapitel:
        typ = k.get("typ") or "folien"
        if typ not in SONDERTYPEN | {"folien"}:
            warnungen.append(f"{k['datei']}: Kapiteltyp unbekannt: {typ}")
        folien = []
        for f in k["folien"]:
            ort = f"{k['datei']} › {f['titel']}"
            h = _bilder(folien_html.get((k["id"], f["id"]), ""), warnungen, ort)
            h, n_auto = _begriffe_verlinken(h, kontext["begriff_muster"])
            kontext["autolinks"] += n_auto
            _links_pruefen(h, kontext, warnungen, ort)
            for c in re.findall(r'data-cites="([^"]+)"', h):
                zitiert.update(c.split())
            eintrag = {"id": f["id"], "titel": f["titel"], "html": h, "text": _text(h)}
            for schl in ("karte", "schaubild", "bedienung", "tour", "notiz"):
                if f["meta"].get(schl) is not None:
                    eintrag[schl] = f["meta"][schl]
            folien.append(eintrag)
        aus_kapitel.append({
            "id": k["id"], "titel": k["titel"], "teil": k.get("teil") or "Weitere", "typ": typ,
            "kurz": k.get("kurz") or "", "karte": k.get("karte") or None, "folien": folien,
        })
    fehlend = sorted(z for z in zitiert if z not in literatur)
    if fehlend:
        warnungen.append(f"Belege ohne Literatureintrag: {', '.join(fehlend)}")

    schaubilder, sb_literatur = schaubilder_bauen(kontext, warnungen, stil, begriff_treffer, anonym_treffer, abgleich, anonym)
    for key, eintrag in sb_literatur.items():
        literatur.setdefault(key, eintrag)
    # Quellen und Themen: erst nach schaubilder_bauen schreiben, dessen Aufraeumen loescht sonst die JSON-Datei
    try:
        qt = quellen_themen.bauen(THEMENZUORDNUNG, SCHAUBILD_ZIEL, QUELLEN_BERICHT)
    except Exception as e:                                                   # Zuordnung kaputt: melden, weiterbauen
        qt = None
        warnungen.append(f"Quellen und Themen: nicht gebaut ({e})")
    if qt:
        schaubilder["quellen_themen"] = {"titel": "Quellen und Themen", "daten": True}
        for key, eintrag in qt["literatur"].items():
            literatur.setdefault(key, eintrag)
        warnungen += [f"Quellen und Themen: {w}" for w in qt["warnungen"]]
        qt_text = (SCHAUBILD_ZIEL / "quellen_themen.json").read_text(encoding="utf-8").lower()
        anonym_treffer += [f"schaubilder/quellen_themen.json: „{t}“" for t in anonym if t.lower() in qt_text]
    for k in aus_kapitel:
        for f in k["folien"]:
            sb = f.get("schaubild")
            if not sb:
                continue
            typ = sb.get("typ", "canvas")
            ort = f"{k['id']} › {f['titel']}"
            if typ not in SCHAUBILD_TYPEN:
                warnungen.append(f"{ort}: Schaubild-Typ unbekannt: {typ}")
            elif typ == "canvas" and sb.get("quelle") not in schaubilder:
                warnungen.append(f"{ort}: Schaubild unbekannt: {sb.get('quelle')}")
            elif SCHAUBILD_TYPEN[typ] and (sb.get("quelle") or SCHAUBILD_TYPEN[typ]) not in schaubilder:
                d = sb.get("quelle") or SCHAUBILD_TYPEN[typ]
                warnungen.append(f"{ort}: Daten für das Schaubild {typ} fehlen (schaubilder/{d}.json)")
            modi = SCHAUBILD_MODI.get(typ)
            if modi and sb.get("modus") and sb["modus"] not in modi:
                warnungen.append(f"{ort}: Modus unbekannt für {typ}: {sb['modus']} (möglich: {', '.join(sorted(modi))})")
            if sb.get("kante") is not None:
                warnungen += [f"{ort}: Schaubild: {w}" for w in _kante_pruefen(sb["kante"], kontext)]
    rechenweg_zeilen, rechenweg_warn = rechenweg_pruefen()
    warnungen += rechenweg_warn

    teile, gesehen = [], set()
    for k in aus_kapitel:
        if k["teil"] not in gesehen:
            gesehen.add(k["teil"])
            teile.append(k["teil"])
    stand = max((p.stat().st_mtime for p in dateien), default=0)
    inhalt = {"format": 1, "stand": datetime.fromtimestamp(stand).strftime("%d.%m.%Y %H:%M") if stand else "",
              "teile": teile, "kapitel": aus_kapitel}
    ZIEL.mkdir(parents=True, exist_ok=True)
    (ZIEL / "inhalt.json").write_text(json.dumps(inhalt, ensure_ascii=False, separators=(",", ":")) + "\n",
                                      encoding="utf-8", newline="\n")
    (ZIEL / "literatur.json").write_text(json.dumps({"format": 1, "stil": "Geographie Universität Osnabrück",
                                                     "eintraege": dict(sorted(literatur.items()))},
                                                    ensure_ascii=False, separators=(",", ":")) + "\n",
                                         encoding="utf-8", newline="\n")
    # nicht mehr verwendete Bilder entfernen
    benutzt = {b for k in aus_kapitel for f in k["folien"] for b in re.findall(r'data-hb-bild="([^"]+)"', f["html"])}
    if BILDER_ZIEL.exists():
        for p in BILDER_ZIEL.iterdir():
            if p.is_file() and p.name not in benutzt:
                p.unlink()

    info.update({"kapitel": len(aus_kapitel), "folien": sum(len(k["folien"]) for k in aus_kapitel),
                 "schaubilder": len(schaubilder),
                 "belege": len(zitiert), "warnungen": len(warnungen) + len(anonym_treffer),
                 "begriffe": len(begriff_treffer), "stil": len(stil), "anonym": len(anonym_treffer),
                 "rechenweg": rechenweg_zeilen, "autolinks": kontext["autolinks"]})
    info["bericht"] = str(_bericht(info, warnungen, begriff_treffer, anonym_treffer, stil, anonym, abgleich))
    return info


def _bericht(info, warnungen, begriffe, anonym, stil, anonym_liste, abgleich) -> Path:
    def block(titel, zeilen, leer):
        return f"## {titel}\n\n" + ("\n".join(f"- {z}" for z in zeilen) if zeilen else leer) + "\n"
    teile = [
        "# Prüfbericht Handbuch der Web-Karte\n",
        f"Erzeugt am {datetime.now():%d.%m.%Y %H:%M} durch `build_webkarte.py --handbuch`. "
        f"{info['kapitel']} Kapitel, {info['folien']} Folien, {info.get('schaubilder', 0)} Schaubilder, "
        f"{info['belege']} verschiedene Belege in den Kapiteln, {info.get('autolinks', 0)} automatisch gesetzte "
        f"Begriffslinks (erste Nennung je Folie, Wortformen in glossar.json).\n",
        block("Fehler und Warnungen", warnungen, "Keine."),
        block("Anonymisierung", anonym,
              "Keine Treffer." if anonym_liste else "Suchliste `_Anonymisierung.md` fehlt, Prüfung nicht gelaufen."),
        block("Begriffe der Arbeit", begriffe,
              "Keine Treffer." if abgleich else "Liste `_Begriffsabgleich.md` fehlt, Prüfung nicht gelaufen."),
        block("Schreibregeln (Gedankenstriche, Semikolons)", stil, "Keine Treffer."),
        block("Rechenweg je Kante (Rang × Rang gegen den gespeicherten Index)", info.get("rechenweg") or [], "Nicht geprüft."),
    ]
    pfad = HB_MD / "_Pruefbericht.md"
    pfad.write_text("\n".join(teile), encoding="utf-8", newline="\n")
    return pfad
