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
from bs4 import BeautifulSoup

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
    return aus


def _kontext() -> dict:
    meta = json.loads((DOCS / "data" / "meta.json").read_text(encoding="utf-8"))
    glossar = json.loads((DOCS / "data" / "glossar.json").read_text(encoding="utf-8"))
    config = (DOCS / "js" / "config.js").read_text(encoding="utf-8")
    layers = (DOCS / "js" / "layers.js").read_text(encoding="utf-8")
    ebenen = set(re.findall(r"\bid:\s*'([a-z0-9_]+)'", config + layers))
    return {"presets": {p["id"] for p in meta["presets"]}, "variablen": {v["id"] for v in meta["variablen"]},
            "basemaps": {b["id"] for b in meta["basemaps"]}, "ebenen": ebenen,
            "begriffe": set(glossar.get("begriffe", {})), "bedienung": set(glossar.get("bedienung", {})),
            "kapitel": set()}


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


def bauen() -> dict:
    info = {"vorhanden": HB_MD.exists(), "kapitel": 0, "folien": 0, "belege": 0, "warnungen": 0, "bericht": None}
    if not HB_MD.exists():
        return info
    dateien = sorted(p for p in HB_MD.glob("*.md") if not p.name.startswith("_"))
    kapitel = [kapitel_lesen(p) for p in dateien]
    kapitel.sort(key=lambda k: (float(k.get("reihenfolge", 999)), k["id"]))
    kontext = _kontext()
    kontext["kapitel"] = {k["id"] for k in kapitel}
    warnungen: list[str] = []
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
            text_klein = f["md"].lower()
            for falsch, richtig, hinweis in abgleich:
                n = len(re.findall(r"(?<![\wäöüß])" + re.escape(falsch.lower()) + r"(?![\wäöüß])", text_klein))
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
                 "belege": len(zitiert), "warnungen": len(warnungen) + len(anonym_treffer),
                 "begriffe": len(begriff_treffer), "stil": len(stil), "anonym": len(anonym_treffer)})
    info["bericht"] = str(_bericht(info, warnungen, begriff_treffer, anonym_treffer, stil, anonym, abgleich))
    return info


def _bericht(info, warnungen, begriffe, anonym, stil, anonym_liste, abgleich) -> Path:
    def block(titel, zeilen, leer):
        return f"## {titel}\n\n" + ("\n".join(f"- {z}" for z in zeilen) if zeilen else leer) + "\n"
    teile = [
        "# Prüfbericht Handbuch der Web-Karte\n",
        f"Erzeugt am {datetime.now():%d.%m.%Y %H:%M} durch `build_webkarte.py --handbuch`. "
        f"{info['kapitel']} Kapitel, {info['folien']} Folien, {info['belege']} verschiedene Belege.\n",
        block("Fehler und Warnungen", warnungen, "Keine."),
        block("Anonymisierung", anonym,
              "Keine Treffer." if anonym_liste else "Suchliste `_Anonymisierung.md` fehlt, Prüfung nicht gelaufen."),
        block("Begriffe der Arbeit", begriffe,
              "Keine Treffer." if abgleich else "Liste `_Begriffsabgleich.md` fehlt, Prüfung nicht gelaufen."),
        block("Schreibregeln (Gedankenstriche, Semikolons)", stil, "Keine Treffer."),
    ]
    pfad = HB_MD / "_Pruefbericht.md"
    pfad.write_text("\n".join(teile), encoding="utf-8", newline="\n")
    return pfad
