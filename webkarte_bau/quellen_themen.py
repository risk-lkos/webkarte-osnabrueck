# -*- coding: utf-8 -*-
"""Quellen und Themen: zitierte Quellen der Arbeit (v10) je Abschnitt -> Themen -> Ueberschneidungen.

Teil des Handbuch-Builds (``handbuch.bauen()`` ruft ``bauen()`` nach ``schaubilder_bauen()`` auf). Liest

- die Arbeit (Markdown mit ``{#sec:<id>}``-Ueberschriften und pandoc-Belegen ``[@key, 12]``),
- die Zuordnung ``Webkarte_Handbuch/_Themenzuordnung.md`` (YAML-Block: Abschnitte -> Themen, Ablageordner,
  Einzelzuordnungen),
- die Bibliothek (BibTeX) fuer Kurzlabel, Jahr, Typ und die Vollangabe im Zitierstil der Arbeit,
- den Masterarbeits-Ordner nach abgelegten, aber nicht zitierten Papern mit klar lesbarem Namen,

und schreibt ``docs/data/handbuch/schaubilder/quellen_themen.json`` (Daten des Schaubild-Typs ``quellen``) sowie
``Webkarte_Handbuch/_Pruefbericht_Quellen.md``. Die Vollangaben gibt es an den Handbuch-Build zurueck, der sie in
``literatur.json`` uebernimmt. Das eigenstaendige Vorschau-Modul liegt in ``webkarte_module/quellen_themen``.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime
from difflib import SequenceMatcher
from itertools import combinations
from pathlib import Path

import yaml
from bs4 import BeautifulSoup

# Querverweise von pandoc-crossref, keine Literatur
QUERVERWEISE = ("fig:", "tbl:", "sec:", "eq:", "lst:")
# Beleg nach pandoc-Syntax: @ nicht nach Wortzeichen oder Punkt (schliesst E-Mail-Adressen aus)
BELEG = re.compile(r"(?<![\w.@])@([A-Za-z_][\w:.#$%&+?<>~/-]*[\w])")
UEBERSCHRIFT = re.compile(r"^(#{1,6})\s+(.*?)\s*$")
SEC_ID = re.compile(r"\{[^}]*#sec:([\w-]+)[^}]*\}")


# ------------------------------------------------------------------------------------------- Lesen
def zuordnung_lesen(pfad: Path) -> dict:
    """YAML-Datei oder Markdown-Datei mit einem ```yaml-Block (so liegt sie im Vault)."""
    text = pfad.read_text(encoding="utf-8")
    if pfad.suffix.lower() == ".md":
        m = re.search(r"```ya?ml\s*\n(.*?)\n```", text, re.S)
        if not m:
            raise ValueError(f"{pfad.name}: kein ```yaml-Block gefunden")
        text = m.group(1)
    z = yaml.safe_load(text) or {}
    z.setdefault("ausschliessen", [])
    z.setdefault("zusatz", {})
    z.setdefault("teile", {})
    z.setdefault("gruppen", [])
    return z


def _titel(roh: str) -> str:
    t = re.sub(r"\{[^}]*\}\s*$", "", roh).strip()
    return t.replace("\\*", "*").replace("\\", "")


def abschnitte_lesen(pfad: Path, ausschliessen: list[str]) -> tuple[list[dict], dict[str, Counter]]:
    """Abschnitte (id, titel, ebene, eltern) in Reihenfolge und Belege je Abschnitt (Schluessel -> Anzahl).

    Text vor der ersten Ueberschrift mit sec-ID und Abschnitte ohne sec-ID zaehlen zum naechsten Vorfahren
    mit sec-ID. Codebloecke, Obsidian- und HTML-Kommentare werden uebersprungen, ebenso das
    Literaturverzeichnis und die ausgeschlossenen Abschnitte samt Unterabschnitten."""
    text = pfad.read_text(encoding="utf-8")
    text = re.sub(r"%%.*?%%", "", text, flags=re.S)
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    # YAML-Kopf entfernen
    m = re.match(r"^---\s*\n.*?\n---\s*\n", text, re.S)
    if m:
        text = text[m.end():]

    abschnitte: list[dict] = []
    belege: dict[str, Counter] = defaultdict(Counter)
    stapel: list[tuple[int, str | None]] = []      # (ebene, sec-id oder None)
    aktuell: str | None = None
    ueberspringen_ab: int | None = None             # Ebene, ab der uebersprungen wird
    im_code = False
    for zeile in text.splitlines():
        if re.match(r"^\s*(```|~~~)", zeile):
            im_code = not im_code
            continue
        if im_code:
            continue
        mu = UEBERSCHRIFT.match(zeile)
        if mu:
            ebene = len(mu.group(1))
            roh = mu.group(2)
            if ueberspringen_ab is not None and ebene <= ueberspringen_ab:
                ueberspringen_ab = None
            while stapel and stapel[-1][0] >= ebene:
                stapel.pop()
            ms = SEC_ID.search(roh)
            sid = ms.group(1) if ms else None
            titel = _titel(roh)
            if ueberspringen_ab is None and (titel.lower().startswith("literaturverzeichnis") or (sid and sid in ausschliessen)):
                ueberspringen_ab = ebene
            stapel.append((ebene, sid))
            if sid and ueberspringen_ab is None:
                eltern = next((s for _, s in reversed(stapel[:-1]) if s), None)
                abschnitte.append({"id": sid, "titel": titel, "ebene": ebene, "eltern": eltern})
            aktuell = next((s for _, s in reversed(stapel) if s), None)
            continue
        if ueberspringen_ab is not None or aktuell is None:
            continue
        for mb in BELEG.finditer(zeile):
            key = mb.group(1).rstrip(".:")
            if key.startswith(QUERVERWEISE):
                continue
            belege[aktuell][key] += 1
    return abschnitte, belege


def _pandoc(args: list[str], eingabe: str | None = None) -> tuple[str, list[str]]:
    r = subprocess.run(["pandoc", *args], input=eingabe.encode("utf-8") if eingabe is not None else None, capture_output=True)
    if r.returncode != 0:
        raise RuntimeError("pandoc: " + r.stderr.decode("utf-8", "replace"))
    return r.stdout.decode("utf-8"), [z for z in r.stderr.decode("utf-8", "replace").splitlines() if z.strip()]


TYPEN = {
    "article-journal": "Artikel", "article": "Artikel", "article-magazine": "Artikel", "article-newspaper": "Artikel",
    "paper-conference": "Artikel", "book": "Buch", "chapter": "Buch", "thesis": "Buch",
    "report": "Bericht", "legislation": "Bericht", "legal_case": "Bericht", "standard": "Bericht",
    "dataset": "Daten/Web", "webpage": "Daten/Web", "software": "Daten/Web", "map": "Daten/Web", "post-weblog": "Daten/Web",
}


def bib_lesen(bib: Path) -> dict[str, dict]:
    """Kurzlabel, Jahr und Typ je Schluessel aus der Bibliothek (pandoc -> CSL-JSON)."""
    roh, _ = _pandoc([str(bib), "-f", "biblatex", "-t", "csljson"])
    aus = {}
    for e in json.loads(roh):
        namen = e.get("author") or e.get("editor") or []
        def nm(a):
            return a.get("family") or a.get("literal") or a.get("given") or "?"
        if not namen:
            autor = (e.get("publisher") or e.get("container-title") or e.get("title") or "o. V.")
            autor = autor if len(autor) <= 40 else autor[:38] + "…"
        elif len(namen) == 1:
            autor = nm(namen[0])
        elif len(namen) == 2:
            autor = f"{nm(namen[0])} und {nm(namen[1])}"
        else:
            autor = f"{nm(namen[0])} et al."
        jahr = None
        dp = (e.get("issued") or {}).get("date-parts") or []
        if dp and dp[0] and dp[0][0]:
            try:
                jahr = int(dp[0][0])
            except (TypeError, ValueError):
                jahr = None
        aus[e["id"]] = {"kurz": f"{autor} {jahr or 'o. J.'}", "autor": autor, "jahr": jahr,
                        "fam": _norm(nm(namen[0])) if namen else "", "nt": _norm(e.get("title", "")),
                        "typ": TYPEN.get(e.get("type", ""), "Daten/Web" if e.get("URL") and not e.get("type") else "Sonstige"),
                        "titel": re.sub(r"<[^>]+>", "", e.get("title", ""))}
    return aus


def vollangaben(keys: list[str], bib: Path, csl: Path) -> tuple[dict[str, str], list[str]]:
    """Vollangaben im Zitierstil der Arbeit (citeproc mit nocite), wie in webkarte_bau/handbuch.py."""
    if not keys:
        return {}, []
    md = "---\nnocite: |\n  " + ", ".join(f"@{k}" for k in keys) + "\nlang: de-DE\n---\n"
    html, warn = _pandoc(["-f", "markdown", "-t", "html5", "--wrap=none", "--citeproc",
                          "--bibliography", str(bib), "--csl", str(csl)], md)
    lit = {}
    for d in BeautifulSoup(html, "html.parser").select("div.csl-entry"):
        key = (d.get("id") or "").removeprefix("ref-")
        if key:
            lit[key] = d.decode_contents().strip()
    return lit, warn


# ------------------------------------------------------------------------------------------- Ungenutzte Paper im Vault
def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", (s or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c)).replace("ß", "ss")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


# Dateinamen, aus denen sich Autor, Jahr und Titel klar lesen lassen
NAMEN = [
    re.compile(r"^(?:Notes_)?(?P<autor>.+?) - (?P<jahr>(?:19|20)\d{2}) - (?P<titel>.+)$"),                 # Zotero
    re.compile(r"^(?:Notes_)?(?P<autor>[^\d_]+?)\s*-\s*(?P<jahr>(?:19|20)\d{2})\s*-?\s*(?P<titel>.+)$"),   # Zotero, Leerzeichen verrutscht
    re.compile(r"^(?P<autor>[A-Za-zÀ-ž' &+.-]+?)(?:[ _]et[ _]al\.?)?_\s*(?P<jahr>(?:19|20)\d{2})(?:_(?P<titel>.+))?$"),  # Autor_Jahr_Titel
    re.compile(r"^(?P<autor>[A-Za-zÀ-ž]+)-et-al-(?P<jahr>(?:19|20)\d{2})-(?P<titel>.+)$"),                 # autor-et-al-jahr-titel
    re.compile(r"^(?P<autor>[A-Za-zÀ-ž]+)_u_[A-Za-zÀ-ž]+-(?P<jahr>(?:19|20)\d{2})-(?P<titel>.+)$"),        # Taylor_u_Susilawati-2012-...
    re.compile(r"^(?P<jahr>(?:19|20)\d{2})_(?P<autor>[A-Za-zÀ-ž]+)_.+$"),                                  # 2003_Taylor_DEste
    re.compile(r"^(?P<autor>[A-Z][^\d_]+?)\s+(?P<jahr>(?:19|20)\d{2})\s+(?P<titel>.+)$"),                    # Folke et al. 2004 Titel
]


def name_lesen(stamm: str) -> dict:
    for rx in NAMEN:
        m = rx.match(stamm)
        if m:
            d = m.groupdict()
            return {"autor": (d.get("autor") or "").replace("_", " ").strip(), "jahr": d.get("jahr") or "",
                    "titel": (d.get("titel") or "").replace("_", " ").replace("-", " ").strip()}
    # nur ein Titel: zaehlt, wenn er lang genug ist und eindeutig einem Bib-Eintrag entspricht (siehe bib_treffer)
    if re.search(r"\d{4,}|^s\d|^1-s2|fulltext|main$", stamm, re.I) or len(stamm) < 30:
        return {}
    return {"autor": "", "jahr": "", "titel": stamm}


def bib_treffer(n: dict, meta: dict) -> str | None:
    nt, na, jahr = _norm(n.get("titel", "")), _norm(n.get("autor", "")).split(" ")[0], n.get("jahr", "")
    if len(nt) >= 15:
        best, bs = None, 0.0
        for k, b in meta.items():
            if not b["nt"]:
                continue
            s = SequenceMatcher(None, nt, b["nt"][:len(nt)]).ratio()
            if b["nt"].startswith(nt[:40]):
                s = max(s, 0.97)
            if na and b["fam"] and (na in b["fam"] or b["fam"] in na):
                s += 0.05
            if jahr and str(b["jahr"]) == jahr:
                s += 0.03
            if s > bs:
                best, bs = k, s
        # ohne Autor und Jahr muss der Titel fast woertlich passen
        if bs >= (0.88 if (na or jahr) else 0.95):
            return best
    if na and jahr:                     # Titelteil unbrauchbar (z. B. "Environ. Res. Lett."): Autor und Jahr eindeutig
        kand = [k for k, b in meta.items() if b["fam"] and (na in b["fam"] or b["fam"] in na) and str(b["jahr"]) == jahr]
        return kand[0] if len(kand) == 1 else None
    return None


def _kapitel_themen(lv_pfad: Path, abschnitte: list[dict], themen_von: dict) -> dict[str, set]:
    """Schluessel -> Themen aus der Spalte MA_Kapitel von Literaturverweise.md (frueher belegte Quellen)."""
    if not lv_pfad.exists():
        return {}
    titel = [(a["id"], _norm(a["titel"])) for a in abschnitte]
    def abschnitt(pfad: str) -> str | None:
        for teil in reversed([t.strip() for t in pfad.split(">")]):
            nt = _norm(teil)
            best = max(titel, key=lambda x: SequenceMatcher(None, nt, x[1]).ratio(), default=None)
            if best and SequenceMatcher(None, nt, best[1]).ratio() >= 0.85:
                return best[0]
        return None
    aus: dict[str, set] = defaultdict(set)
    for zeile in lv_pfad.read_text(encoding="utf-8").splitlines():
        if not zeile.startswith("|"):
            continue
        sp = zeile.split("|")
        if len(sp) < 7:
            continue
        sid = abschnitt(sp[5])
        if not sid:
            continue
        for k in re.findall(r"@([\w:.#$%&+?<>~/-]*\w)", sp[2]):
            aus[k].update(themen_von.get(sid, []))
    return aus


def vault_paper(z: dict, meta: dict, zitiert: set, abschnitte: list[dict], themen_von: dict) -> tuple[list[dict], dict]:
    """Im Vault abgelegte, nicht zitierte Paper mit klar lesbarem Namen. Gibt (Eintraege, Pruefinfo) zurueck."""
    v = z.get("vault") or {}
    if not v.get("wurzel"):
        return [], {}
    wurzel = os.path.normpath(v["wurzel"])
    lang = "\\\\?\\" + wurzel if os.name == "nt" else wurzel
    ohne = tuple(v.get("ohne") or ())
    ablage = sorted(((os.path.normpath(a["pfad"]), a["themen"]) for a in v.get("ablage") or []), key=lambda x: -len(x[0]))
    frueher = _kapitel_themen(Path(v.get("literaturverweise", "")), abschnitte, themen_von)

    def zwilling(k):        # gleiches Paper unter anderem Zotero-Schluessel (Suffix a/b/... oder gleicher Titel)
        for c in zitiert:
            if c == k:
                return c
            if (k.startswith(c) and len(k) == len(c) + 1 and k[-1].islower()) or (c.startswith(k) and len(c) == len(k) + 1 and c[-1].islower()):
                return c
            if c in meta and meta[k]["nt"] and meta[c]["nt"]:
                n = min(len(meta[k]["nt"]), len(meta[c]["nt"]), 80)
                if SequenceMatcher(None, meta[k]["nt"][:n], meta[c]["nt"][:n]).ratio() > 0.92:
                    return c
        return None

    gefunden: dict[str, dict] = {}
    unklar: list[str] = []
    for ordner_abs, ordner, dateien in os.walk(lang):
        rel = os.path.relpath(ordner_abs, lang)
        rel = "" if rel == "." else rel
        teile = rel.split(os.sep) if rel else []
        if teile and (teile[0].startswith(ohne) or ".obsidian" in teile):
            ordner[:] = []
            continue
        if "assets" in teile:
            continue
        namen = [(os.path.splitext(d)[0], d) for d in dateien if d.lower().endswith((".pdf", ".md"))]
        namen += [(o, o) for o in ordner if NAMEN[0].match(o)]           # PDF->MD-Ordner im Zotero-Schema
        for stamm, original in namen:
            if original.lower().endswith(".md") and not NAMEN[0].match(stamm):
                continue                                                  # gewoehnliche Notizen, keine Literatur
            n = name_lesen(stamm)
            if not n:
                if original.lower().endswith(".pdf"):
                    unklar.append(os.path.join(rel, original))
                continue
            k = bib_treffer(n, meta)
            if k and zwilling(k):
                continue                                                  # zitiert (auch als Dublette)
            if not k:
                if not (n["autor"] and n["jahr"] and n["titel"]):
                    if original.lower().endswith(".pdf"):
                        unklar.append(os.path.join(rel, original))
                    continue
                autor = re.sub(r"\s+et al\.?$", "", n["autor"])
                k = "vault:" + _norm(autor).replace(" ", "") + n["jahr"]
                eintrag = gefunden.setdefault(k, {"key": k, "kurz": f"{autor.title() if autor.islower() else autor}{' et al.' if 'et al' in stamm.replace('_', ' ') else ''} {n['jahr']}",
                                                  "jahr": int(n["jahr"]), "typ": "nicht in der Bibliothek", "titel": n["titel"], "ablage": set()})
            else:
                eintrag = gefunden.setdefault(k, {"key": k, "kurz": meta[k]["kurz"], "jahr": meta[k]["jahr"], "typ": meta[k]["typ"],
                                                  "titel": meta[k]["titel"], "ablage": set()})
            # innerhalb eines PDF->MD-Ordners zaehlt der Ordner, in dem er liegt
            ort = teile[:]
            while ort and NAMEN[0].match(ort[-1]):
                ort.pop()
            eintrag["ablage"].add(os.sep.join(ort))

    liste, ohne_thema = [], []
    for k, e in gefunden.items():
        th: dict[str, int] = {}
        for rel in e["ablage"]:
            for pfad, ts in ablage:
                if rel == pfad or rel.startswith(pfad + os.sep):
                    for t in ts:
                        th[t] = 1
                    break
        war = sorted(frueher.get(k, set()))
        for t in war:
            th[t] = 1
        for t in (z.get("zusatz") or {}).get(k, []):
            th[t] = 1
        e.update({"status": "ungenutzt", "themen": th, "abschnitte": {}, "teile": [], "belege": 0,
                  "ablage": sorted(r.replace(os.sep, "/") for r in e["ablage"]), "frueher": bool(war)})
        (liste if th else ohne_thema).append(e)
    liste.sort(key=lambda e: e["kurz"].lower())
    return liste, {"ohne_thema": sorted(ohne_thema, key=lambda e: e["kurz"].lower()), "unklar": sorted(set(unklar))}


# ------------------------------------------------------------------------------------------- Rechnen
def themen_je_abschnitt(abschnitte: list[dict], z: dict) -> tuple[dict[str, list[str]], list[str]]:
    direkt: dict[str, list[str]] = defaultdict(list)
    for t in z["themen"]:
        for a in t.get("abschnitte") or []:
            if t["id"] not in direkt[a]:
                direkt[a].append(t["id"])
    bekannt = {a["id"] for a in abschnitte}
    unbekannt = sorted(a for a in direkt if a not in bekannt)
    eltern = {a["id"]: a["eltern"] for a in abschnitte}
    aus = {}
    for a in abschnitte:
        s = a["id"]
        while s and s not in direkt:
            s = eltern.get(s)
        aus[a["id"]] = list(direkt.get(s, [])) if s else []
    return aus, unbekannt


def teil_je_abschnitt(abschnitte: list[dict], z: dict) -> dict[str, str]:
    eltern = {a["id"]: a["eltern"] for a in abschnitte}
    aus = {}
    for a in abschnitte:
        s = a["id"]
        while eltern.get(s):
            s = eltern[s]
        aus[a["id"]] = z["teile"].get(s, s)
    return aus


def bauen(zuordnung: Path, ziel: Path, bericht_pfad: Path) -> dict | None:
    """Schreibt ``ziel/quellen_themen.json`` und den Pruefbericht. Gibt None zurueck, wenn die Zuordnung fehlt
    (dann bleibt der letzte Stand der JSON-Datei stehen). Sonst {daten, literatur, warnungen, bericht}."""
    if not zuordnung.exists():
        return None
    z = zuordnung_lesen(zuordnung)
    quelle = Path(z["quelle"])
    bib, csl = Path(z["bibliothek"]), Path(z["zitierstil"])
    warnungen: list[str] = []

    abschnitte, belege = abschnitte_lesen(quelle, z["ausschliessen"])
    themen_von, unbekannt = themen_je_abschnitt(abschnitte, z)
    teil_von = teil_je_abschnitt(abschnitte, z)
    for u in unbekannt:
        warnungen.append(f"Zuordnung nennt einen Abschnitt, den es in der Arbeit nicht gibt: `{u}`")
    themen_ids = [t["id"] for t in z["themen"]]
    gruppen = {g["id"]: g for g in z["gruppen"]}
    for t in z["themen"]:
        if t.get("gruppe") not in gruppen:
            warnungen.append(f"Thema `{t['id']}`: Gruppe `{t.get('gruppe')}` unbekannt")

    meta = bib_lesen(bib)
    alle_keys = sorted({k for c in belege.values() for k in c})
    ohne_bib = [k for k in alle_keys if k not in meta]
    if ohne_bib:
        warnungen.append("Belege ohne Eintrag in der Bibliothek (nicht gezählt): " + ", ".join(f"`{k}`" for k in ohne_bib))
    keys = [k for k in alle_keys if k in meta]

    ohne_thema = []
    quellen: dict[str, dict] = {}
    for a in abschnitte:
        c = belege.get(a["id"])
        if not c:
            continue
        th = themen_von[a["id"]]
        if not th:
            ohne_thema.append((a, len(c)))
        for k, n in c.items():
            if k not in meta:
                continue
            q = quellen.setdefault(k, {"key": k, **{f: meta[k][f] for f in ("kurz", "jahr", "typ")},
                                       "themen": Counter(), "abschnitte": Counter(), "teile": []})
            q["abschnitte"][a["id"]] += n
            for t in th:
                q["themen"][t] += n
            if teil_von[a["id"]] not in q["teile"]:
                q["teile"].append(teil_von[a["id"]])
    for k, zus in (z.get("zusatz") or {}).items():
        if k not in quellen:
            continue                     # nicht zitiert: gilt fuer ungenutzte Paper, geprueft nach vault_paper
        for t in zus:
            if t in themen_ids:
                quellen[k]["themen"][t] += 0 if quellen[k]["themen"][t] else 1
            else:
                warnungen.append(f"Zusatz für `{k}`: Thema `{t}` unbekannt")

    liste = []
    for k in keys:
        q = quellen.get(k)
        if not q:
            continue
        q["themen"] = {t: q["themen"][t] for t in themen_ids if q["themen"].get(t)}
        q["belege"] = sum(q["abschnitte"].values())
        q["abschnitte"] = dict(q["abschnitte"].most_common())
        q["status"] = "zitiert"
        liste.append(q)
    zitiert_n = len(liste)

    # im Vault abgelegte, nicht zitierte Paper mit klar lesbarem Namen
    ungenutzt, vault_info = vault_paper(z, meta, {q["key"] for q in liste}, abschnitte, themen_von)
    for e in ungenutzt:
        e["themen"] = {t: n for t, n in e["themen"].items() if t in themen_ids}
    liste += [e for e in ungenutzt if e["themen"]]
    for k in (z.get("zusatz") or {}):
        if not any(q["key"] == k for q in liste):
            warnungen.append(f"Zusatz für `{k}`: weder zitiert noch als abgelegtes Paper gefunden")

    teile_reihe = []
    for a in abschnitte:
        if teil_von[a["id"]] not in teile_reihe:
            teile_reihe.append(teil_von[a["id"]])
    themen_aus = []
    for t in z["themen"]:
        n = sum(1 for q in liste if t["id"] in q["themen"] and q["status"] == "zitiert")
        n_alle = sum(1 for q in liste if t["id"] in q["themen"])
        if not n:
            warnungen.append(f"Thema `{t['id']}` hat keine Quellen")
        themen_aus.append({"id": t["id"], "name": t["name"], "kurz": t.get("kurz") or t["name"], "gruppe": t.get("gruppe"),
                           "abschnitte": t.get("abschnitte") or [], "n": n, "n_alle": n_alle})
    benutzt = {a for q in liste for a in q["abschnitte"]}
    abschnitte_aus = {a["id"]: {"titel": a["titel"], "ebene": a["ebene"], "teil": teil_von[a["id"]], "themen": themen_von[a["id"]]}
                      for a in abschnitte if a["id"] in benutzt}

    lit, warn = vollangaben([q["key"] for q in liste if not q["key"].startswith("vault:")], bib, csl)
    warnungen += [f"pandoc: {w}" for w in warn]

    daten = {
        "format": 1,
        "stand": datetime.fromtimestamp(quelle.stat().st_mtime).strftime("%d.%m.%Y %H:%M"),
        "erzeugt": datetime.now().strftime("%d.%m.%Y %H:%M"),
        "quelle_datei": quelle.name,
        "gruppen": [{"id": g["id"], "name": g["name"], "hell": g["hell"], "dunkel": g["dunkel"]} for g in z["gruppen"]],
        "themen": themen_aus,
        "teile": teile_reihe,
        "abschnitte": abschnitte_aus,
        "quellen": liste,
    }
    ziel.mkdir(parents=True, exist_ok=True)
    (ziel / "quellen_themen.json").write_text(json.dumps(daten, ensure_ascii=False, separators=(",", ":")) + "\n",
                                              encoding="utf-8", newline="\n")
    fehlend = [q["key"] for q in liste if q["key"] not in lit and not q["key"].startswith("vault:")]
    if fehlend:
        warnungen.append("Ohne Vollangabe: " + ", ".join(fehlend))
    bericht = _bericht(daten, warnungen, ohne_thema, len(alle_keys), vault_info, bericht_pfad)
    return {"daten": daten, "literatur": lit, "warnungen": warnungen, "bericht": bericht}


def _bericht(d: dict, warnungen: list[str], ohne_thema: list, n_roh: int, vault_info: dict | None, p: Path) -> Path:
    themen = d["themen"]
    ungenutzt = [q for q in d["quellen"] if q.get("status") == "ungenutzt"]
    quellen = [q for q in d["quellen"] if q.get("status") != "ungenutzt"]
    mehr = sum(1 for q in quellen if len(q["themen"]) >= 2)
    paare = Counter()
    for q in quellen:
        for a, b in combinations(sorted(q["themen"]), 2):
            paare[(a, b)] += 1
    name = {t["id"]: t["name"] for t in themen}
    z = [f"# Prüfbericht Quellen und Themen\n",
         f"Erzeugt {d['erzeugt']} aus `{d['quelle_datei']}` (Stand {d['stand']}).\n",
         "## Kennzahlen\n",
         f"- {n_roh} Belegschlüssel in der Arbeit, {len(quellen)} davon in der Bibliothek und gezählt",
         f"- {len(themen)} Themen, {mehr} Quellen in mindestens zwei Themen ({mehr / max(1, len(quellen)):.0%})",
         f"- ohne Thema: {sum(1 for q in quellen if not q['themen'])} Quellen\n",
         "| Thema | Quellen |", "|---|---:|"]
    z += [f"| {t['name']} | {t['n']} |" for t in themen]
    z += ["", "### Häufigste Themenpaare", "", "| Paar | gemeinsame Quellen |", "|---|---:|"]
    z += [f"| {name[a]} + {name[b]} | {n} |" for (a, b), n in paare.most_common(12)]
    z += ["", "## Abschnitte mit Belegen ohne Thema", ""]
    z += [f"- `{a['id']}` {a['titel']} ({n} Quellen)" for a, n in ohne_thema] or ["keine"]
    if vault_info is not None:
        vi = vault_info
        z += ["", "## Im Vault abgelegt, nicht zitiert", "",
              f"{len(ungenutzt)} Paper mit klar lesbarem Namen und Thema sind im Schaubild (Status „ungenutzt“), "
              f"davon {sum(1 for q in ungenutzt if q.get('frueher'))} in einem früheren Stand belegt.", "",
              "| Paper | Themen | abgelegt in |", "|---|---|---|"]
        z += [f"| {q['kurz']}: {q['titel'][:80]} | {', '.join(q['themen'])} | {'; '.join(q['ablage'])} |" for q in ungenutzt]
        z += ["", f"### Ohne Thema ({len(vi.get('ohne_thema', []))}, nicht im Schaubild)", "",
              "Der Ablageordner ist keinem Thema zugeordnet (meist der Sammelordner `00_Drafts/Literatur/Quellen`). "
              "Ein Eintrag unter `zusatz` in der Zuordnung nimmt ein Paper auf.", ""]
        z += [f"- `{q['key']}` {q['kurz']}: {q['titel'][:80]} ({'; '.join(q['ablage'])})" for q in vi.get("ohne_thema", [])] or ["keine"]
        z += ["", f"### Name nicht klar lesbar ({len(vi.get('unklar', []))}, nicht im Schaubild)", ""]
        z += [f"- `{p}`" for p in vi.get("unklar", [])] or ["keine"]
    z += ["", "## Warnungen", ""]
    z += [f"- {w}" for w in warnungen] or ["keine"]
    p.write_text("\n".join(z) + "\n", encoding="utf-8", newline="\n")
    return p
