/* Schaubild "perzentil": vom Rohwert zum Perzentilrang mit den echten Kantenwerten.
   Oben die Rohwerte der Bezugsmenge M (schief), unten ihre Perzentilraenge (annaehernd gleichverteilt) oder zum Vergleich
   die Min-Max-Normierung. Ein Wert laesst sich oben ziehen, sein Rang erscheint unten.
   Rang wie in der Arbeit: Durchschnittsrang geteilt durch |M|. */
(() => {
  const X = WK.sbx, U = WK.util;
  const MODI = {
    importance: { titel: 'Verbindungsbedeutung', roh: 'importance_s', einheit: 's', menge: p => p.importance_s > 0, rolle: 'importance',
      mengeText: 'alle aktiven Kanten', karte: { preset: 'importance_grau' } },
    pluvial: { titel: 'Tiefe × Geschwindigkeit', roh: 'dv_max', einheit: 'm²/s', menge: p => typeof p.vi_pct === 'number', rolle: 'pluvial',
      mengeText: 'die aktiven Kanten mit Starkregen-Betroffenheit', karte: { variable: 'dv_max' } },
    hitze: { titel: 'Komposittemperatur', roh: 'lst_p90_mean', einheit: '°C', menge: p => typeof p.vi_pct_heat === 'number', rolle: 'heat',
      mengeText: 'die aktiven Kanten mit Temperaturwert', karte: { preset: 'heat_exposition' } },
  };
  const W = 640, H = 330, L = 54, RR = 18, OBEN = [18, 120], UNTEN = [196, 296], BINS = 40;

  WK.schaubild.typ('perzentil', (spec, ctx) => {
    const R = X.rahmen('perzentil');
    X.mitDaten(R, () => aufbauen(R, spec || {}, ctx));
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    const F = X.farben();
    const S = { modus: MODI[spec.modus] ? spec.modus : 'importance', unten: 'rang', x: null };
    const modi = X.gruppe(Object.entries(MODI).map(([id, m]) => [id, m.titel, `Rohwerte: ${m.titel}`]), m => { S.modus = m; S.x = null; rechnen(); zeichnen(); });
    modi.setzen(S.modus);
    R.leiste.appendChild(modi.el);
    const unten = X.gruppe([['rang', 'Perzentilrang', 'Rang geteilt durch die Zahl der Kanten'], ['minmax', 'Min-Max', 'Wert minus Minimum durch Spannweite']], v => { S.unten = v; zeichnen(); });
    unten.setzen(S.unten);
    R.zweite.appendChild(U.el('span', { class: 'klein' }, 'Unten: ')); R.zweite.appendChild(unten.el);
    const rangRegler = X.regler('Rang', { min: 0, max: 100, wert: 75, aria: 'Perzentilrang wählen', format: v => X.zahl(v / 100, 2) }, v => { S.x = quantil(v / 100); zeichnen(); });
    R.zweite.appendChild(rangRegler.el);
    const kk = X.kartenKnopf(ctx, () => MODI[S.modus].karte, 'Karte dazu'); if (kk) R.zweite.appendChild(kk);

    const svg = X.s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sb-svg sbx-svg perzentil-svg', role: 'img', 'aria-label': 'Rohwerte und Perzentilränge' });
    R.buehne.appendChild(svg);
    let D = null;
    function rechnen() {
      const m = MODI[S.modus], fs = WK.daten.features, werte = [];
      for (const fe of fs) { const p = fe.properties; if (m.menge(p) && typeof p[m.roh] === 'number') werte.push(p[m.roh]); }
      const sortiert = Float64Array.from(werte).sort();
      D = { m, werte, sortiert, n: werte.length, min: sortiert[0], max: sortiert[sortiert.length - 1], raenge: X.perzentilRaenge(werte) };
      if (S.x === null) S.x = quantil(rangRegler.wert / 100);
    }
    function quantil(p) { const s = D.sortiert; return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; }
    function rangVon(x) {
      // Anteil der Werte <= x, bei Gleichstand Durchschnittsrang
      const s = D.sortiert; let lo = 0, hi = s.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (s[mid] < x) lo = mid + 1; else hi = mid; }
      let lo2 = lo, hi2 = s.length; while (lo2 < hi2) { const mid = (lo2 + hi2) >> 1; if (s[mid] <= x) lo2 = mid + 1; else hi2 = mid; }
      return lo2 > lo ? ((lo + 1 + lo2) / 2) / s.length : lo / s.length;
    }
    const px = (v, a, b) => L + (v - a) / ((b - a) || 1) * (W - L - RR);
    function histo(werte, a, b, y0, y1, farbe, n) {
      const z = new Array(n).fill(0);
      for (const v of werte) { const i = Math.min(n - 1, Math.max(0, Math.floor((v - a) / ((b - a) || 1) * n))); z[i]++; }
      const mx = Math.max(...z), g = X.s('g');
      const bw = (W - L - RR) / n;
      z.forEach((c, i) => { const h = c / mx * (y1 - y0); g.appendChild(X.s('rect', { x: L + i * bw + 0.5, y: y1 - h, width: Math.max(0.5, bw - 1), height: h, fill: farbe, 'fill-opacity': 0.75 })); });
      g.appendChild(X.s('line', { x1: L, x2: W - RR, y1: y1, y2: y1, class: 'sbx-linie', 'stroke-width': 1 }));
      return { g, mx };
    }
    function achse(a, b, y, fmt) {
      const g = X.s('g');
      for (const t of U.ticks(a, b, 5)) { const x = px(t, a, b); if (x < L - 1 || x > W - RR + 1) continue; g.appendChild(X.s('line', { x1: x, x2: x, y1: y, y2: y + 4, class: 'sbx-linie' })); g.appendChild(X.s('text', { x, y: y + 16, 'text-anchor': 'middle', class: 'sbx-achse' }, fmt(t))); }
      return g;
    }
    function zeichnen() {
      if (!D) rechnen();
      svg.innerHTML = '';
      const m = D.m, rampe = WK.stil.rampe(m.rolle), farbeOben = rampe.farbe(0.75), farbeUnten = F.hervorhebung || farbeOben;
      const ho = histo(D.werte, D.min, D.max, OBEN[0], OBEN[1], farbeOben, BINS);
      svg.appendChild(ho.g); svg.appendChild(achse(D.min, D.max, OBEN[1], t => X.zahl(t, Math.abs(D.max - D.min) < 5 ? 2 : (Math.abs(D.max) >= 100 ? 0 : 1))));
      svg.appendChild(X.s('text', { x: L, y: 12, class: 'sbx-label' }, `Rohwerte: ${m.titel} in ${m.einheit}, ${X.zahl(D.n, 0)} Kanten`));
      const untenWerte = S.unten === 'rang' ? Array.from(D.raenge) : D.werte.map(v => (v - D.min) / ((D.max - D.min) || 1));
      const hu = histo(untenWerte, 0, 1, UNTEN[0], UNTEN[1], farbeUnten, 20);
      svg.appendChild(hu.g); svg.appendChild(achse(0, 1, UNTEN[1], t => X.zahl(t, 1)));
      svg.appendChild(X.s('text', { x: L, y: UNTEN[0] - 8, class: 'sbx-label' }, S.unten === 'rang' ? 'Perzentilrang 0 bis 1' : 'Min-Max-Normierung 0 bis 1'));
      // Marke: Wert oben, Rang unten
      const r = rangVon(S.x), mm = (S.x - D.min) / ((D.max - D.min) || 1), u = S.unten === 'rang' ? r : mm;
      const xo = px(S.x, D.min, D.max), xu = px(u, 0, 1);
      svg.appendChild(X.s('path', { d: `M ${xo} ${OBEN[0]} L ${xo} ${OBEN[1] + 20} C ${xo} ${(OBEN[1] + UNTEN[0]) / 2 + 10} ${xu} ${(OBEN[1] + UNTEN[0]) / 2} ${xu} ${UNTEN[0] - 4} L ${xu} ${UNTEN[1]}`, fill: 'none', stroke: F.weg || '#d95f02', 'stroke-width': 2.5, 'stroke-dasharray': '6 4' }));
      svg.appendChild(X.s('circle', { cx: xo, cy: OBEN[1], r: 7, fill: F.weg || '#d95f02', class: 'perz-griff' }));
      svg.appendChild(X.s('circle', { cx: xu, cy: UNTEN[1], r: 6, fill: F.weg || '#d95f02' }));
      const ziehfeld = X.s('rect', { x: L - 8, y: OBEN[0], width: W - L - RR + 16, height: OBEN[1] - OBEN[0] + 26, fill: 'transparent', class: 'perz-ziehen' });
      svg.appendChild(ziehfeld);
      ziehfeld.addEventListener('pointerdown', ev => { ziehfeld.setPointerCapture(ev.pointerId); setzeAus(ev); });
      ziehfeld.addEventListener('pointermove', ev => { if (ziehfeld.hasPointerCapture(ev.pointerId)) setzeAus(ev); });
      rangRegler.setzen(Math.round(r * 100));
      const anteil = X.zahl(r * 100, 0);
      R.info.innerHTML = '';
      R.info.appendChild(U.el('p', { html: `Bezugsmenge M sind ${m.mengeText}. Der Wert <strong>${X.zahl(S.x, m.einheit === '°C' ? 1 : 2)} ${m.einheit}</strong> hat den Perzentilrang <strong>${X.zahl(r, 2)}</strong>: ${anteil} % der Kanten in M haben einen gleich hohen oder niedrigeren Wert.${S.unten === 'minmax' ? ` Die Min-Max-Normierung ergäbe ${X.zahl(mm, 2)}.` : ''}` }));
      R.info.appendChild(U.el('p', { class: 'klein', html: S.unten === 'rang'
        ? 'Die Rohwerte sind stark ungleich verteilt, die Ränge dagegen fast gleichmäßig. Ein Rang sagt nur, wie viele Kanten darunter liegen, nicht wie weit. Deshalb lassen sich Ränge verschiedener Gefahren miteinander multiplizieren und vergleichen.'
        : 'Die Min-Max-Normierung behält die Schiefe der Rohwerte. Ein einzelner Extremwert bestimmt das Maximum und drückt alle übrigen Kanten nach unten. Zwischen den Gefahren wären solche Werte nicht vergleichbar.' }));
    }
    function setzeAus(ev) {
      const p = X.svgPunkt(svg, ev, W, H);
      const t = Math.max(0, Math.min(1, (p.x - L) / (W - L - RR)));
      S.x = D.min + t * (D.max - D.min);
      // auf den naechsten vorhandenen Wert ziehen, damit der Rang zu einer echten Kante gehoert
      const s = D.sortiert; let lo = 0, hi = s.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (s[mid] < S.x) lo = mid + 1; else hi = mid; }
      S.x = s[lo];
      zeichnen();
    }
    rechnen(); zeichnen();
  }
})();
