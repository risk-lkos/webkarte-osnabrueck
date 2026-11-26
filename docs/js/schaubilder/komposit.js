/* Schaubild "komposit": die Bildverarbeitung der Hitze.
   stapel  Pixelreihe des heissesten Pixels der Arbeit ueber alle Termine, der Groesse nach geordnet, Perzentil waehlbar,
           Bewoelkung zuschaltbar bis unter die Mindestzahl von 16 freien Beobachtungen.
   puffer  Kante mit Puffer und 30-m-Pixeln, Kronenbreite und Innenradius je Baulastebene, Mindestbelegung des Puffers.
   Daten aus data/handbuch/schaubilder/komposit.json (Pixelreihe aus der Abbildung der Arbeit, Breiten aus der Tabelle
   der Querschnittsbreiten). Die Pixelwerte im Pufferschema sind schematisch. */
(() => {
  const X = WK.sbx, U = WK.util;

  WK.schaubild.typ('komposit', (spec, ctx) => {
    const R = X.rahmen('komposit');
    X.laden(spec.quelle || 'komposit', R, d => aufbauen(R, d, spec || {}, ctx));
    return R.wrap;
  });

  // Perzentil wie in der Pipeline der Arbeit: sortieren, linear zwischen den Nachbarn interpolieren
  function rang(werte, p) {
    const s = werte.slice().sort((a, b) => a - b), n = s.length;
    if (!n) return NaN;
    const pos = (n - 1) * p / 100, u = Math.floor(pos), o = Math.ceil(pos);
    return s[u] + (pos - u) * (s[o] - s[u]);
  }
  // reproduzierbare Pseudozufallsfolge
  function zufall(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }

  function aufbauen(R, d, spec, ctx) {
    const F = X.farben();
    const S = { modus: spec.modus === 'puffer' ? 'puffer' : 'stapel', p: d.pixel.perzentil, wolken: 0, ebene: 'bundesstrasse', r: d.puffer.radius, ring: false, luecke: false };
    const modi = X.gruppe([['stapel', 'Komposit je Pixel', 'Vom Termin zur Komposittemperatur'], ['puffer', 'Puffer je Kante', 'Von den Pixeln zur Kante']], m => { S.modus = m; zweite(); zeichnen(); });
    modi.setzen(S.modus); R.leiste.appendChild(modi.el);
    const kk = X.kartenKnopf(ctx, () => (S.modus === 'stapel' ? { preset: 'lst' } : { variable: 'lst_p90_mean' }), 'Karte dazu');
    if (kk) { R.leiste.appendChild(U.el('span', { class: 'sb-luecke' })); R.leiste.appendChild(kk); }
    function zweite() {
      R.zweite.innerHTML = '';
      if (S.modus === 'stapel') {
        const pr = X.regler('Perzentil', { min: 50, max: 100, wert: S.p, format: v => `${v}.` }, v => { S.p = v; zeichnen(); });
        R.zweite.appendChild(pr.el);
        R.zweite.appendChild(X.knopf('Median', 'Vergleichsvariante der Arbeit', () => { S.p = d.pixel.vergleich; pr.setzen(S.p); zeichnen(); }));
        R.zweite.appendChild(X.knopf('90.', 'Hauptvariante der Arbeit', () => { S.p = d.pixel.perzentil; pr.setzen(S.p); zeichnen(); }));
        const wl = X.regler('zusätzlich bewölkt', { min: 0, max: 30, wert: S.wolken, format: v => `${v}`, aria: 'Zahl zusätzlich bewölkter Termine' }, v => { S.wolken = v; zeichnen(); });
        R.zweite.appendChild(wl.el);
      } else {
        const opt = d.puffer.ebenen.map(e => [e.id, e.name]);
        R.zweite.appendChild(X.auswahl('Baulastebene', opt, S.ebene, v => { S.ebene = v; zeichnen(); }).el);
        R.zweite.appendChild(X.regler('Radius', { min: 10, max: 150, step: 5, wert: S.r, format: v => `${v} m` }, v => { S.r = v; zeichnen(); }).el);
        const cb = (text, key, titel) => { const i = U.el('input', { type: 'checkbox' }); i.checked = S[key]; i.addEventListener('change', () => { S[key] = i.checked; zeichnen(); }); return U.el('label', { class: 'sbx-regler', title: titel }, i, text); };
        R.zweite.appendChild(cb('Ringpuffer', 'ring', 'Fahrbahn bis zum Innenradius ausnehmen, wie in den Geometrieprüfungen'));
        R.zweite.appendChild(cb('Wolkenlücke', 'luecke', 'Einige Pixel ohne Kompositwert'));
      }
    }
    zweite();
    const svg = X.s('svg', { viewBox: '0 0 640 330', class: 'sb-svg sbx-svg komposit-svg', role: 'img', 'aria-label': 'Bildverarbeitung der Hitze' });
    R.buehne.appendChild(svg);
    const heiss = WK.stil.rampe('heat');

    // ------------------------------------------------------------ Komposit je Pixel
    const reihe = d.pixel.reihe;                                   // [datum, wert|null]
    const reihenfolge = (() => { const z = zufall(7), idx = reihe.map((r, i) => i).filter(i => reihe[i][1] !== null); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(z() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx; })();
    function zeichneStapel() {
      svg.innerHTML = '';
      const weg = new Set(reihenfolge.slice(0, S.wolken));
      const werte = reihe.map((r, i) => (r[1] === null || weg.has(i) ? null : r[1]));
      const gueltig = werte.filter(v => v !== null), n = gueltig.length, genug = n >= d.pixel.mindestens;
      const wert = genug ? rang(gueltig, S.p) : NaN;
      const tmin = 25, tmax = 62, t01 = v => (v - tmin) / (tmax - tmin);
      // Streifen der Termine
      const x0 = 30, bw = (610 - x0) / reihe.length;
      svg.appendChild(X.s('text', { x: x0, y: 14, class: 'sbx-label' }, `Der Stapel an diesem Pixel: ${reihe.length} Termine, grau ohne gültigen Wert`));
      reihe.forEach((r, i) => {
        const v = werte[i];
        const rect = X.s('rect', { x: x0 + i * bw + 0.5, y: 22, width: bw - 1, height: 26, rx: 2, fill: v === null ? (F.wolke || '#9aa3ad') : heiss.farbe(t01(v)), 'fill-opacity': v === null ? 0.45 : 1 });
        const ttl = X.s('title'); ttl.textContent = `${r[0]}: ${v === null ? (weg.has(i) ? 'zusätzlich bewölkt' : 'bewölkt oder ungültig') : X.zahl(v, 1) + ' °C'}`; rect.appendChild(ttl);
        svg.appendChild(rect);
      });
      // links: Zeitreihe, rechts: geordnet
      const y0 = 78, y1 = 300, py = v => y1 - (v - 28) / (62 - 28) * (y1 - y0);
      const lx0 = 50, lx1 = 330, rx0 = 380, rx1 = 620;
      for (const t of [30, 40, 50, 60]) {
        svg.appendChild(X.s('line', { x1: lx0, x2: rx1, y1: py(t), y2: py(t), class: 'sbx-linie', opacity: 0.12 }));
        svg.appendChild(X.s('text', { x: lx0 - 6, y: py(t) + 4, 'text-anchor': 'end', class: 'sbx-achse' }, `${t} °C`));
      }
      svg.appendChild(X.s('text', { x: (lx0 + lx1) / 2, y: 70, 'text-anchor': 'middle', class: 'sbx-label' }, 'ein Pixel über alle Termine'));
      svg.appendChild(X.s('text', { x: (rx0 + rx1) / 2, y: 70, 'text-anchor': 'middle', class: 'sbx-label' }, `geordnet, ${S.p}. Perzentil`));
      const lp = []; reihe.forEach((r, i) => { if (werte[i] !== null) lp.push([lx0 + i / (reihe.length - 1) * (lx1 - lx0), py(werte[i])]); });
      if (lp.length > 1) svg.appendChild(X.s('path', { d: 'M ' + lp.map(p => p.join(' ')).join(' L '), fill: 'none', class: 'sbx-linie', 'stroke-width': 1.2, opacity: 0.7 }));
      for (const [x, y] of lp) svg.appendChild(X.s('circle', { cx: x, cy: y, r: 2.6, fill: 'var(--fg)' }));
      svg.appendChild(X.s('text', { x: lx0, y: y1 + 16, class: 'sbx-achse' }, reihe[0][0].slice(0, 4)));
      svg.appendChild(X.s('text', { x: lx1, y: y1 + 16, 'text-anchor': 'end', class: 'sbx-achse' }, reihe[reihe.length - 1][0].slice(0, 4)));
      const sortiert = gueltig.slice().sort((a, b) => a - b);
      const sx = i => rx0 + (sortiert.length > 1 ? i / (sortiert.length - 1) : 0.5) * (rx1 - rx0);
      if (sortiert.length > 1) svg.appendChild(X.s('path', { d: 'M ' + sortiert.map((v, i) => `${sx(i)} ${py(v)}`).join(' L '), fill: 'none', class: 'sbx-linie', 'stroke-width': 1.4 }));
      sortiert.forEach((v, i) => svg.appendChild(X.s('circle', { cx: sx(i), cy: py(v), r: 2.6, fill: 'var(--fg)' })));
      svg.appendChild(X.s('text', { x: (rx0 + rx1) / 2, y: y1 + 16, 'text-anchor': 'middle', class: 'sbx-achse' }, `Rang der Termine, n = ${n}`));
      if (genug) {
        const pos = (n - 1) * S.p / 100;
        svg.appendChild(X.s('line', { x1: lx0, x2: rx1, y1: py(wert), y2: py(wert), stroke: F.weg || '#d95f02', 'stroke-width': 1.8, 'stroke-dasharray': '6 4' }));
        svg.appendChild(X.s('line', { x1: sx(pos), x2: sx(pos), y1: py(wert), y2: y1, stroke: F.weg || '#d95f02', 'stroke-width': 1.2, 'stroke-dasharray': '2 3' }));
        svg.appendChild(X.s('circle', { cx: sx(pos), cy: py(wert), r: 6, fill: F.weg || '#d95f02' }));
        svg.appendChild(X.s('text', { x: rx0 + 4, y: py(wert) - 8, class: 'komposit-wert', fill: F.weg || '#d95f02' }, `${X.zahl(wert, 1)} °C`));
      } else svg.appendChild(X.s('text', { x: (rx0 + rx1) / 2, y: (y0 + y1) / 2, 'text-anchor': 'middle', class: 'komposit-wert', fill: F.gesperrt || '#d7191c' }, 'kein Kompositwert'));
      const median = genug ? rang(gueltig, 50) : NaN;
      R.info.innerHTML = '';
      R.info.appendChild(U.el('p', { html: `<strong>${d.pixel.titel}.</strong> ${d.pixel.text}` }));
      R.info.appendChild(U.el('p', { html: genug
        ? `${n} gültige Termine. Das ${S.p}. Perzentil ergibt <strong>${X.zahl(wert, 1)} °C</strong>${S.p === d.pixel.perzentil ? ', die Komposittemperatur dieses Pixels' : ''}. Der Median als Vergleichsvariante läge bei ${X.zahl(median, 1)} °C. Das hohe Perzentil bildet die Lastspitzen ab, die die Verformung des Belags treiben, und nicht den durchschnittlichen Sommertag.`
        : `Nur noch ${n} gültige Termine. Unter ${d.pixel.mindestens} freien Beobachtungen erhält ein Pixel keinen Kompositwert. Diese Abdeckungsschwelle stellt die Vergleichbarkeit der Pixel sicher.` }));
    }

    // ------------------------------------------------------------ Puffer je Kante
    function zeichnePuffer() {
      svg.innerHTML = '';
      const P = d.puffer, e = P.ebenen.find(x => x.id === S.ebene) || P.ebenen[0];
      // Massstab so, dass der Puffer samt runden Enden ins Bild passt
      const r = S.r, sk = Math.min(2.2, 128 / r), cy = 175, rpx = r * sk, xa = 24 + rpx, xb = 616 - rpx, laenge = (xb - xa) / sk;
      const m2px = v => v * sk;
      // Pixelraster 30 m, schematische Werte: waermer nahe der Fahrbahn
      const z = zufall(11), px = m2px(P.pixel_m), cols = Math.ceil(640 / px) + 1, rows = Math.ceil(330 / px) + 1;
      const ox = xa - Math.ceil(xa / px) * px, oy = cy - Math.ceil(cy / px) * px;
      const gitter = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = ox + i * px, y = oy + j * px, mitteY = (y + px / 2 - cy) / sk;
        const t = 36 + 11 * Math.exp(-(mitteY * mitteY) / (2 * 30 * 30)) + (z() - 0.5) * 3;
        const mx = x + px / 2, leer = S.luecke && mx > xa + 0.22 * (xb - xa) && mx < xa + 0.8 * (xb - xa);
        gitter.push({ x, y, t, leer });
        svg.appendChild(X.s('rect', { x, y, width: px, height: px, fill: leer ? (F.wolke || '#9aa3ad') : heiss.farbe((t - 30) / 22), 'fill-opacity': leer ? 0.35 : 0.55, stroke: 'var(--bg)', 'stroke-width': 0.6 }));
      }
      // Puffer als Kapsel um die Achse, Ringpuffer ohne Fahrbahn bis zum Innenradius
      const rp = m2px(r), ip = m2px(e.innen);
      svg.appendChild(X.s('path', { d: `M ${xa} ${cy - rp} L ${xb} ${cy - rp} A ${rp} ${rp} 0 0 1 ${xb} ${cy + rp} L ${xa} ${cy + rp} A ${rp} ${rp} 0 0 1 ${xa} ${cy - rp} Z`, fill: F.hervorhebung || '#d95f02', 'fill-opacity': 0.1, stroke: F.hervorhebung || '#d95f02', 'stroke-width': 2 }));
      svg.appendChild(X.s('rect', { x: xa - 10, y: cy - m2px(e.krone / 2), width: xb - xa + 20, height: Math.max(1.5, m2px(e.krone)), fill: 'var(--fg)', 'fill-opacity': 0.75 }));
      svg.appendChild(X.s('line', { x1: xa - 10, x2: xb + 10, y1: cy, y2: cy, stroke: 'var(--bg)', 'stroke-width': 1, 'stroke-dasharray': '6 5' }));
      if (S.ring) svg.appendChild(X.s('rect', { x: xa, y: cy - ip, width: xb - xa, height: 2 * ip, fill: 'url(#k-schraffur)', stroke: F.gesperrt || '#d7191c', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }));
      const defs = X.s('defs'), pat = X.s('pattern', { id: 'k-schraffur', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
      pat.appendChild(X.s('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: F.gesperrt || '#d7191c', 'stroke-width': 2 })); defs.appendChild(pat); svg.insertBefore(defs, svg.firstChild);
      // Bemassung
      svg.appendChild(X.s('line', { x1: xb - 24, x2: xb - 24, y1: cy - m2px(e.krone / 2) - 2, y2: cy - rp, stroke: 'var(--fg)', 'stroke-width': 1.4 }));
      svg.appendChild(X.s('text', { x: xb - 18, y: cy - rp / 2, class: 'komposit-wert', fill: 'var(--fg)' }, `${r} m`));
      svg.appendChild(X.s('text', { x: xa, y: 16, class: 'sbx-label' }, `Ausschnitt ${X.zahl(laenge, 0)} m, Pixel ${P.pixel_m} m, Werte schematisch`));
      // Belegung und Mittel im Puffer durch Abtastung im Meterraster
      let flaeche = 0, belegt = 0, summe = 0;
      const schritt = Math.max(1, Math.round(r / 25));
      for (let xm = 0; xm <= laenge; xm += schritt) for (let ym = -r; ym <= r; ym += schritt) {
        const x = xa + m2px(xm), y = cy + m2px(ym);
        // Kapsel: innerhalb von r um die Strecke
        const dx = xm < 0 ? xm : (xm > laenge ? xm - laenge : 0);
        if (dx * dx + ym * ym > r * r) continue;
        if (S.ring && Math.abs(ym) < e.innen) continue;
        flaeche++;
        const ci = Math.floor((x - ox) / px), cj = Math.floor((y - oy) / px);
        const c = ci >= 0 && ci < cols && cj >= 0 && cj < rows ? gitter[cj * cols + ci] : null;
        if (c && !c.leer) { belegt++; summe += c.t; }
      }
      const anteil = flaeche ? belegt / flaeche : 0, ok = anteil >= P.mindestanteil;
      const fahrbahn = Math.min(1, e.krone / (2 * r));
      R.info.innerHTML = '';
      R.info.appendChild(U.el('p', { html: `<strong>${e.name}:</strong> angenommene Kronenbreite ${X.zahl(e.krone, 1)} m, Innenradius des Ringpuffers ${X.zahl(e.innen, 1)} m. Die Fahrbahn nimmt im ${r}-m-Puffer ${X.zahl(fahrbahn * 100, 1)} % der Breite ein${r !== P.radius ? `, im ${P.radius}-m-Puffer der Arbeit ${X.zahl(Math.min(1, e.krone / (2 * P.radius)) * 100, 1)} %` : ''}.` }));
      R.info.appendChild(U.el('p', { html: `Belegt sind ${X.zahl(anteil * 100, 0)} % der Pufferfläche. ${ok ? `Die Kante erhält das Mittel der Pixel im Puffer, hier ${X.zahl(summe / belegt, 1)} °C in den schematischen Werten.` : `Das ist weniger als die Hälfte, die Kante erhält <strong>keinen Wert</strong>.`}` }));
      R.info.appendChild(U.el('p', { class: 'klein' }, `${P.text} Der Puffer erfasst den ganzen Trassenraum. Je schmaler die Straße, desto kleiner ist der Anteil der Fahrbahn an der gemessenen Fläche.`));
    }
    function zeichnen() { if (S.modus === 'stapel') zeichneStapel(); else zeichnePuffer(); }
    zeichnen();
  }
})();
