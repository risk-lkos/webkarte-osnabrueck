/* Schaubild "erklaer": einfache Erklaerbilder zu den Statistikbegriffen des Glossars. Jedes Bild rechnet mit einem
   kleinen erfundenen Zahlenbeispiel und zeigt, was ein Verfahren tut, nicht was in der Arbeit herauskam. Die Werte der
   Arbeit stehen in den Diagrammen der Schritte 33 bis 42 (Typ "statistik"). Zufallszahlen sind fest geseedet, damit
   jedes Bild bei jedem Oeffnen gleich aussieht.
   Modi: verteilungsmasse, korrelation, ausgleichsgerade (Ansicht r2 = Bestimmtheitsmass), partielle_korrelation,
   konfidenzintervall, standardabweichung, signifikanz, effektstaerke, morans_i, raeumliche_regression,
   permutationstest, kendalls_w, fehlermasse, monte_carlo, modularitaet (Netzbegriff).
   WK.erklaer.ausklapp(bild, ctx, titel) liefert ein Ausklappfeld, das das Bild erst beim Oeffnen baut. */
(() => {
  const X = WK.sbx, U = WK.util;
  const W = 480;
  const z = (v, d) => X.zahl(v, d);
  const FUSS = 'Erfundenes Zahlenbeispiel zur Veranschaulichung, keine Daten der Arbeit.';

  // --- Rechnen ----------------------------------------------------------------------------------
  function zufall(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function normal(r) { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
  const mittel = a => a.reduce((s, v) => s + v, 0) / a.length;
  function pearson(x, y) {
    const mx = mittel(x), my = mittel(y); let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < x.length; i++) { const dx = x[i] - mx, dy = y[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
    return { r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0, b: sxx ? sxy / sxx : 0, a: my - (sxx ? sxy / sxx : 0) * mx };
  }
  function raenge(a) {
    const idx = a.map((_, i) => i).sort((i, j) => a[i] - a[j]), r = new Array(a.length);
    for (let i = 0; i < a.length;) { let j = i; while (j + 1 < a.length && a[idx[j + 1]] === a[idx[i]]) j++; for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2 + 1; i = j + 1; }
    return r;
  }
  const spearman = (x, y) => pearson(raenge(x), raenge(y)).r;
  function quantil(s, p) { const pos = (s.length - 1) * p, i = Math.floor(pos), f = pos - i; return i + 1 < s.length ? s[i] * (1 - f) + s[i + 1] * f : s[i]; }
  function schiefe(a) { const m = mittel(a); let m2 = 0, m3 = 0; for (const v of a) { const d = v - m; m2 += d * d; m3 += d * d * d; } m2 /= a.length; m3 /= a.length; return m2 ? m3 / Math.pow(m2, 1.5) : 0; }
  function ziehen(r, n, k) { const p = Array.from({ length: n }, (_, i) => i); for (let i = 0; i < k; i++) { const j = i + Math.floor(r() * (n - i)); [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, k); }

  // --- Zeichnen ---------------------------------------------------------------------------------
  function farben() {
    const F = X.farben();
    return { hv: F.hervorhebung || '#d95f02', gr: F.fest || '#1b9e77', vi: F.umweg || '#7570b3', neutral: F.bewertung_neutral || '#9aa3ad',
      heat: t => WK.stil.rampe('heat').farbe(t) };
  }
  function flaeche(R, h) {
    const svg = X.s('svg', { viewBox: `0 0 ${W} ${h}`, class: 'sb-svg sbx-svg erk-svg', role: 'img' });
    R.buehne.appendChild(svg);
    return svg;
  }
  function e(svg, tag, a, t) { const n = X.s(tag, a, t); svg.appendChild(n); return n; }
  function text(svg, x, y, t, a) { return e(svg, 'text', Object.assign({ x, y, class: 'sbx-achse' }, a || {}), t); }
  // Achsenkreuz in einem Kasten b = { x0, y0, x1, y1 }
  function achsen(svg, b, xr, yr, xt, yt, ticks) {
    const sx = v => b.x0 + (v - xr[0]) / (xr[1] - xr[0]) * (b.x1 - b.x0);
    const sy = v => b.y1 - (v - yr[0]) / (yr[1] - yr[0]) * (b.y1 - b.y0);
    e(svg, 'line', { x1: b.x0, x2: b.x1, y1: b.y1, y2: b.y1, class: 'sbx-linie' });
    e(svg, 'line', { x1: b.x0, x2: b.x0, y1: b.y0, y2: b.y1, class: 'sbx-linie' });
    if (ticks !== false) {
      for (const t of U.ticks(xr[0], xr[1], 5)) { if (t < xr[0] || t > xr[1]) continue; e(svg, 'line', { x1: sx(t), x2: sx(t), y1: b.y1, y2: b.y1 + 4, class: 'sbx-linie' }); text(svg, sx(t), b.y1 + 15, z(t, Math.abs(xr[1] - xr[0]) < 3 ? 1 : 0), { 'text-anchor': 'middle' }); }
      for (const t of U.ticks(yr[0], yr[1], 4)) { if (t < yr[0] || t > yr[1]) continue; e(svg, 'line', { x1: b.x0 - 4, x2: b.x0, y1: sy(t), y2: sy(t), class: 'sbx-linie' }); text(svg, b.x0 - 7, sy(t) + 4, z(t, Math.abs(yr[1] - yr[0]) < 3 ? 1 : 0), { 'text-anchor': 'end' }); }
    }
    if (xt) text(svg, (b.x0 + b.x1) / 2, b.y1 + 31, xt, { 'text-anchor': 'middle' });
    if (yt) { const cx = b.x0 - 36, cy = (b.y0 + b.y1) / 2; text(svg, cx, cy, yt, { 'text-anchor': 'middle', transform: `rotate(-90 ${cx} ${cy})` }); }
    return { sx, sy };
  }
  function info(R, haupt, erkl) {
    R.info.innerHTML = '';
    if (haupt) R.info.appendChild(U.el('p', { html: haupt }));
    if (erkl) R.info.appendChild(U.el('p', { class: 'klein', html: erkl }));
    R.info.appendChild(U.el('p', { class: 'erk-fuss' }, FUSS));
  }
  const pWert = p => (p < 0.0001 ? 'kleiner als 0,0001' : z(p, p < 0.01 ? 4 : 3));

  // --- Modi -------------------------------------------------------------------------------------
  const MODI = {
    verteilungsmasse(R) {
      const C = farben(), basis = [118, 121, 123, 125, 126, 128, 130, 131];
      const reg = X.regler('Das größte Kind wächst auf', { min: 134, max: 250, step: 2, wert: 134, format: v => v + ' cm' }, zeichnen);
      R.leiste.appendChild(reg.el);
      const svg = flaeche(R, 245);
      function zeichnen(gross) {
        const w = basis.concat([gross]), med = w[4], q1 = w[2], q3 = w[6], m = mittel(w), sch = schiefe(w);
        svg.innerHTML = '';
        const bw = (W - 80) / 9, yb = 128;
        text(svg, 40, 16, 'Neun Kinder, der Größe nach aufgestellt', { class: 'sbx-label' });
        w.forEach((h, i) => {
          const x = 40 + i * bw + bw * 0.2, hh = h / 250 * 100, farbe = i === 4 ? C.hv : (i >= 2 && i <= 6 ? C.heat(0.45) : C.neutral);
          e(svg, 'rect', { x, y: yb - hh, width: bw * 0.6, height: hh, rx: 4, fill: farbe, 'fill-opacity': 0.85 });
          e(svg, 'circle', { cx: x + bw * 0.3, cy: yb - hh - 7, r: 6, fill: farbe });
          text(svg, x + bw * 0.3, yb + 14, String(h), { 'text-anchor': 'middle' });
        });
        const a = 110, b = 255, sx = v => 40 + (v - a) / (b - a) * (W - 80), y = 192;
        e(svg, 'rect', { x: sx(q1), y: y - 11, width: Math.max(2, sx(q3) - sx(q1)), height: 22, fill: C.heat(0.45), 'fill-opacity': 0.35, stroke: C.heat(0.6) });
        e(svg, 'line', { x1: sx(a), x2: sx(b), y1: y, y2: y, class: 'sbx-linie' });
        for (let t = 120; t <= 250; t += 20) { e(svg, 'line', { x1: sx(t), x2: sx(t), y1: y + 11, y2: y + 15, class: 'sbx-linie' }); text(svg, sx(t), y + 27, String(t), { 'text-anchor': 'middle' }); }
        for (const v of w) e(svg, 'circle', { cx: sx(v), cy: y, r: 4, fill: C.neutral });
        e(svg, 'line', { x1: sx(med), x2: sx(med), y1: y - 16, y2: y + 11, stroke: C.hv, 'stroke-width': 3 });
        text(svg, sx(med), y - 20, 'Median', { 'text-anchor': 'middle', fill: C.hv });
        e(svg, 'path', { d: `M ${sx(m)} ${y + 31} l -6 10 l 12 0 z`, fill: C.vi });
        text(svg, sx(m) + 9, y + 41, 'Mittelwert', { fill: C.vi });
        info(R, `Median <strong>${med} cm</strong>, Mittelwert <strong>${z(m, 1)} cm</strong>, Interquartilsabstand ${q3 - q1} cm, Schiefe <strong>${z(sch, 2)}</strong>.`,
          'Der Median ist das Kind in der Mitte der Reihe. Die farbige Fläche reicht vom dritten bis zum siebten Kind, das ist die mittlere Hälfte, ihre Breite heißt Interquartilsabstand. Wächst das größte Kind, wandert der Mittelwert nach rechts, der Median bleibt stehen. Die Schiefe steigt, weil ein langer Ausläufer nach rechts entsteht. Genau so ist die Verbindungsbedeutung verteilt, wenige Hauptachsen ragen weit heraus.');
      }
      zeichnen(134);
    },

    korrelation(R) {
      const C = farben(), r = zufall(7), e1 = [], e2 = [];
      for (let i = 0; i < 20; i++) { e1.push(normal(r)); e2.push(normal(r)); }
      const S = { rho: 0.7, aus: 'ohne' };
      const reg = X.regler('Zusammenhang', { min: -1, max: 1, step: 0.1, wert: 0.7, format: v => z(v, 1) }, v => { S.rho = v; zeichnen(); });
      const aus = X.gruppe([['ohne', 'ohne Ausreißer'], ['mit', 'mit einem Ausreißer']], k => { S.aus = k; zeichnen(); });
      aus.setzen(S.aus); R.leiste.appendChild(reg.el); R.zweite.appendChild(aus.el);
      const svg = flaeche(R, 250);
      function zeichnen() {
        const q = Math.sqrt(Math.max(0, 1 - S.rho * S.rho)), p = e1.map((v, i) => ({ x: v, y: S.rho * v + q * e2[i] }));
        if (S.aus === 'mit') p.push({ x: 3.4, y: S.rho >= 0 ? -3.4 : 3.4, aus: true });
        const x = p.map(v => v.x), y = p.map(v => v.y), rp = pearson(x, y).r, rs = spearman(x, y);
        svg.innerHTML = '';
        const { sx, sy } = achsen(svg, { x0: 60, y0: 12, x1: W - 20, y1: 205 }, [-4, 4], [-4, 4], 'Größe A', 'Größe B');
        for (const v of p) e(svg, 'circle', { cx: sx(v.x), cy: sy(v.y), r: v.aus ? 7 : 5, fill: v.aus ? C.hv : C.heat(0.7), 'fill-opacity': 0.85, stroke: v.aus ? 'var(--fg)' : 'none' });
        text(svg, 70, 30, `Pearson r = ${z(rp, 2)}`, { class: 'sbx-label', fill: C.hv });
        text(svg, 70, 50, `Spearman ρ = ${z(rs, 2)}`, { class: 'sbx-label', fill: C.vi });
        info(R, `Pearson r = <strong>${z(rp, 2)}</strong>, Spearman ρ = <strong>${z(rs, 2)}</strong>.`,
          'Wachsen zwei Größen gemeinsam, liegen die Punkte auf einem schmalen Band. Eins heißt: alle Punkte auf einer steigenden Geraden. Minus eins heißt: auf einer fallenden. Null heißt: kein Muster. Pearson misst, wie gerade das Band ist. Spearman schaut nur auf die Reihenfolge der Punkte, deshalb verschiebt ein einzelner Ausreißer ihn weniger.');
      }
      zeichnen();
    },

    ausgleichsgerade(R, spec) {
      const C = farben(), xs = [1, 2, 3, 4, 5, 6, 7, 8], ys = [2.1, 2.9, 3.2, 4.6, 4.4, 5.9, 6.1, 7.4];
      const mx = mittel(xs), my = mittel(ys), best = pearson(xs, ys);
      const S = { b: 0.2, ansicht: spec.ansicht === 'r2' ? 'r2' : 'gerade' };
      const ansicht = X.gruppe([['gerade', 'Kleinste Quadrate'], ['r2', 'Bestimmtheitsmaß']], k => { S.ansicht = k; zeichnen(); });
      const reg = X.regler('Steigung', { min: 0, max: 1.5, step: 0.05, wert: S.b, format: v => z(v, 2) }, v => { S.b = v; zeichnen(); });
      const knopf = X.knopf('Beste Gerade', 'Steigung mit der kleinsten Fläche aller Quadrate', () => { S.b = best.b; reg.setzen(Math.round(best.b * 100) / 100); zeichnen(); });
      ansicht.setzen(S.ansicht); R.leiste.appendChild(ansicht.el); R.zweite.append(reg.el, knopf);
      const svg = flaeche(R, 255);
      function zeichnen() {
        reg.el.style.display = knopf.style.display = S.ansicht === 'r2' ? 'none' : '';
        const b = S.ansicht === 'r2' ? best.b : S.b, f = x => my + b * (x - mx);
        svg.innerHTML = '';
        const { sx, sy } = achsen(svg, { x0: 60, y0: 10, x1: W - 20, y1: 210 }, [0, 9], [0, 9], 'Größe A', 'Größe B');
        const pxY = sy(0) - sy(1);
        let sq = 0, sqMittel = 0;
        if (S.ansicht === 'r2') e(svg, 'line', { x1: sx(0), x2: sx(9), y1: sy(my), y2: sy(my), class: 'sbx-linie', 'stroke-dasharray': '5 4' });
        xs.forEach((x, i) => {
          const res = ys[i] - f(x), s = Math.abs(res) * pxY; sq += res * res;
          if (S.ansicht === 'r2') {
            const rm = ys[i] - my, sm = Math.abs(rm) * pxY; sqMittel += rm * rm;
            e(svg, 'rect', { x: sx(x) - sm, y: Math.min(sy(ys[i]), sy(my)), width: sm, height: sm, fill: C.neutral, 'fill-opacity': 0.25, stroke: C.neutral });
          }
          e(svg, 'rect', { x: sx(x), y: Math.min(sy(ys[i]), sy(f(x))), width: s, height: s, fill: C.hv, 'fill-opacity': 0.18, stroke: C.hv });
          e(svg, 'line', { x1: sx(x), x2: sx(x), y1: sy(ys[i]), y2: sy(f(x)), stroke: C.hv, 'stroke-width': 1.5 });
        });
        e(svg, 'line', { x1: sx(0), x2: sx(9), y1: sy(f(0)), y2: sy(f(9)), stroke: 'var(--fg)', 'stroke-width': 2.5 });
        for (let i = 0; i < xs.length; i++) e(svg, 'circle', { cx: sx(xs[i]), cy: sy(ys[i]), r: 5, fill: 'var(--fg)' });
        if (S.ansicht === 'r2') {
          const r2 = 1 - sq / sqMittel;
          text(svg, 70, 26, `R² = ${z(r2, 2)}`, { class: 'sbx-label', fill: C.hv });
          info(R, `Graue Fläche ${z(sqMittel, 1)}, farbige Fläche ${z(sq, 1)}. Das Bestimmtheitsmaß ist R² = <strong>${z(r2, 2)}</strong>, die Gerade erklärt also ${z(r2 * 100, 0)} Prozent der Unterschiede.`,
            'Die grauen Quadrate messen die Abstände zur gestrichelten Linie des Mittelwerts. So weit streuen die Werte, wenn man nichts erklärt. Die farbigen Quadrate messen die Abstände zur Geraden, das bleibt übrig. R² ist der Teil der grauen Fläche, den die Gerade wegräumt.');
        } else {
          const istBest = Math.abs(b - best.b) < 0.026;
          text(svg, 70, 26, `Fläche aller Quadrate ${z(sq, 1)}`, { class: 'sbx-label', fill: C.hv });
          info(R, `Steigung ${z(b, 2)}, Fläche aller Quadrate <strong>${z(sq, 1)}</strong>.${istBest ? ' Das ist die kleinste mögliche Fläche.' : ''}`,
            'Die Gerade soll möglichst nah an allen Punkten liegen. Jeder senkrechte Abstand zwischen Punkt und Gerade wird zu einem Quadrat. Die Methode der kleinsten Quadrate dreht die Gerade so lange, bis die Fläche aller Quadrate am kleinsten ist. Große Abstände zählen dabei besonders, ein doppelt so großer Abstand gibt ein viermal so großes Quadrat.');
        }
      }
      zeichnen();
    },

    partielle_korrelation(R) {
      const C = farben(), r = zufall(11), p = [];
      const GR = [['viel Beton', C.hv, 10], ['mittel viel Beton', C.vi, 30], ['wenig Beton', C.gr, 50]];
      GR.forEach(([, , x0], g) => { for (let i = 0; i < 8; i++) { const x = x0 + 20 * r(); p.push({ g, x, y: 36 + (2 - g) * 2 - 0.04 * x + 0.6 * normal(r) }); } });
      const S = { ansicht: 'alle' };
      const wahl = X.gruppe([['alle', 'alle Orte zusammen'], ['gruppen', 'nur gleich viel Beton vergleichen']], k => { S.ansicht = k; zeichnen(); });
      wahl.setzen(S.ansicht); R.leiste.appendChild(wahl.el);
      const svg = flaeche(R, 250);
      function zeichnen() {
        svg.innerHTML = '';
        const { sx, sy } = achsen(svg, { x0: 60, y0: 12, x1: W - 20, y1: 205 }, [0, 80], [32, 42], 'Baumbedeckung in Prozent', 'Temperatur in °C');
        const ges = pearson(p.map(v => v.x), p.map(v => v.y)), je = GR.map((_, g) => { const q = p.filter(v => v.g === g); return pearson(q.map(v => v.x), q.map(v => v.y)); });
        for (const v of p) e(svg, 'circle', { cx: sx(v.x), cy: sy(v.y), r: 5, fill: S.ansicht === 'alle' ? C.heat(0.7) : GR[v.g][1], 'fill-opacity': 0.85 });
        if (S.ansicht === 'alle') {
          e(svg, 'line', { x1: sx(5), x2: sx(75), y1: sy(ges.a + ges.b * 5), y2: sy(ges.a + ges.b * 75), stroke: 'var(--fg)', 'stroke-width': 2.5 });
          text(svg, W - 30, 28, `alle zusammen r = ${z(ges.r, 2)}`, { class: 'sbx-label', 'text-anchor': 'end' });
        } else {
          GR.forEach(([name, farbe, x0], g) => {
            const l = je[g]; e(svg, 'line', { x1: sx(x0 - 2), x2: sx(x0 + 22), y1: sy(l.a + l.b * (x0 - 2)), y2: sy(l.a + l.b * (x0 + 22)), stroke: farbe, 'stroke-width': 2.5 });
            text(svg, W - 30, 24 + g * 17, `${name}: r = ${z(l.r, 2)}`, { 'text-anchor': 'end', fill: farbe });
          });
        }
        info(R, S.ansicht === 'alle'
          ? `Über alle Orte hängt die Temperatur mit r = <strong>${z(ges.r, 2)}</strong> an der Baumbedeckung. Doch wo viele Bäume stehen, gibt es auch wenig Beton.`
          : `Innerhalb jeder Gruppe bleibt ein Zusammenhang von r = ${je.map(l => z(l.r, 2)).join(', ')}. Er ist schwächer als über alle Orte, aber er ist noch da.`,
        'Unter Bäumen ist es kühler. Dort gibt es aber oft auch weniger Beton. Ist es also wegen der Bäume kühler oder wegen des fehlenden Betons? Wer nur Orte mit gleich viel Beton vergleicht, sieht, was die Bäume allein bewirken. Die partielle Korrelation tut dasselbe rechnerisch, sie zieht den Anteil der Versiegelung vorher ab.');
      }
      zeichnen();
    },

    konfidenzintervall(R) {
      const C = farben(), r = zufall(5), pool = Array.from({ length: 160 }, () => 35 + 3 * normal(r));
      const S = { n: 40, mittel: [] };
      const nWahl = X.gruppe([['10', '10 Messungen'], ['40', '40'], ['160', '160']], k => { S.n = +k; boot(); });
      const knopf = X.knopf('1.000 Mal neu ziehen', 'Bootstrap noch einmal laufen lassen', () => boot());
      nWahl.setzen(String(S.n)); R.leiste.append(nWahl.el, knopf);
      const svg = flaeche(R, 250), rz = zufall(99);
      function boot() {
        const st = pool.slice(0, S.n), m = [];
        for (let b = 0; b < 1000; b++) { let s = 0; for (let i = 0; i < S.n; i++) s += st[Math.floor(rz() * S.n)]; m.push(s / S.n); }
        S.mittel = m.sort((a, b) => a - b); zeichnen();
      }
      function zeichnen() {
        const st = pool.slice(0, S.n), m0 = mittel(st), lo = quantil(S.mittel, 0.025), hi = quantil(S.mittel, 0.975);
        svg.innerHTML = '';
        const sx = v => 40 + (v - 26) / 18 * (W - 60);
        text(svg, 40, 16, `Die Stichprobe: ${S.n} gemessene Straßen`, { class: 'sbx-label' });
        st.forEach((v, i) => e(svg, 'circle', { cx: sx(v), cy: 36 + (i % 5) * 5, r: 3, fill: C.heat(0.7), 'fill-opacity': 0.7 }));
        e(svg, 'line', { x1: sx(m0), x2: sx(m0), y1: 26, y2: 66, stroke: 'var(--fg)', 'stroke-width': 2 });
        const nb = 60, zaehl = new Array(nb).fill(0), a = 31, b = 39;
        for (const v of S.mittel) { const i = Math.floor((v - a) / (b - a) * nb); if (i >= 0 && i < nb) zaehl[i]++; }
        const mx = Math.max(...zaehl), y1 = 205, y0 = 95, bx = v => 40 + (v - a) / (b - a) * (W - 60);
        text(svg, 40, 88, 'Mittelwerte aus 1.000 neu gezogenen Stichproben', { class: 'sbx-label' });
        e(svg, 'rect', { x: bx(lo), y: y0, width: bx(hi) - bx(lo), height: y1 - y0, fill: C.hv, 'fill-opacity': 0.12 });
        zaehl.forEach((c, i) => { if (!c) return; const h = c / mx * (y1 - y0 - 10); e(svg, 'rect', { x: 40 + i * (W - 60) / nb + 0.5, y: y1 - h, width: (W - 60) / nb - 1, height: h, fill: C.hv, 'fill-opacity': 0.75 }); });
        e(svg, 'line', { x1: 40, x2: W - 20, y1: y1, y2: y1, class: 'sbx-linie' });
        for (let t = 31; t <= 39; t++) text(svg, bx(t), y1 + 15, String(t), { 'text-anchor': 'middle' });
        text(svg, (40 + W - 20) / 2, y1 + 31, 'Mittelwert in °C', { 'text-anchor': 'middle' });
        info(R, `Mittelwert der ${S.n} Messungen <strong>${z(m0, 1)} °C</strong>. 95 Prozent der neu gezogenen Mittelwerte liegen zwischen <strong>${z(lo, 1)}</strong> und <strong>${z(hi, 1)} °C</strong>, das ist das Intervall.`,
          'Gemessen ist nur eine Stichprobe. Der Bootstrap tut so, als wäre sie die ganze Welt. Er zieht tausendmal ebenso viele Murmeln aus dem Glas, legt jede sofort zurück und rechnet jedes Mal den Mittelwert neu. Die mittleren 95 Prozent dieser Mittelwerte bilden das Konfidenzintervall. Mit mehr Messungen wird es schmaler.');
      }
      boot();
    },

    standardabweichung(R) {
      const C = farben(), r = zufall(3), n = Array.from({ length: 60 }, () => normal(r));
      const reg = X.regler('Standardabweichung σ', { min: 0.5, max: 4, step: 0.25, wert: 2, format: v => z(v, 2) + ' K' }, zeichnen);
      R.leiste.appendChild(reg.el);
      const svg = flaeche(R, 240);
      function zeichnen(sig) {
        svg.innerHTML = '';
        const m = 35, sx = v => 30 + (v - 23) / 24 * (W - 50), y0 = 20, y1 = 160, dichte = v => Math.exp(-0.5 * ((v - m) / sig) ** 2), sy = d => y1 - d * (y1 - y0);
        const flaecheZw = (a, b, farbe, op) => { let d = `M ${sx(a)} ${y1}`; for (let v = a; v <= b + 1e-9; v += (b - a) / 60) d += ` L ${sx(v)} ${sy(dichte(v))}`; d += ` L ${sx(b)} ${y1} Z`; e(svg, 'path', { d, fill: farbe, 'fill-opacity': op }); };
        flaecheZw(Math.max(23, m - 2 * sig), Math.min(47, m + 2 * sig), C.hv, 0.15);
        flaecheZw(Math.max(23, m - sig), Math.min(47, m + sig), C.hv, 0.3);
        let d = ''; for (let v = 23; v <= 47; v += 0.2) d += `${d ? ' L' : 'M'} ${sx(v)} ${sy(dichte(v))}`;
        e(svg, 'path', { d, fill: 'none', stroke: 'var(--fg)', 'stroke-width': 2 });
        e(svg, 'line', { x1: sx(23), x2: sx(47), y1, y2: y1, class: 'sbx-linie' });
        for (let t = 25; t <= 45; t += 5) text(svg, sx(t), y1 + 14, String(t), { 'text-anchor': 'middle' });
        if (sig <= 2.5) { text(svg, sx(m), sy(0.45), 'rund 68 Prozent', { 'text-anchor': 'middle', fill: 'var(--fg)' }); text(svg, sx(m + 1.5 * sig), sy(0.08), '95', { 'text-anchor': 'middle' }); }
        n.forEach((v, i) => e(svg, 'circle', { cx: sx(Math.max(23, Math.min(47, m + sig * v))), cy: 190 + (i % 6) * 6, r: 3, fill: C.heat(0.7), 'fill-opacity': 0.7 }));
        text(svg, 30, 230, 'Temperatur in °C, darunter 60 zufällig gezogene Werte', { class: 'sbx-achse' });
        info(R, `Mittelwert 35 °C, Standardabweichung <strong>${z(sig, 2)} K</strong>. Rund zwei Drittel der Werte liegen zwischen ${z(m - sig, 1)} und ${z(m + sig, 1)} °C.`,
          'Die Standardabweichung sagt, wie weit die Werte typischerweise vom Mittelwert entfernt liegen. Kleine Standardabweichung heißt: die Werte drängen sich eng um die Mitte. Große heißt: sie streuen weit. Bei einer Normalverteilung, der Glockenkurve, liegen rund 68 Prozent der Werte innerhalb einer Standardabweichung um den Mittelwert und rund 95 Prozent innerhalb von zwei.');
      }
      zeichnen(2);
    },

    signifikanz(R) {
      const C = farben(), lf = [0]; for (let i = 1; i <= 1000; i++) lf.push(lf[i - 1] + Math.log(i));
      const pmf = (n, k) => Math.exp(lf[n] - lf[k] - lf[n - k] - n * Math.LN2);
      const wahl = X.gruppe([['10', '10 Würfe'], ['100', '100 Würfe'], ['1000', '1.000 Würfe']], k => zeichnen(+k));
      wahl.setzen('10'); R.leiste.appendChild(wahl.el);
      const svg = flaeche(R, 235);
      function zeichnen(n) {
        svg.innerHTML = '';
        const kObs = Math.round(0.6 * n), werte = []; let p = 0, mx = 0;
        for (let k = 0; k <= n; k++) { const w = pmf(n, k); werte.push(w); if (k >= kObs) p += w; if (w > mx) mx = w; }
        const sx = v => 40 + v * (W - 60), y0 = 30, y1 = 180, bw = Math.max(1, (W - 60) / (n + 1) - (n <= 100 ? 1 : 0));
        text(svg, 40, 16, 'So oft kommt jeder Anteil Kopf bei einer fairen Münze vor', { class: 'sbx-label' });
        werte.forEach((w, k) => { const h = w / mx * (y1 - y0); if (h < 0.3) return; e(svg, 'rect', { x: sx(k / n) - bw / 2, y: y1 - h, width: bw, height: h, fill: k >= kObs ? C.hv : C.neutral, 'fill-opacity': 0.85 }); });
        e(svg, 'line', { x1: sx(0), x2: sx(1), y1, y2: y1, class: 'sbx-linie' });
        for (let t = 0; t <= 10; t += 2) text(svg, sx(t / 10), y1 + 15, z(t / 10, 1), { 'text-anchor': 'middle' });
        text(svg, (40 + W - 20) / 2, y1 + 31, 'Anteil Kopf', { 'text-anchor': 'middle' });
        e(svg, 'line', { x1: sx(0.6), x2: sx(0.6), y1: y0 - 6, y2: y1, stroke: C.hv, 'stroke-width': 2, 'stroke-dasharray': '4 3' });
        text(svg, sx(0.6) + 6, y0 + 4, `beobachtet: ${kObs} Mal Kopf`, { fill: C.hv });
        info(R, `In allen drei Fällen fällt die Münze zu 60 Prozent auf Kopf. Bei ${z(n, 0)} Würfen ist p = <strong>${pWert(p)}</strong>.`,
          'Ist die Münze gezinkt? Bei 10 Würfen kommt sechsmal Kopf auch mit einer fairen Münze oft vor, der p-Wert ist groß. Bei 1.000 Würfen ist 600 Mal Kopf mit einer fairen Münze fast unmöglich, der p-Wert ist winzig. Der Effekt ist jedes Mal gleich groß, nur der p-Wert schrumpft. Signifikanz sagt also, ob der Zufall als Erklärung reicht, nicht wie groß ein Effekt ist. Deshalb berichtet die Arbeit Effektstärken.');
      }
      zeichnen(10);
    },

    effektstaerke(R) {
      const C = farben(), A = [36.2, 36.8, 37.4, 37.9, 38.3, 38.8, 39.4, 40.1], B0 = [36.0, 36.5, 37.1, 37.6, 38.1, 38.7, 39.2, 39.9];
      const reg = X.regler('Gruppe B ist kühler um', { min: 0, max: 6, step: 0.25, wert: 2, format: v => z(v, 2) + ' K' }, zeichnen);
      R.leiste.appendChild(reg.el);
      const svg = flaeche(R, 225);
      function zeichnen(d) {
        svg.innerHTML = '';
        const B = B0.map(v => v - d), sx = v => 20 + (v - 29) / 12 * 240;
        text(svg, 20, 16, 'Zwei Gruppen von Straßen', { class: 'sbx-label' });
        [[A, 'A ohne Schatten', C.hv, 60], [B, 'B mit Schatten', C.gr, 120]].forEach(([g, name, farbe, y]) => {
          text(svg, 20, y - 14, name, { fill: farbe });
          e(svg, 'line', { x1: 20, x2: 260, y1: y, y2: y, class: 'sbx-linie' });
          for (const v of g) e(svg, 'circle', { cx: sx(v), cy: y, r: 5, fill: farbe, 'fill-opacity': 0.8 });
        });
        for (let t = 30; t <= 40; t += 2) text(svg, sx(t), 150, String(t), { 'text-anchor': 'middle' });
        text(svg, 140, 166, 'Temperatur in °C', { 'text-anchor': 'middle' });
        let gt = 0, lt = 0; const z0 = 300, zs = 20;
        text(svg, z0, 16, '64 Duelle, A gegen B', { class: 'sbx-label' });
        A.forEach((a, i) => B.forEach((b, j) => {
          const f = a > b ? C.hv : a < b ? C.gr : C.neutral; if (a > b) gt++; else if (a < b) lt++;
          e(svg, 'rect', { x: z0 + j * zs, y: 26 + i * zs, width: zs - 2, height: zs - 2, rx: 3, fill: f, 'fill-opacity': 0.8 });
        }));
        const dl = (gt - lt) / 64;
        info(R, `In <strong>${gt}</strong> von 64 Duellen ist die Straße aus A wärmer, in ${lt} die aus B. Cliff’s δ = (${gt} − ${lt}) / 64 = <strong>${z(dl, 2)}</strong>.`,
          'Jede Straße aus Gruppe A tritt gegen jede aus Gruppe B an, die wärmere gewinnt das Duell. Cliff’s δ zählt die Siege von A, zieht die Siege von B ab und teilt durch alle Duelle. Eins heißt: A gewinnt jedes Duell, null heißt: beide gleich oft. Anders als der p-Wert hängt das Maß nicht davon ab, wie viele Straßen gemessen wurden, sondern nur davon, wie deutlich sich die Gruppen trennen.');
      }
      zeichnen(2);
    },

    morans_i(R) {
      const C = farben(), N = 8, rz = zufall(21);
      const MUSTER = {
        klumpen: (i, j) => ((j < 4) !== ((i * 8 + j) % 11 === 0) ? 1 : 0),
        zufall: () => (rz() < 0.5 ? 1 : 0),
        schach: (i, j) => (i + j) % 2,
      };
      let gitter = [];
      const setze = k => { gitter = []; for (let i = 0; i < N; i++) { gitter.push([]); for (let j = 0; j < N; j++) gitter[i].push(MUSTER[k](i, j)); } zeichnen(); };
      const wahl = X.gruppe([['klumpen', 'geklumpt'], ['zufall', 'zufällig'], ['schach', 'Schachbrett']], setze);
      wahl.setzen('klumpen'); R.leiste.appendChild(wahl.el);
      R.zweite.appendChild(U.el('span', { class: 'klein' }, 'Ein Feld anklicken wechselt seine Farbe.'));
      const svg = flaeche(R, 225);
      function moran() {
        const w = gitter.flat(), m = mittel(w); let num = 0, den = 0, sw = 0;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
          const a = gitter[i][j] - m; den += a * a;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; num += a * (gitter[ii][jj] - m); sw++; }
        }
        return den ? (w.length / sw) * num / den : 0;
      }
      function zeichnen() {
        svg.innerHTML = '';
        const z0 = 20, zs = 24;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
          const c = e(svg, 'rect', { x: z0 + j * zs, y: 14 + i * zs, width: zs - 2, height: zs - 2, rx: 3, fill: gitter[i][j] ? C.hv : C.gr, 'fill-opacity': 0.85, class: 'erk-zelle' });
          c.addEventListener('click', () => { gitter[i][j] = 1 - gitter[i][j]; zeichnen(); });
        }
        const I = moran(), x0 = 250, x1 = W - 20, sx = v => x0 + (v + 1) / 2 * (x1 - x0), y = 120;
        text(svg, x0, 50, `Moran’s I = ${z(I, 2)}`, { class: 'sbx-label', fill: 'var(--fg)' });
        e(svg, 'line', { x1: x0, x2: x1, y1: y, y2: y, class: 'sbx-linie', 'stroke-width': 2 });
        [[-1, 'Gegensätze'], [0, 'Zufall'], [1, 'Klumpen']].forEach(([v, t]) => { e(svg, 'line', { x1: sx(v), x2: sx(v), y1: y - 5, y2: y + 5, class: 'sbx-linie' }); text(svg, sx(v), y + 20, `${z(v, 0)} ${t}`, { 'text-anchor': v < 0 ? 'start' : v > 0 ? 'end' : 'middle' }); });
        e(svg, 'path', { d: `M ${sx(I)} ${y - 4} l -7 -12 l 14 0 z`, fill: C.hv });
        info(R, `Moran’s I = <strong>${z(I, 2)}</strong>.`,
          'Jedes Feld wird mit seinen vier direkten Nachbarn verglichen. Ähneln sich Nachbarn, wird Moran’s I positiv, bis eins bei reinen Klumpen. Bei einem bunten Zufallsmuster liegt es nahe null. Beim Schachbrett ist jeder Nachbar das Gegenteil, dann wird es negativ. Ein hoher Wert bedeutet auch: Zwei Nachbarn erzählen fast dasselbe, sie sind zusammen kaum mehr wert als einer. Deshalb zählen die Pixel des Temperaturrasters statistisch weniger, als es ihre Zahl vermuten lässt.');
      }
      setze('klumpen');
    },

    raeumliche_regression(R) {
      const C = farben(), r = zufall(31), p = [];
      for (let i = 0; i < 40; i++) { const pos = i / 39, t = 80 * r(); p.push({ pos, x: t, y: 38 - (0.5 + 2.5 * pos) * t / 20 + 0.5 * normal(r) }); }
      const ges = pearson(p.map(v => v.x), p.map(v => v.y));
      const reg = X.regler('Ort', { min: 0, max: 1, step: 0.05, wert: 0.2, format: v => (v < 0.34 ? 'im Westen' : v < 0.67 ? 'in der Mitte' : 'im Osten') }, zeichnen);
      R.leiste.appendChild(reg.el);
      const svg = flaeche(R, 265);
      function zeichnen(ort) {
        svg.innerHTML = '';
        const nah = p.map((v, i) => [Math.abs(v.pos - ort), i]).sort((a, b) => a[0] - b[0]).slice(0, 12).map(v => v[1]), drin = new Set(nah);
        const lok = pearson(nah.map(i => p[i].x), nah.map(i => p[i].y)), lx = v => 60 + v * (W - 80);
        text(svg, 60, 17, 'Die 40 Orte von West nach Ost', { class: 'sbx-label' });
        e(svg, 'line', { x1: lx(0), x2: lx(1), y1: 32, y2: 32, class: 'sbx-linie' });
        p.forEach((v, i) => e(svg, 'circle', { cx: lx(v.pos), cy: 32, r: drin.has(i) ? 5 : 3, fill: drin.has(i) ? C.hv : C.neutral }));
        const { sx, sy } = achsen(svg, { x0: 60, y0: 52, x1: W - 20, y1: 222 }, [0, 80], [26, 40], 'Baumbedeckung in Prozent', 'Temperatur in °C');
        p.forEach((v, i) => e(svg, 'circle', { cx: sx(v.x), cy: sy(v.y), r: drin.has(i) ? 5 : 3.5, fill: drin.has(i) ? C.hv : C.neutral, 'fill-opacity': drin.has(i) ? 0.9 : 0.5 }));
        e(svg, 'line', { x1: sx(0), x2: sx(80), y1: sy(ges.a), y2: sy(ges.a + ges.b * 80), stroke: 'var(--fg2)', 'stroke-width': 2, 'stroke-dasharray': '6 4' });
        e(svg, 'line', { x1: sx(0), x2: sx(80), y1: sy(lok.a), y2: sy(lok.a + lok.b * 80), stroke: C.hv, 'stroke-width': 2.5 });
        info(R, `Hier ${reg.el.querySelector('.sbx-wert').textContent} kühlen zehn Prozentpunkte mehr Bäume um <strong>${z(-lok.b * 10, 1)} K</strong>. Die gestrichelte Linie für alle Orte zusammen sagt ${z(-ges.b * 10, 1)} K.`,
          'Eine gewöhnliche Regression rechnet eine einzige Regel für das ganze Gebiet. Die geographisch gewichtete Regression rechnet für jeden Ort eine eigene, nur mit seinen Nachbarn. Den Regler verschieben zeigt, wie sich die Regel von Ort zu Ort ändert. In der echten Rechnung zählen nähere Nachbarn mehr als fernere, hier zählen die zwölf nächsten gleich.');
      }
      zeichnen(0.2);
    },

    permutationstest(R) {
      const C = farben(), SP = 10, ZE = 6, alle = Array.from({ length: SP * ZE }, (_, i) => i), aktiv = alle.filter(i => i % SP < 5);
      const echt = [aktiv.slice(0, 6), aktiv.slice(0, 6), aktiv.slice(3, 9)], FARBE = [C.hv, C.vi, C.gr];
      const S = { raum: 'aktiv', sim: [], zeige: echt }, rz = zufall(41);
      const zaehle = v => { const c = new Map(); for (const g of v) for (const k of g) c.set(k, (c.get(k) || 0) + 1); let n = 0; for (const x of c.values()) if (x >= 2) n++; return n; };
      const beob = zaehle(echt);
      const mischen = () => { const raum = S.raum === 'aktiv' ? aktiv : alle; return [0, 1, 2].map(() => ziehen(rz, raum.length, 6).map(i => raum[i])); };
      const raum = X.gruppe([['aktiv', 'nur Kisten, die Aufkleber tragen können'], ['alle', 'über alle 60 Kisten']], k => { S.raum = k; S.sim = []; S.zeige = echt; laufen(1000); });
      const einmal = X.knopf('1 Mal mischen', 'Eine Zufallsverteilung zeigen', () => { const v = mischen(); S.sim.push(zaehle(v)); S.zeige = v; zeichnen(); });
      const tausend = X.knopf('+ 1.000 Mal', 'Tausend weitere Zufallsverteilungen zählen', () => laufen(1000));
      const zurueck = X.knopf('echte Verteilung', 'Die beobachtete Verteilung der Aufkleber zeigen', () => { S.zeige = echt; zeichnen(); });
      raum.setzen(S.raum); R.leiste.appendChild(raum.el); R.zweite.append(einmal, tausend, zurueck);
      const svg = flaeche(R, 215);
      function laufen(n) { for (let i = 0; i < n; i++) S.sim.push(zaehle(mischen())); zeichnen(); }
      function zeichnen() {
        svg.innerHTML = '';
        const zs = 22, x0 = 10, y0 = 30, aktivSet = new Set(aktiv), belegt = new Map();
        S.zeige.forEach((g, f) => g.forEach(k => { if (!belegt.has(k)) belegt.set(k, []); belegt.get(k).push(f); }));
        text(svg, x0, 16, S.zeige === echt ? 'Die echte Verteilung' : 'Eine Zufallsmischung', { class: 'sbx-label' });
        for (const k of alle) {
          const x = x0 + (k % SP) * zs, y = y0 + Math.floor(k / SP) * zs, f = belegt.get(k) || [];
          e(svg, 'rect', { x, y, width: zs - 2, height: zs - 2, rx: 3, fill: f.length >= 2 ? 'var(--bg3)' : 'none', stroke: 'var(--fg2)', 'stroke-opacity': aktivSet.has(k) ? 0.8 : 0.25, 'stroke-dasharray': aktivSet.has(k) ? null : '2 2' });
          f.forEach((ff, q) => e(svg, 'circle', { cx: x + 5 + q * 6, cy: y + 10, r: 3, fill: FARBE[ff] }));
        }
        text(svg, x0, y0 + ZE * zs + 14, 'Gestrichelt: Kisten, die');
        text(svg, x0, y0 + ZE * zs + 28, 'keinen Aufkleber tragen können');
        const zaehl = new Array(11).fill(0); for (const v of S.sim) zaehl[Math.min(10, v)]++;
        const mx = Math.max(1, ...zaehl), hx0 = 260, hx1 = W - 15, hy0 = 30, hy1 = 170, bw = (hx1 - hx0) / 11;
        text(svg, hx0, 16, `${z(S.sim.length, 0)} Zufallsmischungen`, { class: 'sbx-label' });
        zaehl.forEach((c, i) => { const h = c / mx * (hy1 - hy0); e(svg, 'rect', { x: hx0 + i * bw + 1, y: hy1 - h, width: bw - 2, height: h, fill: C.neutral, 'fill-opacity': 0.8 }); text(svg, hx0 + i * bw + bw / 2, hy1 + 14, String(i), { 'text-anchor': 'middle' }); });
        e(svg, 'line', { x1: hx0 + beob * bw + bw / 2, x2: hx0 + beob * bw + bw / 2, y1: hy0 - 4, y2: hy1, stroke: C.hv, 'stroke-width': 2.5 });
        text(svg, hx0 + beob * bw + bw / 2 - 4, hy0 + 8, `echt ${beob}`, { fill: C.hv, 'text-anchor': 'end' });
        text(svg, (hx0 + hx1) / 2, hy1 + 30, 'Kisten mit zwei oder drei Farben', { 'text-anchor': 'middle' });
        const m = mittel(S.sim), ge = S.sim.filter(v => v >= beob).length;
        info(R, `Im Zufall tragen im Mittel <strong>${z(m, 1)}</strong> Kisten zwei oder drei Farben, echt sind es <strong>${beob}</strong>, das ${z(beob / m, 1)}-Fache. ${ge} von ${z(S.sim.length, 0)} Mischungen erreichten den echten Wert, p = ${pWert((ge + 1) / (S.sim.length + 1))}.`,
          'Drei Farben Aufkleber, je sechs Stück. Liegen auffällig viele Farben in denselben Kisten? Der Permutationstest mischt die Aufkleber immer wieder zufällig neu und zählt jedes Mal. Kommt der echte Wert im Zufall fast nie vor, ist die Häufung kein Zufall. Wichtig ist, nur dort zu mischen, wo Aufkleber überhaupt landen können. Mischt man über alle Kisten, fällt die Zufallserwartung zu klein aus und die Häufung wirkt größer, als sie ist.');
      }
      laufen(1000);
    },

    kendalls_w(R) {
      const C = farben(), r = zufall(51), n = 6, m = 3, KU = ['A', 'B', 'C', 'D', 'E', 'F'];
      const rausch = Array.from({ length: m }, () => Array.from({ length: n }, () => normal(r)));
      const reg = X.regler('Uneinigkeit der Jury', { min: 0, max: 4, step: 0.1, wert: 1.4, format: v => z(v, 1) }, zeichnen);
      R.leiste.appendChild(reg.el);
      const svg = flaeche(R, 235);
      function zeichnen(u) {
        svg.innerHTML = '';
        const rang = rausch.map(no => raenge(no.map((v, i) => i + u * v)));
        const sum = KU.map((_, i) => rang.reduce((s, rj) => s + rj[i], 0)), ms = mittel(sum);
        const W_ = 12 * sum.reduce((s, v) => s + (v - ms) ** 2, 0) / (m * m * (n * n * n - n));
        const top = j => new Set(rang[j].map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).slice(0, 2).map(v => v[1]));
        const t1 = top(0), t2 = top(1), gem = [...t1].filter(i => t2.has(i)).length, jac = gem / (4 - gem);
        const x0 = 20, sp = [110, 175, 240], yb = 300;
        text(svg, x0, 18, 'Kuchen', { class: 'sbx-label' });
        sp.forEach((x, j) => text(svg, x, 18, `Jury ${j + 1}`, { class: 'sbx-label', 'text-anchor': 'middle' }));
        text(svg, yb, 18, 'Summe der Plätze', { class: 'sbx-label' });
        KU.forEach((k, i) => {
          const y = 42 + i * 30;
          text(svg, x0, y + 5, `Kuchen ${k}`, { fill: 'var(--fg)' });
          sp.forEach((x, j) => { const rg = rang[j][i]; e(svg, 'circle', { cx: x, cy: y, r: 11, fill: C.heat(0.95 - (rg - 1) / 6), 'fill-opacity': 0.85 }); text(svg, x, y + 4, z(rg, 0), { 'text-anchor': 'middle', fill: 'var(--fg)' }); });
          e(svg, 'rect', { x: yb, y: y - 8, width: sum[i] / 18 * (W - yb - 30), height: 16, rx: 3, fill: C.hv, 'fill-opacity': 0.7 });
          text(svg, yb + sum[i] / 18 * (W - yb - 30) + 5, y + 4, z(sum[i], 0));
        });
        info(R, `Kendall’s W = <strong>${z(W_, 2)}</strong>. Die besten zwei Kuchen von Jury 1 und Jury 2 stimmen in ${gem} von 2 überein, Jaccard-Index ${z(jac, 2)}.`,
          'Drei Jurymitglieder sortieren sechs Kuchen, Platz eins ist der beste. Sind sie sich einig, bekommt jeder Kuchen überall denselben Platz, die Summen der Plätze liegen weit auseinander und W ist eins. Sind sie sich uneinig, gleichen sich die Summen an und W sinkt Richtung null. Der Jaccard-Index schaut nur auf die Spitze, also wie viele der besten Kuchen zwei Mitglieder gemeinsam haben, geteilt durch alle, die bei einem der beiden vorne liegen. In der Arbeit sind die Jurymitglieder die Varianten des Index.');
      }
      zeichnen(1.4);
    },

    fehlermasse(R) {
      const C = farben(), r = zufall(61), T = [], N = [];
      for (let i = 0; i < 10; i++) { T.push(30 + 10 * r()); N.push(normal(r)); }
      const S = { v: 3, s: 0 };
      const regV = X.regler('Versatz', { min: -5, max: 5, step: 0.5, wert: 3, format: v => (v > 0 ? '+' : '') + z(v, 1) + ' K' }, v => { S.v = v; zeichnen(); });
      const regS = X.regler('Zufallsfehler', { min: 0, max: 3, step: 0.25, wert: 0, format: v => z(v, 2) + ' K' }, v => { S.s = v; zeichnen(); });
      R.leiste.appendChild(regV.el); R.zweite.appendChild(regS.el);
      const svg = flaeche(R, 255);
      function zeichnen() {
        const B = T.map((t, i) => t + S.v + S.s * N[i]), d = B.map((b, i) => b - T[i]);
        const bias = mittel(d), rmse = Math.sqrt(mittel(d.map(v => v * v))), mae = mittel(d.map(Math.abs)), rr = pearson(T, B).r;
        const mt = mittel(T), mb = mittel(B), vt = mittel(T.map(v => (v - mt) ** 2)), vb = mittel(B.map(v => (v - mb) ** 2)), cov = mittel(T.map((v, i) => (v - mt) * (B[i] - mb)));
        const ccc = 2 * cov / (vt + vb + (mt - mb) ** 2);
        svg.innerHTML = '';
        const { sx, sy } = achsen(svg, { x0: 60, y0: 12, x1: 300, y1: 210 }, [24, 48], [24, 48], 'Thermometer 1 in °C', 'Thermometer 2 in °C');
        e(svg, 'line', { x1: sx(24), x2: sx(48), y1: sy(24), y2: sy(48), class: 'sbx-linie', 'stroke-dasharray': '5 4' });
        text(svg, sx(45), sy(46.5), 'gleiche Werte', { 'text-anchor': 'end' });
        T.forEach((t, i) => e(svg, 'circle', { cx: sx(t), cy: sy(Math.max(24, Math.min(48, B[i]))), r: 5, fill: C.hv, 'fill-opacity': 0.85 }));
        [['Versatz', `${bias > 0 ? '+' : ''}${z(bias, 2)} K`], ['RMSE', `${z(rmse, 2)} K`], ['MAE', `${z(mae, 2)} K`], ['r', z(rr, 2)], ['Konkordanz', z(ccc, 2)]].forEach(([k, v], i) => {
          text(svg, 330, 40 + i * 26, k, { class: 'sbx-label' }); text(svg, W - 15, 40 + i * 26, v, { class: 'sbx-label', 'text-anchor': 'end', fill: 'var(--fg)' });
        });
        info(R, null, 'Zwei Thermometer messen an zehn Orten. Zeigt das zweite überall gleich viel mehr an, stimmt die Reihenfolge der Orte noch perfekt, r bleibt eins. Die Gradzahl stimmt aber nicht. Das zeigen der Versatz und der RMSE, und die Konkordanz nach Lin sinkt, weil die Punkte neben der Linie gleicher Werte liegen. Zufallsfehler machen dagegen auch r kleiner. Für eine Rangfolge zählt r, für absolute Temperaturen die Konkordanz.');
      }
      zeichnen();
    },

    monte_carlo(R) {
      const C = farben(), zeiten = [50.0, 50.3, 50.5, 50.8, 51.0, 51.2, 51.5, 51.9, 52.3, 52.8, 53.4, 54.0], n = zeiten.length, rz = zufall(71);
      const reg = X.regler('Ungenauigkeit der Stoppuhr σ', { min: 0, max: 2, step: 0.1, wert: 0.5, format: v => z(v, 1) + ' s' }, zeichnen);
      R.leiste.appendChild(reg.el);
      R.zweite.appendChild(U.el('span', { class: 'klein' }, 'Jede Stellung des Reglers misst das Rennen 500 Mal neu.'));
      const svg = flaeche(R, 255);
      function zeichnen(sig) {
        const vorne = new Array(n).fill(0); let ueber = 0;
        for (let l = 0; l < 500; l++) {
          const gem = zeiten.map((t, i) => [t + sig * normal(rz), i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(v => v[1]);
          for (const i of gem) vorne[i]++; ueber += gem.filter(i => i < 3).length / 3;
        }
        svg.innerHTML = '';
        const x0 = 150, x1 = W - 40;
        text(svg, 10, 16, 'So oft landet jeder Läufer gemessen unter den ersten drei', { class: 'sbx-label' });
        zeiten.forEach((t, i) => {
          const y = 30 + i * 18, w = vorne[i] / 500 * (x1 - x0);
          text(svg, 10, y + 11, `Läufer ${i + 1}, ${z(t, 1)} s`, { fill: i < 3 ? C.hv : 'var(--fg2)' });
          e(svg, 'rect', { x: x0, y, width: Math.max(0.5, w), height: 14, rx: 3, fill: i < 3 ? C.hv : C.neutral, 'fill-opacity': 0.8 });
          text(svg, x0 + w + 5, y + 11, z(vorne[i] / 5, 0) + ' %');
        });
        info(R, `Bei σ = ${z(sig, 1)} s bleiben im Mittel <strong>${z(ueber / 500 * 100, 0)} Prozent</strong> der wahren drei Schnellsten auch gemessen vorne.`,
          'Die Stoppuhr ist etwas ungenau. Die Monte-Carlo-Simulation misst das Rennen 500 Mal neu, jedes Mal mit einem anderen zufälligen Messfehler, und zählt, wer vorne landet. Liegen viele Läufer dicht beieinander, wechselt die Spitze schon bei kleinem Messfehler. Die schnellen bleiben trotzdem oben und die langsamen unten. So prüft die Arbeit, wie stabil die Top 50 bei unsicherer Temperatur bleiben.');
      }
      zeichnen(0.5);
    },

    modularitaet(R) {
      const C = farben(), NAME = ['A', 'B', 'C', 'D'], MITTE = [[110, 72], [370, 72], [110, 188], [370, 188]];
      // je Gemeinde fuenf Knoten im Fuenfeck, Ring und zwei Sehnen
      const kn = [];
      MITTE.forEach(([cx, cy], g) => { for (let i = 0; i < 5; i++) { const w = (-90 + 72 * i) * Math.PI / 180; kn.push({ g, x: cx + 32 * Math.cos(w), y: cy + 32 * Math.sin(w) }); } });
      const innen = [];
      for (let g = 0; g < 4; g++) { const o = g * 5; for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 2], [0, 3]]) innen.push({ a: o + a, b: o + b, zw: false }); }
      // Verbindungen zwischen den Gemeinden: jeweils die einander naechsten Knoten, die zweite Verbindung je Paar ueber die naechstbesten
      const naechste = (g, h) => [0, 1, 2, 3, 4].map(i => g * 5 + i).sort((i, j) => Math.hypot(kn[i].x - MITTE[h][0], kn[i].y - MITTE[h][1]) - Math.hypot(kn[j].x - MITTE[h][0], kn[j].y - MITTE[h][1]));
      const zwischen = [[0, 1, 0], [2, 3, 0], [0, 2, 0], [1, 3, 0], [0, 1, 1], [2, 3, 1], [0, 2, 1], [1, 3, 1]].map(([g, h, n]) => ({ a: naechste(g, h)[n], b: naechste(h, g)[n], zw: true }));
      const S = { k: 3, zu: new Set() };
      const reg = X.regler('Verbindungen zwischen den Gemeinden', { min: 3, max: 8, step: 1, wert: 3, format: v => String(v) }, v => { S.k = v; for (const id of [...S.zu]) if (id >= innen.length + v) S.zu.delete(id); zeichnen(); });
      R.leiste.appendChild(reg.el);
      R.zweite.append(U.el('span', { class: 'klein' }, 'Eine Straße anklicken sperrt sie.'), X.knopf('Sperrungen aufheben', 'Alle gesperrten Straßen wieder öffnen', () => { S.zu.clear(); zeichnen(); }));
      const svg = flaeche(R, 250);
      function zeichnen() {
        svg.innerHTML = '';
        const kanten = innen.concat(zwischen.slice(0, S.k)), offen = kanten.filter((_, i) => !S.zu.has(i));
        // Zusammenhang ohne die gesperrten Strassen
        const p = kn.map((_, i) => i), f = i => (p[i] === i ? i : (p[i] = f(p[i])));
        for (const k of offen) p[f(k.a)] = f(k.b);
        const ab = [1, 2, 3].filter(g => f(g * 5) !== f(0));
        MITTE.forEach(([cx, cy], g) => {
          const weg = ab.includes(g);
          e(svg, 'circle', { cx, cy, r: 48, fill: weg ? C.hv : C.neutral, 'fill-opacity': weg ? 0.14 : 0.08, stroke: weg ? C.hv : 'none', 'stroke-dasharray': '4 4' });
          text(svg, cx, g < 2 ? cy - 54 : cy + 62, `Gemeinde ${NAME[g]}${weg ? ', abgeschnitten' : ''}`, { 'text-anchor': 'middle', class: 'sbx-label', fill: weg ? C.hv : 'var(--fg2)' });
        });
        kanten.forEach((k, i) => {
          const a = kn[k.a], b = kn[k.b], zu = S.zu.has(i);
          e(svg, 'line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: zu ? C.hv : (k.zw ? C.vi : 'var(--fg2)'), 'stroke-width': k.zw ? 4 : 2.5, 'stroke-dasharray': zu ? '5 4' : null, 'stroke-opacity': zu ? 0.9 : 0.85 });
          const hit = e(svg, 'line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: 'transparent', 'stroke-width': 12, class: 'erk-zelle' });
          hit.addEventListener('click', () => { if (zu) S.zu.delete(i); else S.zu.add(i); zeichnen(); });
        });
        kn.forEach(n => e(svg, 'circle', { cx: n.x, cy: n.y, r: 5, fill: ab.includes(n.g) ? C.hv : 'var(--fg)', stroke: 'var(--bg)', 'stroke-width': 1.5 }));
        const nInnen = offen.filter(k => !k.zw).length, nZw = offen.filter(k => k.zw).length;
        const abText = ab.length ? `<strong>${ab.length > 1 ? 'Die Gemeinden ' + ab.map(g => NAME[g]).join(' und ') + ' sind' : 'Gemeinde ' + NAME[ab[0]] + ' ist'} von Gemeinde A abgeschnitten.</strong>` : 'Alle vier Gemeinden sind untereinander erreichbar.';
        info(R, `${offen.length} offene Straßen, davon ${nInnen} innerhalb der Gemeinden und ${nZw} zwischen ihnen, das sind ${z(nInnen / Math.max(1, offen.length) * 100, 0)} Prozent innen. ${abText}`,
          'Jede Gemeinde ist in sich dicht vernetzt, untereinander hängen die Gemeinden nur an wenigen Straßen. So ein Netz heißt modular. Innerhalb einer Gemeinde gibt es fast immer einen Umweg. Fällt dagegen eine der wenigen Verbindungen zwischen den Gemeinden aus, kann eine ganze Gemeinde abgeschnitten werden. Mit dem Regler kommen Verbindungen hinzu, das Netz wird weniger modular, und einzelne Sperrungen bleiben folgenlos. Im Landkreis Osnabrück bilden die Gemeinden solche lokal vernetzten Module.');
      }
      zeichnen();
    },
  };

  WK.schaubild.typ('erklaer', (spec) => {
    spec = spec || {};
    const R = X.rahmen('erklaer');
    R.buehne.innerHTML = '';
    const m = MODI[spec.modus];
    if (!m) { X.fehler(R, `Erklärbild „${spec.modus}“ gibt es nicht.`); return R.wrap; }
    try { m(R, spec); } catch (err) { console.warn('Erklärbild', err); X.fehler(R, err); }
    for (const l of [R.leiste, R.zweite]) if (!l.childNodes.length) l.remove();
    return R.wrap;
  });

  // Ausklappfeld, baut das Bild erst beim ersten Oeffnen; nach = Element unter dem Bild (etwa der Sprung zu den Daten)
  function ausklapp(bild, ctx, titel, nach) {
    const det = U.el('details', { class: 'erk-bild' }, U.el('summary', {}, titel || bild.titel || 'Einfach erklärt'));
    det.addEventListener('toggle', () => { if (det.open && !det.dataset.gebaut) { det.dataset.gebaut = '1'; det.appendChild(WK.schaubild.erzeugen(bild, ctx || {})); if (nach) det.appendChild(nach); } });
    return det;
  }
  WK.erklaer = { ausklapp, get modi() { return Object.keys(MODI); } };
})();
