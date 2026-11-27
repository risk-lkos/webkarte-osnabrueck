/* Schaubild "abtastung": vom Raster und vom Polygon zur Kante, schematisch.
   Starkregen: Stuetzpunkte im Meterabstand entlang der Kante lesen Tiefe und Geschwindigkeit aus dem 1-m-Raster.
   Je Punkt wird Tiefe mal Geschwindigkeit gebildet. Die Kante erhaelt das Maximum, Tiefe und Geschwindigkeit stammen
   vom selben Stuetzpunkt, daraus folgt die Gefaehrdungsstufe. Ueberflutet heisst Tiefe ueber null, Zellen ohne
   Rasterwert (maskierte Dauerwasserflaechen) zaehlen als fehlend und nicht als null. Wie h_schema_vollnetz_sampling.py
   und flut_sampling_parallel.py.
   Flusshochwasser: Die Kante wird mit den Tiefenpolygonen verschnitten. Sie erhaelt die hoechste geschnittene
   Tiefenklasse, ueber die Klassenobergrenze einer Stufe zugeordnet, und die ueberflutete Laenge. Eine Bruecke in der
   Ueberflutungsflaeche ist ein Querungspunkt und bleibt ausserhalb des brueckenfreien Index.
   Gelaende, Werte und Kanten sind erfunden. */
(() => {
  const X = WK.sbx, U = WK.util;
  const BW = 48, BH = 16, Z = 13;                 // Starkregen: 48 x 16 Rasterzellen zu 1 m, 13 px je Zelle
  const FW = 48, FH = 30, FZ = 13;                // Flusshochwasser: 48 x 30 m, 13 px je Meter
  const STUFEN = [['H1', 0.3, 0.3, 2], ['H2', 0.6, 0.5, 2], ['H3', 0.6, 1.2, 2], ['H4', 1.0, 2.0, 2], ['H5', 4.0, 4.0, 4]];
  const stufe = (dv, d, v) => { for (const [h, a, b, c] of STUFEN) if (dv <= a && d <= b && v <= c) return h; return 'H6'; };
  const KLASSEN = [['0 bis 0,5 m', 0.5, 'H2'], ['über 0,5 bis 1 m', 1, 'H3'], ['über 1 bis 2 m', 2, 'H4'], ['über 2 bis 4 m', 4, 'H5'], ['über 4 m', null, 'H6']];

  // ---------------------------------------------------------------- erfundenes Gelaende fuer den Starkregen
  function zelle(i, j) {
    const cx = i + 0.5, cy = j + 0.5;
    if (cx > 35 && cx < 39 && cy > 3.5 && cy < 8.5) return null;            // Dauerwasserflaeche, kein Rasterwert
    const r2 = (cx - 14) ** 2 + (cy - 8) ** 2;
    const dM = 0.9 * Math.max(0, 1 - r2 / 30), vM = dM > 0 ? 0.12 + 0.18 * Math.sqrt(r2 / 30) : 0;   // Mulde: tief, langsam
    const ab = Math.abs((cx - 26.3) * 0.8 + (cy - 6.1) * 0.6);
    const dS = ab < 1.8 ? 0.48 * (1 - ab / 1.8) : 0, vS = ab < 1.8 ? 1.95 * (1 - (ab / 1.8) ** 2) : 0;  // Abflussbahn: flach, schnell
    const d = Math.round(Math.max(dM, dS) * 100) / 100;
    const v = Math.round((dS >= dM ? vS : vM) * 100) / 100;
    return { d: d > 0 ? d : 0, v: d > 0 ? v : 0 };
  }
  // Kante als Bezier-Kurve, Punkte im Abstand von 1 m wie im Skript (Anfang und Ende eingeschlossen)
  function bezier(p0, p1, p2) {
    const pt = t => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
    const fein = []; let laenge = 0, alt = pt(0);
    for (let k = 0; k <= 2000; k++) { const p = pt(k / 2000); laenge += Math.hypot(p[0] - alt[0], p[1] - alt[1]); fein.push([laenge, p]); alt = p; }
    const an = s => { let lo = 0, hi = fein.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (fein[m][0] < s) lo = m + 1; else hi = m; } return fein[lo][1]; };
    return { laenge, an, fein };
  }

  WK.schaubild.typ('abtastung', (spec, ctx) => {
    const R = X.rahmen('abtastung');
    aufbauen(R, spec || {}, ctx);
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    R.buehne.innerHTML = '';
    const F = X.farben();
    const S = { modus: spec.modus === 'fluvial' ? 'fluvial' : 'pluvial', ebene: 'dv', punkt: null, quert: false };
    const blau = WK.stil.rampe('pluvial'), hf = F.hervorhebung || '#d95f02', tuerkis = (F.farben || {})['5'] || '#53dfdd', rot = F.gesperrt || '#d7191c';

    const modi = X.gruppe([['pluvial', 'Starkregen', 'Abtastung des Rasters im Meterabstand'], ['fluvial', 'Flusshochwasser', 'Verschnitt mit den Tiefenpolygonen']], id => { S.modus = id; S.punkt = null; leisten(); zeichnen(); });
    modi.setzen(S.modus);
    R.leiste.appendChild(modi.el);
    R.leiste.appendChild(U.el('span', { class: 'sb-luecke' }));
    const kk = X.kartenKnopf(ctx, () => (S.modus === 'pluvial' ? { preset: 'pluvial_hstufen' } : { variable: 'h_klasse_fl' }), 'Stufen in der Karte');
    if (kk) R.leiste.appendChild(kk);
    const ebenen = X.gruppe([['d', 'Tiefe', 'Überflutungstiefe je Rasterzelle'], ['v', 'Geschwindigkeit', 'Fließgeschwindigkeit je Rasterzelle'], ['dv', 'Tiefe × Geschwindigkeit', 'Produkt je Rasterzelle']], id => { S.ebene = id; zeichnen(); });
    ebenen.setzen(S.ebene);
    const quer = U.el('label', { class: 'sbx-regler' }, U.el('input', { type: 'checkbox', onchange: e => { S.quert = e.target.checked; zeichnen(); } }), ' Kante führt als Brücke über den Fluss');
    function leisten() { R.zweite.innerHTML = ''; R.zweite.appendChild(S.modus === 'pluvial' ? ebenen.el : quer); }
    leisten();

    const svg = X.s('svg', { class: 'sb-svg sbx-svg ab-svg', role: 'img' });
    R.buehne.appendChild(svg);

    function zeichnen() { svg.innerHTML = ''; R.info.innerHTML = ''; if (S.modus === 'pluvial') pluvial(); else fluvial(); }

    // ---------------------------------------------------------------- Starkregen
    const kante = bezier([1, 9], [24, 5], [47, 6]);
    function pluvial() {
      const B = BW * Z, H = BH * Z + 30;
      svg.setAttribute('viewBox', `0 0 ${B} ${H}`);
      svg.setAttribute('aria-label', 'Rasterzellen mit Stützpunkten entlang einer Kante');
      const wert = c => (c ? (S.ebene === 'd' ? c.d : S.ebene === 'v' ? c.v : c.d * c.v) : null);
      const maxW = S.ebene === 'd' ? 0.9 : S.ebene === 'v' ? 1.9 : 0.75;
      for (let i = 0; i < BW; i++) for (let j = 0; j < BH; j++) {
        const c = zelle(i, j), w = wert(c), x = i * Z, y = (BH - 1 - j) * Z;
        if (!c) { svg.appendChild(X.s('rect', { x, y, width: Z, height: Z, fill: 'url(#ab-schraffur)', class: 'ab-loch' })); continue; }
        const farbe = w > 0 ? (S.ebene === 'dv' ? hf : S.ebene === 'v' ? tuerkis : blau.farbe(0.35 + 0.65 * Math.min(1, w / maxW))) : null;
        svg.appendChild(X.s('rect', { x, y, width: Z, height: Z, fill: farbe || 'var(--bg)', opacity: farbe ? (S.ebene === 'd' ? 1 : 0.15 + 0.85 * Math.min(1, w / maxW)) : 1, class: 'ab-zelle' }));
      }
      const defs = X.s('defs'), mu = X.s('pattern', { id: 'ab-schraffur', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
      mu.appendChild(X.s('rect', { width: 6, height: 6, fill: 'var(--bg3)' })); mu.appendChild(X.s('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'var(--fg2)', 'stroke-width': 1.5 }));
      defs.appendChild(mu); svg.insertBefore(defs, svg.firstChild);
      // Gitterlinien
      for (let i = 0; i <= BW; i++) svg.appendChild(X.s('line', { x1: i * Z, x2: i * Z, y1: 0, y2: BH * Z, class: 'ab-gitter' }));
      for (let j = 0; j <= BH; j++) svg.appendChild(X.s('line', { x1: 0, x2: BW * Z, y1: j * Z, y2: j * Z, class: 'ab-gitter' }));
      svg.appendChild(X.s('text', { x: 37 * Z, y: (BH - 9) * Z - 4, 'text-anchor': 'middle', class: 'ab-label' }, 'Teich, kein Rasterwert'));
      // Kante
      let d = ''; for (const [, p] of kante.fein.filter((_, k) => k % 20 === 0)) d += (d ? 'L' : 'M') + (p[0] * Z).toFixed(1) + ',' + ((BH - p[1]) * Z).toFixed(1);
      svg.appendChild(X.s('path', { d, fill: 'none', stroke: 'var(--fg)', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.25 }));
      // Stuetzpunkte
      const n = Math.max(Math.floor(kante.laenge) + 1, 2), punkte = [];
      for (let k = 0; k < n; k++) {
        const p = kante.an(kante.laenge * k / (n - 1)), c = zelle(Math.floor(p[0]), Math.floor(p[1]));
        punkte.push({ k, p, d: c ? c.d : null, v: c ? c.v : null, dv: c ? Math.round(c.d * c.v * 1000) / 1000 : null });
      }
      const gueltig = punkte.filter(q => q.dv !== null);
      const amMax = gueltig.reduce((a, q) => (q.dv > a.dv ? q : a), gueltig[0]);
      const tiefster = gueltig.reduce((a, q) => (q.d > a.d ? q : a), gueltig[0]);
      const schnellster = gueltig.reduce((a, q) => (q.v > a.v ? q : a), gueltig[0]);
      const nass = gueltig.filter(q => q.d > 0).length;
      for (const q of punkte) {
        const x = q.p[0] * Z, y = (BH - q.p[1]) * Z;
        const g = X.s('g', { class: 'ab-punkt', tabindex: 0 });
        if (q.dv === null) { g.appendChild(X.s('path', { d: `M${x - 3},${y - 3}L${x + 3},${y + 3}M${x - 3},${y + 3}L${x + 3},${y - 3}`, stroke: rot, 'stroke-width': 2 })); }
        else g.appendChild(X.s('circle', { cx: x, cy: y, r: 3.4, fill: q.d > 0 ? 'var(--fg)' : 'var(--bg)', stroke: 'var(--fg)', 'stroke-width': 1.2 }));
        g.addEventListener('mouseenter', () => { S.punkt = q; info(); });
        g.addEventListener('click', () => { S.punkt = q; info(); });
        svg.appendChild(g);
      }
      const ring = (q, farbe, text, oben) => {
        const x = q.p[0] * Z, y = (BH - q.p[1]) * Z;
        svg.appendChild(X.s('circle', { cx: x, cy: y, r: 8, fill: 'none', stroke: farbe, 'stroke-width': 3 }));
        svg.appendChild(X.s('text', { x, y: oben ? y - 13 : y + 22, 'text-anchor': 'middle', class: 'ab-marke', fill: farbe }, text));
      };
      ring(tiefster, blau.farbe(0.9), 'tiefster Punkt', true);
      if (schnellster !== amMax) ring(schnellster, tuerkis, 'schnellster Punkt', false);
      ring(amMax, hf, schnellster === amMax ? 'größtes Produkt, zugleich schnellster Punkt' : 'größtes Produkt', true);
      // Legende unten
      const ly = BH * Z + 20;
      svg.appendChild(X.s('circle', { cx: 8, cy: ly - 4, r: 3.4, fill: 'var(--fg)' })); svg.appendChild(X.s('text', { x: 16, y: ly, class: 'ab-label' }, 'überflutet'));
      svg.appendChild(X.s('circle', { cx: 98, cy: ly - 4, r: 3.4, fill: 'var(--bg)', stroke: 'var(--fg)' })); svg.appendChild(X.s('text', { x: 106, y: ly, class: 'ab-label' }, 'trocken'));
      svg.appendChild(X.s('path', { d: `M175,${ly - 7}L181,${ly - 1}M175,${ly - 1}L181,${ly - 7}`, stroke: rot, 'stroke-width': 2 })); svg.appendChild(X.s('text', { x: 186, y: ly, class: 'ab-label' }, 'kein Rasterwert'));
      svg.appendChild(X.s('text', { x: B - 4, y: ly, 'text-anchor': 'end', class: 'ab-label' }, 'eine Zelle = 1 m, Werte erfunden'));

      const getrennt = Math.round(tiefster.d * schnellster.v * 100) / 100;
      S.kennwerte = { n, bew: gueltig.length, nass, amMax, tiefster, schnellster, getrennt, h: stufe(amMax.dv, amMax.d, amMax.v), hGetrennt: stufe(getrennt, tiefster.d, schnellster.v) };
      info();
    }
    function info() {
      R.info.innerHTML = '';
      if (S.modus !== 'pluvial' || !S.kennwerte) return;
      const K = S.kennwerte, z = (v, d) => X.zahl(v, d);
      if (S.punkt) {
        const q = S.punkt;
        R.info.appendChild(U.el('p', { class: 'ab-punktinfo' }, U.el('strong', {}, `Stützpunkt ${q.k + 1}: `),
          q.dv === null ? 'kein Rasterwert. Der Punkt zählt als fehlend und nicht als trocken.'
            : `Tiefe ${z(q.d, 2)} m, Geschwindigkeit ${z(q.v, 2)} m/s, Produkt ${z(q.dv, 3)} m²/s${q.d > 0 ? '' : ', trocken'}.`));
      }
      const tab = U.el('table', { class: 'ab-tabelle' });
      const zeile = (a, b) => tab.appendChild(U.el('tr', {}, U.el('td', {}, a), U.el('td', {}, b)));
      zeile('Stützpunkte', `${K.n}, davon ${K.bew} mit Rasterwert`);
      zeile('überfluteter Anteil', `${z(K.nass / K.bew * 100, 0)} % der bewerteten Punkte`);
      zeile('Anteil ohne Rasterwert', `${z((K.n - K.bew) / K.n * 100, 0)} %`);
      zeile('größtes Produkt', `${z(K.amMax.dv, 3)} m²/s bei ${z(K.amMax.d, 2)} m und ${z(K.amMax.v, 2)} m/s am selben Punkt`);
      zeile('Gefährdungsstufe', U.el('strong', {}, K.h));
      R.info.appendChild(tab);
      R.info.appendChild(U.el('p', {}, `Der tiefste Punkt liegt in der Mulde mit ${z(K.tiefster.d, 2)} m, fließt dort aber kaum. Der schnellste liegt in der Abflussbahn mit ${z(K.schnellster.v, 2)} m/s bei geringer Tiefe. Würde man die beiden getrennten Maxima multiplizieren, ergäbe sich ${z(K.getrennt, 2)} m²/s und Stufe ${K.hGetrennt}. Deshalb verknüpft die Arbeit Tiefe und Geschwindigkeit am selben Stützpunkt.`));
      R.info.appendChild(U.el('p', { class: 'klein' }, 'Einen Stützpunkt überfahren zeigt seine Werte. Querbauwerke erhalten keine Stützpunkte und keine Stufe.'));
    }

    // ---------------------------------------------------------------- Flusshochwasser
    const flussY = x => 15 + 3 * Math.sin(x / 9);                    // Mittellinie des Flusses
    const klasseAn = (x, y) => {
      const a = Math.abs(y - flussY(x));
      if (a < 1.6) return 4; if (a < 4.5) return 3; if (a < 7.5) return 2; if (a < 10.5) return 1; if (a < 14) return 0; return -1;
    };
    function fluvial() {
      const B = FW * FZ, H = FH * FZ + 28;
      svg.setAttribute('viewBox', `0 0 ${B} ${H}`);
      svg.setAttribute('aria-label', 'Tiefenpolygone eines Flusshochwassers und eine verschnittene Kante');
      // Tiefenklassen als Baender entlang des Flusses (schematische Polygone), von der flachsten zur tiefsten
      const tiefe = [0.25, 0.45, 0.65, 0.85, 1];
      const ABSTAND = [14, 10.5, 7.5, 4.5, 1.6];
      svg.appendChild(X.s('rect', { x: 0, y: 0, width: B, height: FH * FZ, fill: 'var(--bg)' }));
      ABSTAND.forEach((o, k) => {
        let oben = '', unten = '';
        for (let x = 0; x <= FW; x += 0.5) {
          oben += (oben ? 'L' : 'M') + (x * FZ).toFixed(1) + ',' + Math.max(0, (FH - flussY(x) - o) * FZ).toFixed(1);
          unten = 'L' + (x * FZ).toFixed(1) + ',' + Math.min(FH * FZ, (FH - flussY(x) + o) * FZ).toFixed(1) + unten;
        }
        svg.appendChild(X.s('path', { d: oben + unten + 'Z', fill: k === 4 ? 'var(--fg2)' : blau.farbe(tiefe[k]), opacity: k === 4 ? 1 : 0.85 }));
      });
      let pf = ''; for (let x = 0; x <= FW; x += 1) pf += (pf ? 'L' : 'M') + x * FZ + ',' + (FH - flussY(x)) * FZ;
      svg.appendChild(X.s('path', { d: pf, fill: 'none', stroke: 'var(--bg)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }));
      svg.appendChild(X.s('text', { x: 3 * FZ, y: (FH - flussY(3)) * FZ + 4, class: 'ab-label' }, 'Fluss'));
      // Kante
      const k = S.quert ? bezier([20, 1], [24, 15], [27, 29]) : bezier([2, 29.5], [22, 19], [46, 24]);
      const laengen = [0, 0, 0, 0, 0]; let zl = 0;
      const schritt = k.laenge / 4000;
      for (let s = 0; s < k.laenge; s += schritt) { const p = k.an(s), kl = klasseAn(p[0], p[1]); if (kl >= 0) { laengen[kl] += schritt; zl += schritt; } }
      let d = ''; for (const [, p] of k.fein.filter((_, i) => i % 20 === 0)) d += (d ? 'L' : 'M') + (p[0] * FZ).toFixed(1) + ',' + ((FH - p[1]) * FZ).toFixed(1);
      svg.appendChild(X.s('path', { d, fill: 'none', stroke: 'var(--bg)', 'stroke-width': 8, 'stroke-linecap': 'round' }));
      svg.appendChild(X.s('path', { d, fill: 'none', stroke: S.quert ? rot : hf, 'stroke-width': 4.5, 'stroke-linecap': 'round' }));
      // Legende
      const ly = FH * FZ + 18; let lx = 4;
      KLASSEN.forEach(([t], i) => {
        svg.appendChild(X.s('rect', { x: lx, y: ly - 10, width: 12, height: 12, fill: i === 4 ? 'var(--fg2)' : blau.farbe(tiefe[i]), opacity: i === 4 ? 1 : 0.85 }));
        svg.appendChild(X.s('text', { x: lx + 16, y: ly, class: 'ab-label' }, t)); lx += t.length * 6.2 + 30;
      });
      const hoechste = laengen.reduce((a, l, i) => (l > 0.05 ? i : a), -1);
      R.info.innerHTML = '';
      const tab = U.el('table', { class: 'ab-tabelle' });
      KLASSEN.forEach(([t, , h], i) => { if (laengen[i] > 0.05) tab.appendChild(U.el('tr', {}, U.el('td', {}, `${t}, Stufe ${h}`), U.el('td', {}, `${X.zahl(laengen[i], 0)} m`))); });
      tab.appendChild(U.el('tr', {}, U.el('td', {}, U.el('strong', {}, 'überflutete Länge')), U.el('td', {}, U.el('strong', {}, `${X.zahl(zl, 0)} m`))));
      R.info.appendChild(tab);
      const [kt, , kh] = KLASSEN[hoechste];
      R.info.appendChild(U.el('p', {}, S.quert
        ? `Die Kante führt als Brücke über den Fluss und schneidet dabei die Klasse ${kt}, das ergäbe Stufe ${kh}. Eine Brücke in der Überflutungsfläche ist ein Querungspunkt. Sie bleibt außerhalb des brückenfreien Index, so wie die 15 Querungspunkte der Stufe H6 im Landkreis.`
        : `Die Kante erhält die höchste geschnittene Tiefenklasse, ${kt}. Über die Klassenobergrenze wird sie der Stufe ${kh} zugeordnet. Die überflutete Länge geht als Umfang der Exposition in die Kennwerte ein.`));
      R.info.appendChild(U.el('p', { class: 'klein' }, 'Für das Flusshochwasser liegen keine Geschwindigkeiten vor, deshalb zählt nur die Tiefenklasse. Gelände und Kante sind erfunden.'));
    }

    zeichnen();
  }
})();
