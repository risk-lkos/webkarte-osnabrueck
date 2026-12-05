# -*- coding: utf-8 -*-
"""Kennwerte der statistischen Absicherung -> Schaubild-Daten ``statistik.json`` im Handbuch-Ordner des Vaults.

Quelle ist die Kennwert-Tabelle des Notebooks ``ergaenzungen/absicherung_statistik.ipynb``
(``ergaenzungen/kennwerte/absicherung_kennwerte.csv``). Der Build kopiert die Datei wie alle JSON-Dateien des
Ordners ``schaubilder`` nach ``docs/data/handbuch/schaubilder/``. Die Diagramme des Typs ``statistik`` rechnen die
meisten Werte live aus den Kantendaten der Karte und zeigen diese Kennwerte zum Abgleich. Nur Werte, die nicht in
den Kartendaten stecken (Pixel, ECOSTRESS, Pufferweiten, räumliche Modelle), kommen allein aus dieser Datei.

Aufruf: ``python webkarte_bau/statistik_kennwerte.py``
"""

from __future__ import annotations

import csv
import json
import re
from pathlib import Path

CSV = Path(r"C:\Users\slidd\Masterarbeit_JupyterLab\ergaenzungen\kennwerte\absicherung_kennwerte.csv")
ZIEL = Path(r"C:\Obsidian\MyAwesomeLife\6_Full_Notes_Zettelkasten_Atomic_Notes\0_Masterarbeit"
            r"\Webkarte_Handbuch\schaubilder\statistik.json")

ECO = {  # Komposit -> Name, Aufnahmetage (Protokoll AP15_ecostress_vermerk_20260807_v1.md)
    "eco_alle": ("alle Aufnahmen", 32),
    "eco_vormittag": ("Vormittag", 12),
    "eco_nachmittag": ("Nachmittag", 20),
    "eco_tag_pm0": ("Landsat-Tag", 5),
    "eco_tag_pm1": ("Landsat-Tag ± 1", 15),
    "eco_tag_pm2": ("Landsat-Tag ± 2", 20),
    "eco_tag_pm0_zeitnah": ("Landsat-Tag, zeitnah", 2),
}


def _zahl(s: str):
    s = (s or "").strip()
    if not s:
        return None
    v = float(s)
    return int(v) if v.is_integer() and abs(v) > 1 else v


def _ci(s: str):
    m = re.findall(r"-?\d+(?:\.\d+)?", s or "")
    return [float(m[0]), float(m[1])] if len(m) == 2 else None


def bauen() -> dict:
    zeilen = list(csv.DictReader(CSV.read_text(encoding="utf-8-sig").splitlines()))
    kennwerte = {}
    for z in zeilen:
        kennwerte[z["kennwert"]] = {"block": z["block"], "wert": _zahl(z["wert"]), "n": _zahl(z["n"]),
                                    "ci": _ci(z["ci"]), "bemerkung": z["bemerkung"] or None}
    eco = []
    for z in zeilen:
        m = re.match(r"ECOSTRESS (\w+): RMSE", z["kennwert"])
        if not m:
            continue
        b = dict(re.findall(r"(Bias|MAE|r|CCC)=([+-]?\d+(?:\.\d+)?)", z["bemerkung"]))
        name, tage = ECO.get(m.group(1), (m.group(1), None))
        eco.append({"id": m.group(1), "name": name, "tage": tage, "n": _zahl(z["n"]), "rmse": float(z["wert"]),
                    "bias": float(b["Bias"]), "mae": float(b["MAE"]), "r": float(b["r"]), "ccc": float(b["CCC"])})
    puffer = [{"m": 50, "rho": 1.0}]
    for z in zeilen:
        m = re.match(r"Spearman Puffer 50m vs (\d+)m", z["kennwert"])
        if m:
            puffer.append({"m": int(m.group(1)), "rho": float(z["wert"])})
    puffer.sort(key=lambda p: p["m"])
    mc = []
    for z in zeilen:
        m = re.match(r"Top-50 Ueberlappung \(sigma=([\d.]+)K\)", z["kennwert"])
        if m:
            mc.append({"sigma": float(m.group(1)), "wert": float(z["wert"]), "ci": _ci(z["ci"])})
    schwellen = []
    for z in zeilen:
        m = re.match(r"multi_hazard_n>=2 bei P(\d+)", z["kennwert"])
        if m:
            schwellen.append({"p": int(m.group(1)), "n": int(float(z["wert"]))})
    return {"format": 1, "quelle": "ergaenzungen/kennwerte/absicherung_kennwerte.csv",
            "notebook": "ergaenzungen/absicherung_statistik.ipynb", "lauf": "22.08.2026",
            "kennwerte": kennwerte, "ecostress": eco, "puffer": puffer, "montecarlo": mc, "schwellen": schwellen}


if __name__ == "__main__":
    d = bauen()
    ZIEL.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"{ZIEL}: {len(d['kennwerte'])} Kennwerte, {len(d['ecostress'])} ECOSTRESS-Komposite, "
          f"{len(d['puffer'])} Pufferweiten, {len(d['montecarlo'])} Rauschstufen, {len(d['schwellen'])} Schwellen")
