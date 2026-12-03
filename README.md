# Web-Karte: Straßennetz Landkreis Osnabrück (Multi-Hazard-Vulnerabilität)

Interaktive Karte zur Masterarbeit. Sie zeigt dieselben Kennwerte wie die Abbildungen des
Ergebniskapitels, aber je Kante abrufbar: 72.238 Kanten des Straßennetzes mit Link Importance,
Starkregen (H-Stufen, Verschneidungsindex), Flusshochwasser (HQextrem), Hitze (LST, thermischer
Index), Compound-Indizes und Belastungsprofil. Alle Werte stammen unverändert aus den
Ergebnisdateien der Arbeitspakete; der Build liest nur.

## Ordner

| Pfad | Inhalt |
|---|---|
| `build_webkarte.py` + `webkarte_bau/` | Build: GeoPackages/TIFs → `docs/data/*` (Kanten kompakt, Attributtabellen, Kontextlayer, Raster-PNGs, `meta.json`, Farbschemata), Prüfsummen, Protokoll E20 |
| `fetch_vendor.py` | lädt MapLibre GL JS 5.24.0, proj4js 2.22.0, qrcodejs und Open-Sans-Glyphen nach `docs/vendor/` (gepinnt, SHA-256 in `VERSIONEN.json`) |
| `bundle_offline.py` | baut `dist/webkarte_offline.html` (eine Datei, läuft per Doppelklick ohne Server) |
| `docs/` | die Website (GitHub-Pages-Wurzel): `index.html`, `css/`, `js/` (klassische Skripte unter dem Namensraum `WK`), `data/`, `vendor/` |

## Build und Vorschau

```powershell
& "C:\Users\slidd\miniforge3\envs\ox\python.exe" webkarte\fetch_vendor.py          # einmalig
& "C:\Users\slidd\miniforge3\envs\ox\python.exe" webkarte\build_webkarte.py        # Daten erzeugen
& "C:\Users\slidd\miniforge3\envs\ox\python.exe" -m http.server 8765 --directory webkarte\docs --bind 127.0.0.1
```

Dann `http://127.0.0.1:8765/` öffnen. Optionen des Builds: `--protokoll` (schreibt
`ergaenzungen/protokolle/E20_webkarte_<datum>_v<N>.md` und eine Laufregister-Zeile; nur für den
Abgabestand), `--ohne-raster`, `--nur-farben` (nur Paletten und `farbschemata/arbeit.json` neu,
z. B. nach Änderungen an `abb_helfer.py`). Eigene Farbschemata werden nie überschrieben.

Offline-Datei: `bundle_offline.py` → `dist/webkarte_offline.html` (ca. 16 MB). Ohne Internet
zeigt sie keinen Kartenhintergrund („weiß"), alles andere funktioniert.

## Deployment (GitHub Pages)

1. `git init` in diesem Ordner (nur dieser Ordner wird versioniert), Identität lokal setzen,
   `.gitignore` ist vorhanden (`dist/`, `__pycache__/`).
2. Auf github.com ein öffentliches Repository anlegen, `git remote add origin …`, `git push -u origin main`.
3. Settings → Pages → „Deploy from a branch", Branch `main`, Ordner `/docs`.
4. `docs/robots.txt` und `<meta name="robots" content="noindex">` halten die Seite aus Suchmaschinen.

## Bedienung in Kürze

Presets „Karten der Arbeit" stellen die Abbildungen nach; mit gesetztem Häkchen auch weißer
Hintergrund, Landkreis-Ausschnitt und Farbschema „Arbeit". Regler „Linienstärke" zeichnet alle
Kanten dicker (wirkt auch in Detailkarte und Exporten). Hauptkarte und Detailkarte zeichnen die
gewählte Kante breiter mit weißem Rand, aber in ihrer aktuellen Datenfarbe (ohne Wert grau, ohne
Variable in der Auswahlfarbe des Schemas), damit der Farbwert ablesbar bleibt und die Auswahl nicht
mit einer Datenfarbe verwechselt wird (`auswahlFarbe` in `docs/js/karte.js`, auch im SVG-Export). „Top 25" neben jeder Gefahrengruppe zeigt
die 25 Kanten mit den höchsten Indexwerten (Filter „nur Top N"). Die Knöpfe A, B, L, K und Gem.
darunter zeigen die Top 25 innerhalb einer Baulastebene (Autobahn, Bundes-, Landes-, Kreis-,
Gemeindestraße), gereiht nach dem globalen Index wie im AP7-Vermerk der Arbeit; im Filter lässt
sich dazu „nur Top N" mit „unter: <Ebene>" frei kombinieren. Bei aktivem Top-N-Filter markiert in der Übersicht ein Punkt in
Kantenfarbe jede Top-Kante (kurze Kanten fallen bei kleinem Zoom aus den Kacheln; abschaltbar im
Filter, blendet zwischen Zoom 12 und 14 aus, erscheint auch im PNG-Export). Favoriten (☆ im Panel, Taste S)
und bis zu zehn Pins für den Vergleich (Taste P) bleiben im Browser gespeichert. Export (E),
Farben (C), Hilfe (?).

Die Kantendetails zeigen zuerst nur Kernwerte, zwei bis drei je Gruppe (Liste und Rangfolge in
`docs/js/config.js` unter `panelKern`; hintere Einträge rücken nach, wenn vordere fehlen), mit
Balken hinter Rang- und Indexwerten. „Erweiterte Werte" unter der Detailkarte schaltet auf alle
Werte um; die Einstellung gilt auch für den Vergleich der Pins und bleibt im Browser gespeichert.

Die Variablengruppen im Menü sind einklappbar und starten eingeklappt; ein Punkt zeigt, in welcher
Gruppe die gezeigte Variable liegt. Die Rangliste (R) ersetzt das Menü durch eine scrollbare,
sortierbare Attributtabelle der aktuellen Variable: Klick auf eine Zeile springt zur Kante,
Pfeiltasten blättern, „⇔ Spalten" zeigt weitere Kennwerte, „✕ Schließen" (oben fixiert) holt das
Menü zurück; CSV und GeoJSON exportieren die gefilterten Kanten. Die zweite Ansicht „Dezile" zeigt
die Dezilstaffelung (Wertebereich, Mittel, Kantenzahl je Dezil, berechnet mit derselben
Perzentilformel wie das Rang-Abzeichen; Klick filtert auf das Dezil). Die Abzeichen der
Kantendetails sind Knöpfe: „Rang x von y" öffnet die Rangliste in einem Fenster um die Kante (auch
bei Rang 40.000 ohne alle Zeilen davor zu laden), „Perzentil" und „Dezil" öffnen die Dezile. „Straßenzug <Nr.>" im Panel zoomt
auf alle Kanten derselben Nummer und öffnet eine Auswertung mit Max, Min und Median der aktuellen
Variable als Sprungziele.

## Amtliche Gefahrenkarten (WMS)

Unter „Ebenen" lassen sich die Originalkarten einblenden, aus denen die Arbeit ihre
Gefahrengrößen ableitet; die Bilder kommen direkt von den Diensten (beide mit CORS-Freigabe,
daher auch im PNG-Export) und brauchen Internet:

- BKG, Hinweiskarte Starkregengefahren (`sgx.geodatenzentrum.de/wms_starkregen`, Layer `ni_*`):
  Überflutungstiefe, Fließgeschwindigkeit und Fließrichtung (nur Maßstab 1:500 bis 1:4.250, ab
  Zoom 16) für das extreme Ereignis (100 mm in 1 h, Szenario der Arbeit) und das außergewöhnliche
  Ereignis (100-jährlich nach KOSTRA);
- NLWKN, Dienst „Hochwasserschutz" (`umweltkarten-niedersachsen.de/.../HWSchutz_wms`): Wassertiefen
  Binnenland für HQextrem, HQ100 und HQhäufig sowie die festgesetzten und vorläufig gesicherten
  Überschwemmungsgebiete. Fließgeschwindigkeiten gibt es für Flusshochwasser nicht.

Ist eine dieser Ebenen an, fragt ein Klick in die Karte die Dienste am Punkt ab (GetFeatureInfo):
beim BKG Tiefe in cm und Geschwindigkeit in m/s (dazu ihr Produkt), beim NLWKN die Tiefenklasse.
Dessen Klassencodes sind 1 bis 5 (HQ100, HQhäufig) bzw. 11 bis 15 (HQextrem) für die fünf
Tiefenklassen der Legende und 21 bis 25 für dieselben Klassen hinter Schutzanlagen; geprüft an
Flächen, deren Klasse aus den HWRM-Daten der Arbeit bekannt ist (11, 12, 21, 22, 1, 2), die
übrigen folgen der Legendenreihenfolge. Dienste, Layer und Abfragegruppen stehen als Daten in
`docs/js/config.js` unter `wms`.

Tipps: Beim ersten Anklicken einer Variable oder Karte aus einer Gruppe bietet ein Hinweis die
passenden Ebenen als Option an (Texte und Aktionen in `docs/data/glossar.json` unter `tipps`).
Die Karte merkt sich die Herkunft: Eine über den Tipp eingeblendete Ebene gehört zu dieser Gefahr,
bleibt innerhalb der Gruppe bestehen und wird ausgeblendet, sobald eine andere Gruppe gewählt wird
(egal ob per Klick, Tastatur oder Link), damit sich die Gefahrenkarten nicht überlagern. Unter
„Ebenen" von Hand geschaltete Ebenen bleiben unberührt; wer eine Tipp-Ebene dort aus- und wieder
einschaltet, macht sie dauerhaft.

## Handbuch („Anleitung")

„Anleitung" (A) öffnet das Handbuch in der rechten Hälfte; Menü und Kantendetails klappen dafür
ein, die Karte bekommt die linke Hälfte (Breite am linken Rand ziehbar, auf dem Telefon ein Blatt
über der unteren Kartenhälfte). Beim ersten Besuch öffnet es von selbst (Merker
`wk.handbuch.gesehen`). Die Übersicht „Anleitung" (fetter Reiter) zeigt Kacheln je Kapitel, nach
Teilen gruppiert; „▸ n Folien" klappt die Folientitel aus. Ein Klick öffnet das Kapitel als eigenen
Reiter mit Zoom-Animation aus der Kachel, „‹ Übersicht" führt zurück. Folien blättern mit den
Knöpfen, den Punkten oder ← →; auf der letzten Folie führt der Knopf ins nächste Kapitel.

Jede Folie kann eine Kartenansicht tragen (Voreinstellung, Variable oder nur das Netz,
Kontextnetz, Hintergrund, Ebenen, Kante, Ausschnitt). Solange „Karte folgt" an ist, stellt das
Blättern die Karte ein; „Karte zurücksetzen" holt den Zustand von vor dem ersten Eingriff zurück
und schaltet „Karte folgt" aus. Ohne Variable zeichnet das Handbuch das ganze Netz dunkel
(Kontextnetz „gesamtes Netz (dunkel)", Farbe `netz_dunkel` des Schemas), mit Variable bleibt es
graues Kontextnetz. Kartenlinks im Text (◉) stellen die Karte ebenfalls ein, Begriffe (gepunktet
unterstrichen) öffnen ihre Erklärung. Die erste Nennung jedes Begriffs auf einer Folie verlinkt der
Build selbst (`_begriffe_verlinken` in `handbuch.py`, Wortformen in `glossar.json` unter
`begriffe.<key>.formen`), dieselben Formen verlinken in Popups, Glossar-Dialog und Glossar-Kapitel
die Begriffe innerhalb der Erklärtexte (`WK.glossar.verlinken`), wie Querverweise bei Wikipedia.
Allgemeine Wörter wie Kante, Gefahr oder Exposition haben keine Formen und bleiben unverlinkt. Belege zeigen beim Überfahren die Vollangabe (Klick heftet
sie an). Solange das Handbuch angedockt ist, zeigt ein Kärtchen unten links Wert und Rang der
gewählten Kante, „Alle Kennwerte" blendet das Handbuch aus und öffnet die Kantendetails.

⧉ löst das Handbuch als Bild-in-Bild-Fenster (Document Picture-in-Picture, Chromium) heraus, ↗ als
eigenes Fenster; ist Bild-in-Bild von der Detailkarte belegt oder nicht verfügbar, öffnet ein
eigenes Fenster. ⇲ dockt wieder an. Die Suche im Handbuch und die Suchleiste oben finden Begriffe
(Glossar) und Sätze aller Folien; ein Treffer springt an die Stelle und markiert das Wort. Der
Permalink trägt Kapitel und Folie (`hb=<kapitel>.<folie>`).

Die Texte liegen im Vault der Arbeit, Ordner `0_Masterarbeit\Webkarte_Handbuch\`, je Kapitel eine
Markdown-Datei (Format in `_Lies_mich.md` dort). `build_webkarte.py --handbuch` (und jeder volle
Build) wandelt sie mit pandoc und citeproc (Bibliothek und GEO-UOS-Zitierstil wie beim PDF der
Arbeit) nach `docs/data/handbuch/inhalt.json` und `literatur.json`, kopiert Bilder nach
`docs/data/handbuch/bilder/` und schreibt `_Pruefbericht.md` in den Vault-Ordner: offene Belege,
ungültige Karten-, Begriffs- und Kapitelverweise, Begriffe außerhalb der Nomenklatur der Arbeit
(Liste `_Begriffsabgleich.md`), Anonymisierungstreffer (Liste `_Anonymisierung.md`, bleibt privat
im Vault) und Gedankenstriche oder Semikolons im Fließtext. Ist der Vault nicht erreichbar, bleibt
der letzte Stand von `docs/data/handbuch/` stehen.

Das Glossar-Kapitel führt alle Begriffe aus `Glossar.md` der Arbeit (Feld `arbeit` in
`glossar.json`) und die Kurztexte der Karte in einer filterbaren Liste.

Schaubilder: Obsidian-Canvas aus `Webkarte_Handbuch\schaubilder\` (je Canvas eine gleichnamige
Markdown-Datei mit Erklärung und Kartenansicht je Knoten) baut der Build nach
`docs/data/handbuch/schaubilder/<name>.json`; `docs/js/schaubild.js` zeichnet sie als SVG. Ein Klick
auf einen Knoten zeigt Text und Erklärung, hebt die Kette davor und danach hervor (Verbindungen
zwischen Gruppen gelten für alle Knoten der Gruppe) und stellt die Kartenansicht des Schritts ein,
solange „Karte folgt" an ist; ◉ markiert Knoten mit Kartenansicht. „▶ Abspielen" geht die Schritte
im Takt durch (Reihenfolge aus `abspielen` oder entlang der Pfeile), ‹ › schalten von Hand. Ziehen
verschiebt, Doppelklick, Strg und Mausrad sowie + und − zoomen, ⤢ zeigt alles, ⛶ füllt das
Handbuch. Die Farben 1 bis 6 der Canvas kommen aus dem Abschnitt `schaubild` des Farbschemas.

Eigene Schaubild-Typen melden sich über `WK.schaubild.typ(name, fabrik)` an (`docs/js/schaubilder/`):
`balltal` (Ball-und-Tal-Heuristik als Simulation: Engineering Resilience mit Rückkehrzeit, Ecological
Resilience mit zwei Becken, Störung und Dauerbelastung bis zum Kipppunkt) und `simpson` (die vier
Determinanten als Blüte mit den Treibern der Arbeit, Inhalte aus `schaubilder/simpson.json` im Vault,
Treiber mit ◉ stellen die Karte ein). Datendateien `*.json` im Schaubild-Ordner übernimmt der Build
unverändert und prüft ihre Kartenverweise.

Erklärer der Methode (gemeinsame Werkzeuge in `schaubilder/werkzeug.js` als `WK.sbx`):

- `dijkstra`: Verbindungsbedeutung am Beispielnetz (`schaubilder/beispielnetz.json` im Vault) in fünf
  Modi: `saum` (Ausweichraum mit Fünf-Kilometer-Saum, Vergleich ohne Saum), `vereinfachen` (Sackgassen
  iterativ, Kurvenknoten auflösen), `dijkstra` (Schritt für Schritt mit Tempo), `sperren` (Umweg und
  Reisezeitanstieg eines Paares) und `mittel` (Anstieg über alle relevanten Paare, alle Kanten
  nacheinander, Knopf zu den echten Kanten). Gerechnet wird wie in `link_importance_parallel.py`:
  Summe der Anstiege durch die Zahl der relevanten Paare, gesperrt werden Kanten mit Mitte im Landkreis.
- `perzentil`: Rohwerte und Perzentilränge der echten Kanten (Modi `importance`, `pluvial`, `hitze`),
  Vergleich mit der Min-Max-Normierung, Wert ziehen zeigt den Rang.
- `verschneidung`: alle Kanten der Bezugsmenge als Punkte aus Rang der Verbindungsbedeutung und Rang
  der Gefahr (Modi `pluvial` mit `imp_pct_pluvial` × `dv_pct`, `fluvial` mit `imp_pct_nb` ×
  `haz_pct_nb`, `hitze` mit `imp_pct` × `heat_pct`), oberstes Dezil, additiver Vergleich, gedachte
  Kante über zwei Regler, Klick wählt die Kante in der Karte.
- `hschema`: Gefährdungsstufen H1 bis H6 aus Tiefe und Geschwindigkeit mit allen Kanten als Punkte
  (`pluvial`) und die Zuordnung der fluvialen Tiefenklassen (`fluvial`), Stufen und Texte aus
  `schaubilder/hschema.json`.
- `komposit`: Pixelreihe des heißesten Pixels mit wählbarem Perzentil und Mindestzahl der Termine
  (`stapel`) und Puffer je Kante mit Kronenbreite, Innenradius und Mindestbelegung (`puffer`), Daten
  aus `schaubilder/komposit.json`.
- `belastungsprofil`: Schnittmengen der obersten Dezile, gezählt aus `hoch_pluvial`,
  `hoch_fluvial_bf` und `hoch_heat`; ein Klick zeigt genau diese Kanten in der Karte.

Rechenweg je Kante (`schaubilder/rechenweg.js`, Typ `rechenweg`, Modi `pluvial`, `fluvial`, `hitze`):
zeigt für die gewählte Kante Verbindungsbedeutung und Gefahrengröße in der Verteilung ihrer
Bezugsmenge, den aufsteigenden Rang (gespeicherter Perzentilrang mal n, bei Gleichstand halbzahlig),
das Produkt der beiden Ränge mit Abgleich gegen den gespeicherten Index, den Rang von oben, das oberste
Dezil (aus `hoch_*`) und das Belastungsprofil. Dazu je Gefahr die unnormierte Fassung (`vi_roh`), den
Index mit Querbauwerken (`vi_pct_fluvial_voll`) oder die Bewertungsvarianten (`vi_pct_heat_v2` bis `_v4`,
`robust_n`). Ohne Index nennt er den Grund (nicht aktiv, Querbauwerk, nicht überflutet, Querungspunkt,
Prüffall, keine Komposittemperatur). Der Knopf „Rechenweg" im Kantenpanel und im Kärtchen öffnet das
Kapitel `rechenweg` bei der Gefahr der gezeigten Variable, das Schaubild folgt jeder weiteren Auswahl.
`build_webkarte.py --handbuch` rechnet dasselbe Produkt für alle Kanten aus den `attr_*.json` nach
(`rechenweg_pruefen` in `webkarte_bau/handbuch.py`, Abschnitt im Prüfbericht) und prüft Kantennummern
in Kartenangaben und Schaubildern. Eine Folie ohne Kartenangabe lässt die Karte unverändert.

Weitere Typen: `trichter` (`schaubilder/trichter.js`) zählt aus den Kartendaten, wie viele Kanten auf jeder
Stufe von allen Kanten über die aktiven Kanten und die Bezugsmengen je Gefahr bis zum obersten Dezil und zum
Belastungsprofil übrig bleiben, mit den Ausschlüssen je Stufe, ein Klick zeigt die Stufe in der Karte.
`failsafe` (`schaubilder/failsafe.js`) zeigt Fail-Safe und Safe-to-Fail als schematische Kurven der
verbleibenden Funktion über der Stärke einer Störung. `leistungskurve` zeigt die Leistung eines Netzes über die
Zeit und daran Robustheit, Vulnerabilität, Zuverlässigkeit, Resilienz und den Disaster Life Cycle, mit
Folgeereignis. `compound` simuliert 1.500 Jahre zweier Treiber mit einstellbarer Abhängigkeit (fester
Zufallsstrom) und zählt gemeinsame Extreme gegen die Erwartung bei Unabhängigkeit. `abtastung` zeigt an
erfundenem Gelände, wie die Wassergefahren auf die Kante kommen: Stützpunkte im Meterabstand mit Tiefe,
Geschwindigkeit und Produkt am selben Punkt wie in `h_schema_vollnetz_sampling.py` und
`flut_sampling_parallel.py` (fehlender Rasterwert zählt als fehlend, nicht als trocken), beim Flusshochwasser
die höchste geschnittene Tiefenklasse, die überflutete Länge und der Querungspunkt. `netzform` stellt ein
erfundenes städtisches Raster einem ländlichen Baum gegenüber, berechnet Knotengrad, Sackgassenanteil, Knoten
ab drei Anschlüssen und cut links live und zeigt die Landkreiswerte aus der Tabelle der Netzkenngrößen. Ein
Klick sperrt eine Kante und nennt den mittleren Umweg oder die abgetrennten Knoten. `risikomatrix` zeigt die
Risikomatrix nach Berdica (2002, S. 118 f.) mit der Diagonale als Frontlinie, Fail-Safe und Safe-Fail als
Verschiebung nach links oder unten und die konditionale Vulnerabilität, bei der die Matrix auf die
Konsequenzachse zusammenfällt. Ein Klick in die Matrix setzt ein eigenes Ereignis. `stufenfolge` führt in fünf
Stufen vom Vulnerabilitätsbegriff des IPCC AR4 über den SREX und die Risikotriade des AR5 und ihre Lücken zu den
vier Determinanten nach Simpson et al. (2021). Die Formen wandern zwischen den Stufen, Farben und Namen der
Determinanten kommen aus `schaubilder/simpson.json` wie in der Simpson-Blüte. Die Simpson-Blüte hat einen
zweiten Modus `wechsel` (`simpson_wechsel.js`), die interaktive Fassung der Abbildung zur Interaktion der
Determinanten mit Positionen und Pfeilwegen aus dem Block `wechselwirkungen` in `simpson.json`. `rundgang`
liefert die kleinen Diagramme der Ergebnisrundgänge (Modi `achsen`, `versiegelung`, `gewaesser`), die ersten
beiden live aus den Kartendaten, die Werte je Gewässer aus `schaubilder/rundgang.json` mit Summenprüfung gegen
die Karte. Das Kapitel „Interviews und Reaktion" nutzt zwei
Canvas aus dem Vault, `inhaltsanalyse` und `wirkgefuege`.

`quellen` (`schaubilder/quellen.js`, Kapitel „Quellen und Themen" unter „Nachschlagen") zeigt, wie sich die
Themen der Arbeit über gemeinsam zitierte Quellen überschneiden: Netz (Themen auf dem Kreis, Quellen am
Schwerpunkt ihrer Themen), Matrix (Anzahl oder Jaccard), Schnittmengen (UpSet) und Sehnendiagramm, mit gemeinsamer
Auswahl und Filtern (mindestens k Themen, Teil der Arbeit, Suche). Die Daten baut `webkarte_bau/quellen_themen.py`
im Handbuch-Build: Belege je `{#sec:…}`-Abschnitt aus v10, Themen je Abschnitt aus dem YAML-Block in
`Webkarte_Handbuch/_Themenzuordnung.md`, Vollangaben per citeproc (sie gehen auch in `literatur.json`, damit das
Beleg-Popup jede Quelle kennt). Dazu kommen im Masterarbeits-Ordner abgelegte, aber nicht zitierte Paper mit klar
lesbarem Datei- oder Ordnernamen. Ihr Thema ergibt sich aus dem Ablageordner (`vault.ablage`), aus dem Kapitel
eines früheren Stands (`Literaturverweise.md`) oder aus `zusatz`. Sie erscheinen als Ringe, „Quellen" blendet
sie ein und aus (Angabe `bestand`). Kennzahlen, nicht zugeordnete Abschnitte und ausgelassene Dateien stehen in
`_Pruefbericht_Quellen.md` im Vault. Eine eigenständige Vorschau liegt in `../webkarte_module/quellen_themen`.

Kartenangaben im Handbuch kennen dafür zwei weitere Schlüssel: `menge: {spalte: wert}` blendet nur
Kanten ein, die alle Bedingungen erfüllen (fehlende Werte zählen als 0), `klassen: [..]` zeigt nur
diese Klassen einer kategorialen Variable. Beides verschwindet mit der nächsten Folie oder sobald
Voreinstellung oder Variable von Hand gewechselt werden. Die Farben der Erklärer (Weg, Umweg,
festgelegt, aktuell, gesperrt, Kreis, Saum, Wolke) stehen im Abschnitt `schaubild` des Farbschemas.

Theoriekapitel: `webkarte_bau/handbuch_import.py` hat den alten Theorieblock (Whole Draft) einmalig in
fünf Kapiteldateien des Vaults übertragen (Wortlaut erhalten, Begriffe der abgegebenen Fassung,
Seitenzahlen aus `Literaturverweise.md` bei hinreichend ähnlicher Aussage). Jede Änderung steht in
`_Import_Theorie_Pruefliste.md`. Ein erneuter Lauf überschreibt nur mit `--ueberschreiben`.

## Geführte Tour, Glossar und ?-Knöpfe

Die geführte Tour durch alle Bedienelemente startet im Handbuch, Kapitel „Bedienung der Karte"
(einzelne Folien springen mit „An der Karte zeigen" an die passende Stelle der Tour), oder unter
„Hilfe". Die ?-Knöpfe an Abschnitten, Gruppen, Variablen,
Bedienelementen, in der Legende und an jeder Zeile der Kantendetails öffnen eine Kurzerklärung mit
verwandten Begriffen; das ganze Glossar steht unter „Hilfe". Alle Texte liegen als Daten in
`docs/data/glossar.json`:

- `begriffe`: `kurz` (Erklärtext, von Hand gepflegt), `glossar` (fett gesetzter Begriff in
  `Glossar.md` der Arbeit), `lang` (dessen Wortlaut), `siehe` (verwandte Begriffe), `formen`
  (Wortformen für die automatische Verlinkung, reguläre Ausdrücke mit nur `(?:…)`-Gruppen, gültig in
  Python und JavaScript);
- `gruppen`, `variablen` (Variablen und Panel-Spalten; ohne eigenes `kurz` gilt die Beschreibung
  aus `meta.json`), `bedienung` (Abschnitte und Bedienelemente; auch die Texte der Tour).

`build_webkarte.py --glossar` liest den Wortlaut neu aus `Glossar.md` ein (Pfad in
`webkarte_bau/glossar.py`, Querverweise wie `[@tbl:…]` werden entfernt) und lässt alles andere
unangetastet; jeder volle Build tut dasselbe. Ist `Glossar.md` nicht erreichbar, bleibt der
zuletzt eingelesene Wortlaut stehen.

## Meldungen (GitHub-Issues)

„Melden" (M, auch im Panel je Kante) öffnet ein Formular für Fehler, Datenauffälligkeiten, Wünsche
und Feedback. Die Seite ist statisch und enthält kein Zugangstoken: sie öffnet das passende
Issue-Formular des Repositories (`.github/ISSUE_TEMPLATE/*.yml`, Labels `bug`, `enhancement`,
`question`) mit Titel, Beschreibung und Kartenzustand (Link zur Ansicht, Variable, gewählte Kante,
Datenstand, Browser) vorausgefüllt; abgeschickt wird auf GitHub mit dem Konto der meldenden Person.
Ohne Konto bleibt „Text kopieren"; ein E-Mail-Knopf erscheint, wenn in `docs/js/config.js` unter
`report.email` eine Adresse steht. Repository und öffentliche Adresse stehen ebenfalls dort.

## Farbschemata (austauschbare Farben)

Farben liegen nicht im Code, sondern in `docs/data/farbschemata/*.json`; `paletten.json` enthält
matplotlib-Colormaps als 33 Stops. `arbeit.json` wird bei jedem Build aus `abb_helfer.py`
abgeleitet und reproduziert die Abbildungen der Arbeit. Ein Schema hat:

- `rollen`: je Farbrolle (`pluvial`, `fluvial`, `heat`, `compound`, `importance`, `coverage`)
  entweder `{"palette": "Blues", "lo": 0.15, "hi": 1.0, "umkehren": false, "gamma": 1.0}`
  (wie `abb_helfer._trunc`) oder freie Stops `{"stops": [[0, "#…"], [1, "#…"]]}`;
- `kategorien`: je kategorialer Spalte explizite Farben `{"farben": {"H1": "#…"}}` oder
  `{"abgeleitet": "pluvial", "werte": ["H1", …], "extra": {"querbauwerk": "#c8c8c8"}}`
  (Stufen wie `stufenfarben`, linspace 0,20–1,0);
- `quintile` (Zweifarb-Rampen Q1–Q5 mit Linienbreiten), `breiten` (je Variable oder Kategorie),
  `kontext` (Kontextnetz, Kreisgrenze, Auswahl, Halo, Hintergrund, Gitter, Pins), `kein_wert`.

Fehlende Einträge werden aus `arbeit` ergänzt, fehlerhafte Dateien fallen auf `arbeit` zurück.
Der Farbeditor in der App (Taste `C`) schreibt dasselbe Format (Export/Import als JSON,
Speichern im Browser). Karte, Legende, Detailkarte und alle Exporte lesen ausschließlich aus
dem aktiven Schema (`WK.stil`).

## Datenformat

`kanten.json` (Format `kanten-kompakt-1`): Feature-id = `edge_id` aus Layer 04, Koordinaten als
Ganzzahlen (Grad × 10^5), erster Punkt absolut, weitere als Differenz; Attribute spaltenweise,
dünn besetzte Spalten als `{"i": [Indizes], "w": [Werte]}`, Textspalten mit ≤ 64 Werten als Codes.
`attr_<gruppe>.json` (Format `tabelle-kompakt-1`) ergänzen die Kennwerte je Gefahr; der Browser
verknüpft sie über die id (`WK.daten`). `kanten_keys.csv` verbindet id und Schlüssel `u|v|osmid`.

## Lizenzen

Straßennetz © OpenStreetMap-Mitwirkende (ODbL). Hintergrundkarten: TopPlusOpen © BKG
(dl-de/by-2-0), Luftbild DOP20 © LGLN (CC BY 4.0), Sentinel-2 cloudless by EOX (CC BY-NC-SA 4.0),
OpenStreetMap (ODbL), OpenTopoMap (CC BY-SA 3.0). WMS-Gefahrenkarten: Hinweiskarte
Starkregengefahren © BKG (Jahr des Datenbezugs) dl-de/by-2-0 (Quellenvermerk und Datenquellen laut
Dienst), Hochwassergefahrenkarten HWRM-RL © NLWKN. Gefahrendaten: BKG-Hinweiskarte Starkregen
(© GeoBasis-DE/BKG), Hochwassergefahrenkarten HWRM-RL (© NLWKN, dl-de/by-2.0), Landsat 8/9
(USGS/NASA), Copernicus HRL (© European Union). Bibliotheken: MapLibre GL JS (BSD-3), proj4js (MIT),
qrcodejs (MIT), Open Sans (OFL).
