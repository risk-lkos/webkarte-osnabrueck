/* Schaubild "statistik": Diagramme zur statistischen Absicherung der Hitzeanalyse (Schritte 33 bis 42 im
   Arbeitsablauf). Die meisten Ansichten rechnen live aus den Kantendaten der Karte und zeigen die Werte des
   Notebooks absicherung_statistik zum Abgleich (data/handbuch/schaubilder/statistik.json, gebaut aus der
   Kennwert-Tabelle). Nur Pixel, ECOSTRESS, Pufferweiten und raeumliche Modelle stehen allein in dieser Datei.
   Ein Klick auf einen Punkt waehlt die Kante in der Karte.
   Modi: verteilung, zusammenhang, partiell, beschattung, raeumlich, permutation, konkordanz, fehler,
   montecarlo, schwellen. */
(() => {
  const X = WK.sbx, U = WK.util;
  const B = 460, H = 360, PL = 58, PR = 16, PT = 14, PB = 44;
  const PW = B - PL - PR, PH = H - PT - PB;
  const KLASSEN = ['unbeschattet', 'gering', 'mittel', 'hoch'];
  const z = (v, d) => X.zahl(v, d);

  WK.schaubild.typ('statistik', (spec, ctx) => {
    const R = X.rahmen('statistik');
    X.laden('statistik', R, kw => X.mitDaten(R, () => aufbauen(R, spec || {}, ctx, kw)));
    return R.wrap;
  });

  // --- Rechnen ------------------------------------------------------------------------------------
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const aktiv = p => num(p.importance_s) && p.importance_s > 0;
  function zeilen(filter, ...spalten) {
    const aus = [];
    for (const fe of WK.daten.features) {
      const p = fe.properties;
      if (filter && !filter(p)) continue;
      const r = { id: fe.id };
      let ok = true;
      for (const s of spalten) { const v = p[s]; if (!num(v)) { ok = false; break; } r[s] = v; }
      if (ok) aus.push(r);
    }
    return aus;
  }
  function mittel(a) { let s = 0; for (const v of a) s += v; return s / a.length; }
  function momente(a) {
    const m = mittel(a); let m2 = 0, m3 = 0, m4 = 0;
    for (const v of a) { const d = v - m, d2 = d * d; m2 += d2; m3 += d2 * d; m4 += d2 * d2; }
    m2 /= a.length; m3 /= a.length; m4 /= a.length;
    return { m, sd: Math.sqrt(m2), schiefe: m3 / Math.pow(m2, 1.5), woelbung: m4 / (m2 * m2) - 3 };
  }
  function pearson(x, y) {
    const n = x.length, mx = mittel(x), my = mittel(y);
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
    return { r: sxy / Math.sqrt(sxx * syy), steigung: sxy / sxx, achse: my - (sxy / sxx) * mx };
  }
  // Durchschnittsraenge 1..n wie scipy.stats.rankdata
  function raenge(a) {
    const n = a.length, idx = Array.from(a.keys()).sort((i, j) => a[i] - a[j]), r = new Float64Array(n);
    for (let i = 0; i < n;) { let j = i; while (j + 1 < n && a[idx[j + 1]] === a[idx[i]]) j++; const m = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k]] = m; i = j + 1; }
    return r;
  }
  const spearman = (x, y) => pearson(Array.from(raenge(x)), Array.from(raenge(y))).r;
  function fisher(r, n) { const f = Math.atanh(r), s = 1 / Math.sqrt(n - 3); return [Math.tanh(f - 1.96 * s), Math.tanh(f + 1.96 * s)]; }
  const quantil = (sortiert, p) => U.quantil(sortiert, p);
  const sortiert = a => Float64Array.from(a).sort();
  function zufall() { let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function topSet(werte, ids, k) { return new Set(Array.from(ids.keys()).sort((i, j) => werte[j] - werte[i] || ids[i] - ids[j]).slice(0, k).map(i => ids[i])); }

  // Schwerpunkt einer Kante in Metern (laengengewichtete Segmentmitten wie shapely centroid)
  let SCHWERPUNKTE = null;
  function schwerpunkt(id) {
    if (!SCHWERPUNKTE) SCHWERPUNKTE = new Map();
    if (SCHWERPUNKTE.has(id)) return SCHWERPUNKTE.get(id);
    const c = WK.daten.feature(id).geometry.coordinates, kx = 111320 * Math.cos(52.35 * Math.PI / 180), ky = 110540;
    let sx = 0, sy = 0, sl = 0;
    for (let i = 1; i < c.length; i++) {
      const x0 = c[i - 1][0] * kx, y0 = c[i - 1][1] * ky, x1 = c[i][0] * kx, y1 = c[i][1] * ky, l = Math.hypot(x1 - x0, y1 - y0);
      sx += l * (x0 + x1) / 2; sy += l * (y0 + y1) / 2; sl += l;
    }
    const p = sl > 0 ? [sx / sl, sy / sl] : [c[0][0] * kx, c[0][1] * ky];
    SCHWERPUNKTE.set(id, p);
    return p;
  }
  // k naechste Nachbarn ueber die Schwerpunkte, gecacht je Kantenmenge
  const NACHBARN = new Map();
  function nachbarn(ids, k) {
    const schl = ids.length + ':' + ids[0] + ':' + ids[ids.length - 1];
    if (NACHBARN.has(schl)) return NACHBARN.get(schl);
    const n = ids.length, px = new Float64Array(n), py = new Float64Array(n);
    ids.forEach((id, i) => { const p = schwerpunkt(id); px[i] = p[0]; py[i] = p[1]; });
    const nb = new Int32Array(n * k), bd = new Float64Array(k);
    for (let i = 0; i < n; i++) {
      bd.fill(Infinity); const off = i * k;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const dx = px[i] - px[j], dy = py[i] - py[j], d = dx * dx + dy * dy;
        if (d >= bd[k - 1]) continue;
        let p = k - 1; while (p > 0 && bd[p - 1] > d) { bd[p] = bd[p - 1]; nb[off + p] = nb[off + p - 1]; p--; }
        bd[p] = d; nb[off + p] = j;
      }
    }
    NACHBARN.set(schl, nb);
    return nb;
  }

  // --- Zeichnen ------------------------------------------------------------------------------------
  function teilung(a, b, n) {
    const roh = (b - a) / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(roh || 1))), f = roh / p;
    const schritt = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p, aus = [];
    for (let v = Math.ceil(a / schritt - 1e-9) * schritt; v <= b + schritt * 1e-9; v += schritt) aus.push(Math.abs(v) < schritt * 1e-9 ? 0 : v);
    return { werte: aus, stellen: Math.max(0, -Math.floor(Math.log10(schritt) + 1e-9)) };
  }
  function flaeche(R, cls) {
    const lw = X.leinwand(B, H);
    lw.c.classList.add('stat-leinwand'); if (cls) lw.c.classList.add(cls);
    R.buehne.appendChild(lw.c);
    return lw;
  }
  // Achsen und Skalen: a = { x: [min, max], y: [min, max], xText, yText, xTicks, yTicks, xLog }
  function achsen(lw, T, a) {
    const g = lw.g;
    const sx = v => PL + (v - a.x[0]) / (a.x[1] - a.x[0]) * PW, sy = v => PT + (1 - (v - a.y[0]) / (a.y[1] - a.y[0])) * PH;
    g.fillStyle = T.bg; g.fillRect(0, 0, B, H);
    const tx = a.xTicks || teilung(a.x[0], a.x[1], 5), ty = a.yTicks || teilung(a.y[0], a.y[1], 5);
    g.strokeStyle = T.bg3; g.lineWidth = 1;
    for (const v of ty.werte) { g.beginPath(); g.moveTo(PL, sy(v)); g.lineTo(PL + PW, sy(v)); g.stroke(); }
    g.strokeStyle = T.fg2; g.strokeRect(PL, PT, PW, PH);
    g.fillStyle = T.fg2; g.font = `11px ${T.schrift}`; g.textAlign = 'center';
    for (const v of tx.werte) g.fillText(a.xFormat ? a.xFormat(v) : z(v, tx.stellen), sx(v), PT + PH + 14);
    g.textAlign = 'right';
    for (const v of ty.werte) g.fillText(a.yFormat ? a.yFormat(v) : z(v, ty.stellen), PL - 5, sy(v) + 4);
    g.fillStyle = T.fg; g.font = `12px ${T.schrift}`; g.textAlign = 'center';
    if (a.xText) g.fillText(a.xText, PL + PW / 2, H - 6);
    if (a.yText) { g.save(); g.translate(13, PT + PH / 2); g.rotate(-Math.PI / 2); g.fillText(a.yText, 0, 0); g.restore(); }
    return { sx, sy };
  }
  function linie(g, pts, farbe, breite, strich) {
    g.save(); g.strokeStyle = farbe; g.lineWidth = breite || 2; if (strich) g.setLineDash(strich);
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.restore();
  }
  function marke(g, T, text, x, y, farbe, ausrichtung) {
    g.font = `bold 11.5px ${T.schrift}`; g.textAlign = ausrichtung || 'left';
    const b = g.measureText(text).width + 8, x0 = ausrichtung === 'right' ? x - b + 4 : ausrichtung === 'center' ? x - b / 2 : x - 4;
    g.fillStyle = T.bg; g.globalAlpha = 0.88; g.fillRect(x0, y - 12, b, 16); g.globalAlpha = 1;
    g.fillStyle = farbe; g.fillText(text, x, y);
  }
  function punkte(g, liste, sx, sy, farbe, r) {
    const viele = liste.length > 3000; g.fillStyle = farbe; g.globalAlpha = viele ? 0.35 : 0.7;
    for (const q of liste) { if (viele) g.fillRect(sx(q.x) - 1, sy(q.y) - 1, 2, 2); else { g.beginPath(); g.arc(sx(q.x), sy(q.y), r || 2.3, 0, 2 * Math.PI); g.fill(); } }
    g.globalAlpha = 1;
  }
  // naechster Punkt zu einem Klick
  function treffer(lw, ev, liste, sx, sy) {
    const p = lw.punkt(ev); let best = null, bd = 10 * 10;
    for (const q of liste) { const dx = sx(q.x) - p.x, dy = sy(q.y) - p.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = q; } }
    return best;
  }
  function kanteWaehlen(ctx, id, karte) {
    if (ctx && ctx.handbuch && ctx.handbuch.karteFolgt) X.karte(ctx, Object.assign({}, karte, { kante: id }));
    else if (WK.karte && WK.karte.bereit) WK.karte.waehlen(id, { quelle: 'handbuch' });
  }
  function absatz(R, html, cls) { R.info.appendChild(U.el('p', { class: cls || '', html })); }
  function abgleich(kw, schl, d, text) {
    const k = kw.kennwerte[schl]; if (!k) return '';
    return `${text || 'Notebook'}: ${z(k.wert, d)}`;
  }
  // Einordnung eines Kennwerts auf einer Skala mit Richtwerten. Jede Zone ist gleich breit, der Wert sitzt anteilig
  // in seiner Zone. s = { name, min, max, betrag, d, prozent, zonen: [{ bis, text, ton }] }, ton: gut, mittel,
  // kritisch, neutral (Farben aus dem Schema: bewertung_*). urteil: Text oder Funktion (zone, index) -> Text.
  function einordnung(R, s, wert, urteil) {
    const F = X.farben(), farbe = t => F['bewertung_' + t] || F.rand || '#8a8f98';
    const v = s.betrag ? Math.abs(wert) : wert, zn = s.zonen, n = zn.length;
    let i = zn.findIndex(q => v < q.bis); if (i < 0) i = n - 1;
    const unten = i ? zn[i - 1].bis : (s.min || 0), oben = Number.isFinite(zn[i].bis) ? zn[i].bis : s.max;
    const anteil = Math.max(0.02, Math.min(0.98, (v - unten) / ((oben - unten) || 1)));
    const fmt = (x, d = s.d) => (s.prozent ? z(x * 100, d) + ' %' : z(x, d) + (s.einheit || ''));
    const skala = U.el('div', { class: 'stat-skala' });
    zn.forEach((q, j) => skala.appendChild(U.el('span', { class: 'stat-zone' + (j === i ? ' aktiv' : ''), style: { background: farbe(q.ton) }, title: q.text }, q.text)));
    skala.appendChild(U.el('span', { class: 'stat-zeiger', style: { left: ((i + anteil) / n * 100) + '%' } }));
    const grenzen = U.el('div', { class: 'stat-grenzen' });
    zn.slice(0, -1).forEach((q, j) => grenzen.appendChild(U.el('span', { style: { left: ((j + 1) / n * 100) + '%' } }, fmt(q.zeige !== undefined ? q.zeige : q.bis, s.dg))));
    const text = typeof urteil === 'function' ? urteil(zn[i], i) : urteil;
    R.info.appendChild(U.el('div', { class: 'stat-einordnung' },
      U.el('div', { class: 'stat-ein-kopf' }, `Einordnung nach Faustregel: ${s.name}`),
      skala, grenzen,
      U.el('p', { html: `<strong style="color:${farbe(zn[i].ton)}">${zn[i].text.charAt(0).toUpperCase() + zn[i].text.slice(1)}</strong>: ${s.wertText || ''}${fmt(wert)}. ${text || ''}` })));
  }
  // Richtwerte (Konventionen, in der Arbeit nicht belegt), siehe Glossar "Richtwerte"
  const INF = Infinity;
  const SKALA = {
    staerke: { name: 'Stärke des Zusammenhangs', betrag: true, max: 1, d: 2, dg: 1, zonen: [{ bis: 0.1, text: 'kein', ton: 'neutral' }, { bis: 0.3, text: 'schwach', ton: 'neutral' }, { bis: 0.5, text: 'mittel', ton: 'mittel' }, { bis: 0.7, text: 'deutlich', ton: 'gut' }, { bis: INF, text: 'stark', ton: 'gut' }] },
    schiefe: { name: 'Schiefe, gelesen als Eignung der Rohwerte für ein Produkt', betrag: true, max: 30, d: 2, dg: 1, zonen: [{ bis: 0.5, text: 'symmetrisch', ton: 'gut' }, { bis: 1, text: 'mäßig schief', ton: 'mittel' }, { bis: 3, text: 'stark schief', ton: 'kritisch' }, { bis: INF, text: 'extrem schief', ton: 'kritisch' }] },
    intervall: { name: 'Breite des 95-Prozent-Intervalls', max: 0.4, d: 3, dg: 2, zonen: [{ bis: 0.05, text: 'sehr eng', ton: 'gut' }, { bis: 0.1, text: 'eng', ton: 'gut' }, { bis: 0.2, text: 'mäßig', ton: 'mittel' }, { bis: INF, text: 'weit', ton: 'kritisch' }] },
    r2: { name: 'Bestimmtheitsmaß R²', max: 1, d: 2, dg: 1, zonen: [{ bis: 0.1, text: 'gering', ton: 'neutral' }, { bis: 0.3, text: 'mäßig', ton: 'mittel' }, { bis: 0.5, text: 'deutlich', ton: 'gut' }, { bis: INF, text: 'hoch', ton: 'gut' }] },
    vif: { name: 'Varianzinflationsfaktor', min: 1, max: 20, d: 2, dg: 1, zonen: [{ bis: 2.5, text: 'unkritisch', ton: 'gut' }, { bis: 5, text: 'erhöht', ton: 'mittel' }, { bis: 10, text: 'kritisch', ton: 'kritisch' }, { bis: INF, text: 'stark kritisch', ton: 'kritisch' }] },
    eps2: { name: 'Effektstärke ε²', max: 0.5, d: 3, dg: 2, zonen: [{ bis: 0.01, text: 'vernachlässigbar', ton: 'neutral' }, { bis: 0.06, text: 'klein', ton: 'neutral' }, { bis: 0.14, text: 'mittel', ton: 'mittel' }, { bis: INF, text: 'groß', ton: 'gut' }] },
    delta: { name: 'Cliff’s δ', betrag: true, max: 1, d: 3, dg: 2, zonen: [{ bis: 0.147, text: 'vernachlässigbar', ton: 'neutral' }, { bis: 0.33, text: 'klein', ton: 'neutral' }, { bis: 0.474, text: 'mittel', ton: 'mittel' }, { bis: INF, text: 'groß', ton: 'gut' }] },
    moran: { name: 'Moran’s I, gelesen als Einschränkung für Tests', betrag: true, max: 1, d: 2, dg: 1, zonen: [{ bis: 0.1, text: 'zufällig verteilt', ton: 'gut' }, { bis: 0.3, text: 'schwach geklumpt', ton: 'mittel' }, { bis: 0.6, text: 'deutlich geklumpt', ton: 'kritisch' }, { bis: INF, text: 'stark geklumpt', ton: 'kritisch' }] },
    abstand: { name: 'Abstand zur Zufallserwartung in Standardabweichungen', max: 20, d: 1, dg: 0, zonen: [{ bis: 2, text: 'im Zufallsbereich', ton: 'kritisch' }, { bis: 3, text: 'auffällig', ton: 'mittel' }, { bis: 5, text: 'deutlich überzufällig', ton: 'gut' }, { bis: INF, text: 'weit überzufällig', ton: 'gut' }] },
    jaccard: { name: 'Überschneidung der Top 25, Jaccard-Index', max: 1, d: 3, dg: 1, zonen: [{ bis: 0.5, text: 'gering', ton: 'kritisch' }, { bis: 0.7, text: 'mäßig', ton: 'mittel' }, { bis: 0.9, text: 'hoch', ton: 'gut' }, { bis: INF, text: 'nahezu gleich', ton: 'gut' }] },
    konkordanzW: { name: 'Einigkeit der Ranglisten, Kendall’s W', max: 1, d: 3, dg: 1, zonen: [{ bis: 0.3, text: 'schwach', ton: 'kritisch' }, { bis: 0.5, text: 'mäßig', ton: 'mittel' }, { bis: 0.7, text: 'deutlich', ton: 'gut' }, { bis: 0.9, text: 'hoch', ton: 'gut' }, { bis: INF, text: 'nahezu identisch', ton: 'gut' }] },
    kelvin: { name: 'Abweichung in Kelvin', einheit: ' K', betrag: true, max: 10, d: 2, dg: 0, zonen: [{ bis: 1, text: 'gering', ton: 'gut' }, { bis: 2, text: 'mäßig', ton: 'mittel' }, { bis: 4, text: 'groß', ton: 'kritisch' }, { bis: INF, text: 'sehr groß', ton: 'kritisch' }] },
    ccc: { name: 'Konkordanz nach Lin', max: 1, d: 2, dg: 2, zonen: [{ bis: 0.9, text: 'zu gering für einen Ersatz', ton: 'kritisch' }, { bis: 0.95, text: 'mäßig', ton: 'mittel' }, { bis: 0.99, text: 'hoch', ton: 'gut' }, { bis: INF, text: 'nahezu perfekt', ton: 'gut' }] },
    ueberlappung: { name: 'Anteil der Top 50, der bleibt', max: 1, d: 0, dg: 0, prozent: true, zonen: [{ bis: 0.4, text: 'instabil', ton: 'kritisch' }, { bis: 0.6, text: 'wackelig', ton: 'mittel' }, { bis: 0.8, text: 'weitgehend stabil', ton: 'gut' }, { bis: INF, text: 'stabil', ton: 'gut' }] },
    sigma: { name: 'Angenommene Unsicherheit σ', einheit: ' K', max: 5, d: 2, dg: 1, zonen: [{ bis: 1.0001, zeige: 1, text: 'plausibel', ton: 'gut' }, { bis: 2.0001, zeige: 2, text: 'groß', ton: 'mittel' }, { bis: 3.3, text: 'sehr groß', ton: 'kritisch' }, { bis: INF, text: 'über dem IQR', ton: 'kritisch' }] },
    anteilAktiv: { name: 'Anteil an den aktiven Kanten', max: 0.2, d: 1, dg: 0, prozent: true, zonen: [{ bis: 0.01, text: 'sehr klein', ton: 'gut' }, { bis: 0.05, text: 'klein', ton: 'gut' }, { bis: 0.1, text: 'mittel', ton: 'mittel' }, { bis: INF, text: 'groß', ton: 'kritisch' }] },
  };
  function balken(liste, max, farbe, d) {
    // kleines Balkendiagramm in HTML: [{ text, wert }]
    const el = U.el('div', { class: 'stat-balken' });
    for (const b of liste) {
      const w = Math.max(0, Math.min(1, Math.abs(b.wert) / max)) * 100;
      el.appendChild(U.el('div', { class: 'stat-zeile' },
        U.el('span', { class: 'stat-name' }, b.text),
        U.el('span', { class: 'stat-spur' }, U.el('span', { class: 'stat-fuellung', style: { width: w + '%', background: b.farbe || farbe } })),
        U.el('span', { class: 'stat-zahl' }, (b.wert > 0 && b.plus ? '+' : '') + z(b.wert, d))));
    }
    return el;
  }

  // --- Aufbau --------------------------------------------------------------------------------------
  function aufbauen(R, spec, ctx, kw) {
    const modus = MODI[spec.modus] ? spec.modus : 'verteilung';
    MODI[modus](R, ctx, kw, spec);
  }

  const MODI = {
    // 33 Verteilungen ------------------------------------------------------------------------------
    verteilung(R, ctx, kw) {
      const F = X.farben();
      const V = {
        // Kanten ohne Verbindungsbedeutung fehlen in den Kartendaten, im Notebook zaehlen sie mit dem Wert null
        importance_s: { titel: 'Verbindungsbedeutung', menge: 'alle 72.238 Kanten', filter: null, nb: 'importance_s', rolle: 'importance', fehlt0: true },
        lst_p90_mean: { titel: 'Komposittemperatur', einheit: '°C', menge: 'alle Kanten mit Temperaturwert', filter: null, nb: 'lst_p90_mean', rolle: 'heat' },
        vi_pct_heat: { titel: 'Thermischer Index', menge: 'aktive Kanten mit Index', filter: aktiv, nb: 'vi_pct_heat', rolle: 'heat' },
      };
      const S = { v: 'importance_s', skala: 'roh', achse: 'log' };
      const wahl = X.gruppe(Object.entries(V).map(([k, v]) => [k, v.titel, v.menge]), k => { S.v = k; neu(); });
      const skala = X.gruppe([['roh', 'Rohwerte', 'Werte wie gemessen'], ['rang', 'Perzentilränge', 'Stellung jeder Kante von 0 bis 1']], k => { S.skala = k; neu(); });
      const achse = X.gruppe([['lin', 'linear'], ['log', 'logarithmisch', 'Häufigkeit logarithmisch, damit kleine Säulen sichtbar bleiben']], k => { S.achse = k; zeichnen(); });
      wahl.setzen(S.v); skala.setzen(S.skala); achse.setzen(S.achse);
      R.leiste.appendChild(wahl.el);
      R.zweite.append(skala.el, U.el('span', { class: 'sb-luecke' }), U.el('span', { class: 'klein' }, 'Häufigkeit '), achse.el);
      const lw = flaeche(R);
      let D = null;
      function neu() {
        const v = V[S.v], w = v.fehlt0 ? WK.daten.features.map(fe => (num(fe.properties[S.v]) ? fe.properties[S.v] : 0)) : zeilen(v.filter, S.v).map(r => r[S.v]);
        const roh = Float64Array.from(w), mom = momente(roh), s = sortiert(roh);
        const werte = S.skala === 'rang' ? Array.from(raenge(roh), r => r / roh.length) : Array.from(roh);
        const ss = sortiert(werte), lo = S.skala === 'rang' ? 0 : ss[0], hi = S.skala === 'rang' ? 1 : ss[ss.length - 1];
        const nb = 40, zaehl = new Array(nb).fill(0);
        for (const x of werte) zaehl[Math.min(nb - 1, Math.max(0, Math.floor((x - lo) / (hi - lo || 1) * nb)))]++;
        D = { v, n: roh.length, mom, s, ss, lo, hi, nb, zaehl, q1: quantil(ss, 0.25), q3: quantil(ss, 0.75), med: quantil(ss, 0.5), medRoh: quantil(s, 0.5), iqrRoh: quantil(s, 0.75) - quantil(s, 0.25) };
        zeichnen();
      }
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g, max = Math.max(...D.zaehl), log = S.achse === 'log';
        const yv = c => (log ? Math.log10(c + 1) : c), ymax = yv(max) * 1.05;
        const yt = log ? { werte: [0, 1, 2, 3, 4, 5].filter(e => e <= ymax), stellen: 0 } : null;
        const { sx, sy } = achsen(lw, T, { x: [D.lo, D.hi], y: [0, ymax], xText: (D.v.titel + (D.v.einheit && S.skala === 'roh' ? ` [${D.v.einheit}]` : '')) + (S.skala === 'rang' ? ', Perzentilrang' : ''), yText: 'Zahl der Kanten', yTicks: yt, yFormat: log ? (e => z(Math.pow(10, e), 0)) : null });
        // Interquartilsabstand und Median
        g.fillStyle = F.hervorhebung || '#d95f02'; g.globalAlpha = 0.1; g.fillRect(sx(D.q1), PT, Math.max(1, sx(D.q3) - sx(D.q1)), PH); g.globalAlpha = 1;
        const farbe = WK.stil.rampe(D.v.rolle).farbe(0.7), bw = PW / D.nb;
        g.fillStyle = farbe;
        D.zaehl.forEach((c, i) => { if (!c) return; const y = sy(yv(c)); g.fillRect(PL + i * bw + 0.5, y, Math.max(1, bw - 1), PT + PH - y); });
        linie(g, [[sx(D.med), PT], [sx(D.med), PT + PH]], F.hervorhebung || '#d95f02', 2);
        marke(g, T, 'Median', sx(D.med) + 6, PT + 14, F.hervorhebung || '#d95f02', sx(D.med) > PL + PW * 0.7 ? 'right' : 'left');
        text();
      }
      function text() {
        const nbk = { importance_s: 'importance_s', lst_p90_mean: 'lst_p90_mean', vi_pct_heat: 'vi_pct_heat' }[S.v];
        R.info.innerHTML = '';
        const e = D.v.einheit ? ' ' + D.v.einheit : '';
        absatz(R, `<strong>${D.v.titel}</strong>, ${z(D.n, 0)} Kanten: Median ${z(D.medRoh, 3)}${e}, Interquartilsabstand ${z(D.iqrRoh, 3)}${D.v.einheit ? ' K' : ''}, Schiefe <strong>${z(D.mom.schiefe, 2)}</strong>, Wölbung ${z(D.mom.woelbung, 1)}. ${abgleich(kw, nbk + ': Schiefe', 3, 'Notebook, Schiefe')}.`);
        const urteil = S.skala === 'rang'
          ? (q => (q.ton === 'gut' ? 'Als Perzentilränge verteilen sich die Kanten fast gleichmäßig. Ausreißer haben kein Übergewicht mehr.' : 'Auch als Ränge bleibt eine Asymmetrie, weil viele Kanten denselben Wert teilen und deshalb denselben Rang erhalten. Die Extremwerte haben trotzdem kein Übergewicht mehr.'))
          : {
            importance_s: 'Ein Produkt aus Rohwerten würde fast allein von wenigen Kanten der Hauptachsen bestimmt. Genau deshalb verschneidet die Arbeit Perzentilränge.',
            lst_p90_mean: 'Die Temperatur verteilt sich gleichmäßig um ihren Median. Für die Rangbildung ist das unproblematisch.',
            vi_pct_heat: 'Als Produkt zweier Ränge ist der Index erwartbar leicht rechtsschief. Das folgt aus der Rechenvorschrift und zeigt keine Ausreißer an.',
          }[S.v];
        einordnung(R, { ...SKALA.schiefe, wertText: 'Schiefe ' }, D.mom.schiefe, urteil);
        const lesart = {
          importance_s: 'Die Säule ganz links sind die Kanten ohne Verbindungsbedeutung, mehr als die Hälfte des Netzes. Wenige Kanten der Hauptachsen liegen weit rechts. Mit linearer Achse verschwinden sie neben der ersten Säule.',
          lst_p90_mean: 'Die Komposittemperatur ist fast symmetrisch um den Median verteilt. Ausreißer gibt es kaum.',
          vi_pct_heat: 'Der Index ist ein Produkt zweier Ränge. Kleine Werte sind deshalb häufiger als große, die Verteilung ist mäßig rechtsschief.',
        }[S.v];
        absatz(R, lesart);
        absatz(R, S.skala === 'rang'
          ? 'Als Perzentilränge liegen alle Kanten gleichmäßig zwischen null und eins. Die Ausreißer haben kein Übergewicht mehr, deshalb verschneidet die Arbeit Ränge und keine Rohwerte.'
          : 'Die Schiefe misst die Asymmetrie, ab eins gilt sie als stark. Die Wölbung misst, wie häufig extreme Werte sind, null entspricht einer Normalverteilung. Die farbige Fläche ist der Interquartilsabstand, die mittlere Hälfte der Kanten.', 'klein');
        const kk = X.kartenKnopf(ctx, { variable: S.v }, 'Variable in der Karte'); if (kk) R.info.appendChild(U.el('div', { class: 'sb-info-kopf' }, kk));
      }
      neu(); X.beiThema(lw.c, zeichnen);
    },

    // 34 Zusammenhaenge -----------------------------------------------------------------------------
    zusammenhang(R, ctx, kw) {
      const F = X.farben();
      const P = {
        tcd: { titel: 'Temperatur × Baumbedeckung', x: 'tcd_mean', y: 'lst_p90_mean', xText: 'Baumbedeckung im Puffer [%]', yText: 'Komposittemperatur [°C]', art: 'pearson', karte: { variable: 'tcd_mean' }, nb: m => `Pearson Temp~TCD (${m} Kanten)` },
        imd: { titel: 'Temperatur × Versiegelung', x: 'imd_mean', y: 'lst_p90_mean', xText: 'Versiegelung im Puffer [%]', yText: 'Komposittemperatur [°C]', art: 'pearson', karte: { variable: 'imd_mean' }, nb: m => `Pearson Temp~Versiegelung (${m} Kanten)` },
        sh: { titel: 'Starkregen × Hitze', x: 'vi_pct', y: 'vi_pct_heat', xText: 'Index Starkregen', yText: 'Thermischer Index', art: 'spearman', karte: { preset: 'belastungsprofil' }, nb: () => 'Spearman vi_pct ~ vi_pct_heat' },
        fh: { titel: 'Flusshochwasser × Hitze', x: 'vi_pct_fluvial_voll', y: 'vi_pct_heat', xText: 'Index Flusshochwasser, volle Menge', yText: 'Thermischer Index', art: 'spearman', karte: { preset: 'belastungsprofil' }, nb: () => 'Spearman vi_pct_fluvial ~ vi_pct_heat' },
      };
      const S = { p: 'tcd', menge: 'aktiv', wahl: null, boot: null };
      const wahl = X.gruppe(Object.entries(P).map(([k, p]) => [k, p.titel]), k => { S.p = k; S.wahl = null; S.boot = null; neu(); });
      const menge = X.gruppe([['aktiv', 'aktive Kanten'], ['alle', 'alle Kanten']], k => { S.menge = k; S.wahl = null; S.boot = null; neu(); });
      const boot = X.knopf('Bootstrap: 1.000 Stichproben', 'Intervall durch Ziehen mit Zurücklegen schätzen', () => { bootstrap(); text(); });
      wahl.setzen(S.p); menge.setzen(S.menge);
      R.leiste.appendChild(wahl.el); R.zweite.append(menge.el, U.el('span', { class: 'sb-luecke' }), boot);
      const lw = flaeche(R, 'stat-klick');
      let D = null;
      function neu() {
        const p = P[S.p], filt = p.art === 'pearson' && S.menge === 'alle' ? null : aktiv;
        menge.el.style.display = p.art === 'pearson' ? '' : 'none'; boot.style.display = p.art === 'pearson' ? '' : 'none';
        const z0 = zeilen(filt, p.x, p.y), x = z0.map(r => r[p.x]), y = z0.map(r => r[p.y]);
        const pr = pearson(x, y), r = p.art === 'pearson' ? pr.r : spearman(x, y);
        const sx_ = sortiert(x), sy_ = sortiert(y);
        D = { p, pkt: z0.map(q => ({ id: q.id, x: q[p.x], y: q[p.y] })), x, y, r, pr, n: x.length, ci: fisher(r, x.length),
          xr: [sx_[0], sx_[sx_.length - 1]], yr: [Math.floor(quantil(sy_, 0.001)), Math.ceil(quantil(sy_, 0.999))] };
        if (p.art === 'spearman') { D.xr = [0, 1]; D.yr = [0, 1]; }
        zeichnen();
      }
      function bootstrap() {
        const n = D.n, rs = new Float64Array(1000), xi = new Float64Array(n), yi = new Float64Array(n);
        for (let b = 0; b < 1000; b++) { for (let i = 0; i < n; i++) { const j = (Math.random() * n) | 0; xi[i] = D.x[j]; yi[i] = D.y[j]; } rs[b] = pearson(xi, yi).r; }
        rs.sort(); S.boot = [quantil(rs, 0.025), quantil(rs, 0.975)];
      }
      let SK = null;
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g;
        SK = achsen(lw, T, { x: D.xr, y: D.yr, xText: D.p.xText, yText: D.p.yText });
        const pkt = D.pkt.filter(q => q.y >= D.yr[0] && q.y <= D.yr[1]);
        punkte(g, pkt, SK.sx, SK.sy, WK.stil.rampe('heat').farbe(0.75));
        if (D.p.art === 'pearson') {
          const f = x => D.pr.achse + D.pr.steigung * x;
          linie(g, [[SK.sx(D.xr[0]), SK.sy(f(D.xr[0]))], [SK.sx(D.xr[1]), SK.sy(f(D.xr[1]))]], F.hervorhebung || '#d95f02', 2.5);
          marke(g, T, `r = ${z(D.r, 3)}`, PL + PW - 8, PT + 18, F.hervorhebung || '#d95f02', 'right');
        } else marke(g, T, `ρ = ${z(D.r, 2)}`, PL + PW - 8, PT + 18, F.hervorhebung || '#d95f02', 'right');
        if (S.wahl) { const q = D.pkt.find(p => p.id === S.wahl); if (q) { g.strokeStyle = T.fg; g.lineWidth = 2.5; g.beginPath(); g.arc(SK.sx(q.x), SK.sy(q.y), 8, 0, 2 * Math.PI); g.stroke(); } }
        text();
      }
      function text() {
        const p = D.p, mt = S.menge === 'alle' ? 'alle' : 'aktiv';
        R.info.innerHTML = '';
        if (p.art === 'pearson') {
          absatz(R, `<strong>${p.titel}</strong>, ${z(D.n, 0)} Kanten: r = <strong>${z(D.r, 3)}</strong>, r² = ${z(D.r * D.r, 2)}. 95-Prozent-Intervall nach Fisher von ${z(D.ci[0], 3)} bis ${z(D.ci[1], 3)}${S.boot ? `, per Bootstrap von ${z(S.boot[0], 3)} bis ${z(S.boot[1], 3)}` : ''}. ${abgleich(kw, p.nb(mt), 3)}.`);
          einordnung(R, { ...SKALA.staerke, wertText: 'r = ' }, D.r, q => (p.x === 'tcd_mean' ? 'Mehr Baumbedeckung geht mit einer kühleren Fahrbahn einher. ' : 'Mehr Versiegelung geht mit einer wärmeren Fahrbahn einher. ')
            + (q.ton === 'gut' ? 'Das Muster ist physikalisch erwartbar und stützt die Komposittemperatur als Maß für die Hitze der Fahrbahn.' : 'Über diese Menge ist der Zusammenhang schwächer als auf den aktiven Kanten, weil viele Kanten ohne Netzbedeutung in Wald und Feld liegen.'));
          const ci = S.boot || D.ci;
          einordnung(R, { ...SKALA.intervall, wertText: 'Breite ' }, ci[1] - ci[0], q => (q.ton === 'gut' ? 'Der Wert ist sehr genau geschätzt. ' : 'Der Wert ist weniger genau geschätzt. ') + 'Weil benachbarte Kanten einander ähneln, fällt jedes Intervall etwas zu eng aus, wie Schritt 37 zeigt.');
          absatz(R, 'Jeder Punkt ist eine Kante. Die Linie ist die Ausgleichsgerade der kleinsten Quadrate. r misst, wie eng die Punkte an einer Geraden liegen, r² den Anteil der Temperaturunterschiede, den die Größe auf der waagerechten Achse erklärt. Der Bootstrap zieht 1.000 Mal so viele Kanten mit Zurücklegen und rechnet r jedes Mal neu. Bei so vielen Kanten liefern beide Wege dasselbe enge Intervall.', 'klein');
        } else {
          absatz(R, `<strong>${p.titel}</strong>, ${z(D.n, 0)} Kanten mit beiden Indizes: Spearman ρ = <strong>${z(D.r, 3)}</strong>, Intervall nach Fisher von ${z(D.ci[0], 2)} bis ${z(D.ci[1], 2)}. ${abgleich(kw, p.nb(), 3)}.`);
          einordnung(R, { ...SKALA.staerke, wertText: 'ρ = ' }, D.r, 'Die beiden Gefahren treffen zum Teil dieselben Kanten. Ein Teil davon geht auf die Verbindungsbedeutung zurück, die in beiden Indizes als Faktor steckt. Eine Kopplung der Gefahren belegt der Wert deshalb nicht.');
          absatz(R, 'Spearman vergleicht nur die Reihenfolge. Der Wert besagt deshalb nicht, dass dieselbe Kante beiden Gefahren stark ausgesetzt ist.', 'klein');
        }
        if (S.wahl) { const q = D.pkt.find(x => x.id === S.wahl); if (q) absatz(R, `<strong>${X.kanteName(q.id)}</strong>: ${z(q.x, 2)} und ${z(q.y, 2)}.`); }
        else absatz(R, 'Einen Punkt anklicken zeigt die Kante in der Karte.', 'klein');
      }
      lw.c.addEventListener('click', ev => { const q = treffer(lw, ev, D.pkt, SK.sx, SK.sy); if (!q) return; S.wahl = q.id; zeichnen(); kanteWaehlen(ctx, q.id, D.p.karte); });
      neu(); X.beiThema(lw.c, zeichnen);
    },

    // 35 Partielle Korrelation und Regression -------------------------------------------------------
    partiell(R, ctx, kw) {
      const F = X.farben();
      const S = { wer: 'tcd', wahl: null };
      const wahl = X.gruppe([['tcd', 'Baumbedeckung bei gleicher Versiegelung'], ['imd', 'Versiegelung bei gleicher Baumbedeckung']], k => { S.wer = k; S.wahl = null; neu(); });
      wahl.setzen(S.wer); R.leiste.appendChild(wahl.el);
      const lw = flaeche(R, 'stat-klick');
      const zz = zeilen(aktiv, 'lst_p90_mean', 'tcd_mean', 'imd_mean');
      const t = zz.map(r => r.lst_p90_mean), c = zz.map(r => r.tcd_mean), m = zz.map(r => r.imd_mean);
      const rtc = pearson(t, c).r, rtm = pearson(t, m).r, rcm = pearson(c, m).r;
      const bC = (rtc - rtm * rcm) / (1 - rcm * rcm), bM = (rtm - rtc * rcm) / (1 - rcm * rcm), R2 = bC * rtc + bM * rtm, VIF = 1 / (1 - rcm * rcm);
      function rest(y, x) { const p = pearson(x, y); return y.map((v, i) => v - (p.achse + p.steigung * x[i])); }
      let D = null, SK = null;
      function neu() {
        const [x, y, kontrolle] = S.wer === 'tcd' ? [c, t, m] : [m, t, c];
        const rx = rest(x, kontrolle), ry = rest(y, kontrolle), pr = pearson(rx, ry);
        const sx_ = sortiert(rx), sy_ = sortiert(ry);
        D = { pr, pkt: zz.map((q, i) => ({ id: q.id, x: rx[i], y: ry[i] })), xr: [quantil(sx_, 0.002), quantil(sx_, 0.998)], yr: [quantil(sy_, 0.002), quantil(sy_, 0.998)] };
        zeichnen();
      }
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g, tcd = S.wer === 'tcd';
        SK = achsen(lw, T, { x: D.xr, y: D.yr, xText: (tcd ? 'Baumbedeckung' : 'Versiegelung') + ', Rest nach ' + (tcd ? 'Versiegelung' : 'Baumbedeckung') + ' [%]', yText: 'Temperatur, Rest [K]' });
        punkte(g, D.pkt.filter(q => q.x >= D.xr[0] && q.x <= D.xr[1] && q.y >= D.yr[0] && q.y <= D.yr[1]), SK.sx, SK.sy, WK.stil.rampe('heat').farbe(0.75));
        linie(g, [[SK.sx(D.xr[0]), SK.sy(D.pr.steigung * D.xr[0])], [SK.sx(D.xr[1]), SK.sy(D.pr.steigung * D.xr[1])]], F.hervorhebung || '#d95f02', 2.5);
        marke(g, T, `partiell r = ${z(D.pr.r, 2)}`, PL + PW - 8, PT + 18, F.hervorhebung || '#d95f02', 'right');
        if (S.wahl) { const q = D.pkt.find(p => p.id === S.wahl); if (q) { g.strokeStyle = T.fg; g.lineWidth = 2.5; g.beginPath(); g.arc(SK.sx(q.x), SK.sy(q.y), 8, 0, 2 * Math.PI); g.stroke(); } }
        text();
      }
      function text() {
        const tcd = S.wer === 'tcd';
        R.info.innerHTML = '';
        absatz(R, `<strong>Partielle Korrelation</strong> ${tcd ? 'Temperatur und Baumbedeckung bei gleicher Versiegelung' : 'Temperatur und Versiegelung bei gleicher Baumbedeckung'}: <strong>${z(D.pr.r, 3)}</strong> über ${z(zz.length, 0)} aktive Kanten. ${abgleich(kw, tcd ? 'partiell Temp~TCD | IMD' : 'partiell Temp~IMD | TCD', 3)}.`);
        einordnung(R, { ...SKALA.staerke, wertText: 'partiell r = ' }, D.pr.r, tcd
          ? 'Auch bei gleicher Versiegelung bleibt ein Zusammenhang. Die Baumbedeckung wirkt also eigenständig und ist kein bloßes Spiegelbild der Versiegelung.'
          : 'Die Versiegelung bleibt auch bei gleicher Baumbedeckung der stärkere Einzelbeitrag.');
        absatz(R, `Beide Achsen zeigen, was nach Abzug der ${tcd ? 'Versiegelung' : 'Baumbedeckung'} übrig bleibt. Liegen die Punkte weiter entlang einer Linie, wirkt die Größe auch für sich allein.`, 'klein');
        absatz(R, `<strong>Lineares Modell</strong> Temperatur aus beiden Größen, standardisierte Gewichte. Es erklärt ${z(R2 * 100, 0)} Prozent der Streuung. Der Varianzinflationsfaktor beträgt ${z(VIF, 2)}, kritisch wäre ein Wert über fünf.`);
        R.info.appendChild(balken([{ text: 'Versiegelung', wert: bM, plus: true }, { text: 'Baumbedeckung', wert: bC, plus: true, farbe: X.farben().fest }], 1, F.hervorhebung, 2));
        einordnung(R, { ...SKALA.r2, wertText: 'R² = ' }, R2, 'Zwei Umfeldgrößen erklären rund zwei Drittel der Temperaturunterschiede zwischen den Kanten. Der Rest geht auf Einflüsse zurück, die das Modell nicht enthält.');
        einordnung(R, { ...SKALA.vif, wertText: 'VIF = ' }, VIF, 'Die beiden Größen überlappen sich wenig. Ihre Gewichte lassen sich deshalb getrennt lesen.');
        absatz(R, `${abgleich(kw, 'OLS beta IMD (std)', 2, 'Notebook, Versiegelung')}, ${abgleich(kw, 'OLS beta TCD (std)', 2, 'Baumbedeckung')}, ${abgleich(kw, 'OLS R2 (Temp~TCD+IMD)', 2, 'R²')}, ${abgleich(kw, 'VIF TCD/IMD', 2, 'VIF')}.`, 'klein');
      }
      lw.c.addEventListener('click', ev => { const q = treffer(lw, ev, D.pkt, SK.sx, SK.sy); if (!q) return; S.wahl = q.id; zeichnen(); kanteWaehlen(ctx, q.id, { variable: S.wer === 'tcd' ? 'tcd_mean' : 'imd_mean' }); });
      neu(); X.beiThema(lw.c, zeichnen);
    },

    // 36 Beschattungsklassen ------------------------------------------------------------------------
    beschattung(R, ctx, kw) {
      const F = X.farben();
      const S = { wahl: null, gegen: 'hoch' };
      const gegen = X.gruppe(KLASSEN.slice(1).map(k => [k, k]), k => { S.gegen = k; text(); });
      gegen.setzen(S.gegen);
      R.leiste.append(U.el('span', { class: 'klein' }, 'Cliff’s δ: unbeschattet gegen '), gegen.el);
      const lw = flaeche(R, 'stat-klick');
      const alle = [];
      for (const fe of WK.daten.features) { const p = fe.properties; if (aktiv(p) && num(p.lst_p90_mean) && KLASSEN.includes(p.beschattung)) alle.push({ id: fe.id, k: KLASSEN.indexOf(p.beschattung), t: p.lst_p90_mean }); }
      const gr = KLASSEN.map((_, i) => alle.filter(q => q.k === i).map(q => q.t));
      const so = gr.map(sortiert);
      // Kruskal-Wallis mit Bindungskorrektur, epsilon^2 wie im Notebook
      const rg = raenge(alle.map(q => q.t)), N = alle.length;
      const sr = [0, 0, 0, 0]; alle.forEach((q, i) => { sr[q.k] += rg[i]; });
      let Hs = 12 / (N * (N + 1)) * sr.reduce((s, r, i) => s + (gr[i].length ? r * r / gr[i].length : 0), 0) - 3 * (N + 1);
      const ts = sortiert(alle.map(q => q.t)); let bind = 0;
      for (let i = 0; i < N;) { let j = i; while (j + 1 < N && ts[j + 1] === ts[i]) j++; const t = j - i + 1; bind += t * t * t - t; i = j + 1; }
      Hs /= 1 - bind / (N * N * N - N);
      const k = gr.filter(g => g.length).length, eps2 = (Hs - k + 1) / (N - k);
      function delta(a, b) { let gt = 0, lt = 0; for (const v of a) { let lo = 0, hi = b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m] < v) lo = m + 1; else hi = m; } const kl = lo; lo = 0; hi = b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m] <= v) lo = m + 1; else hi = m; } gt += kl; lt += b.length - lo; } return (gt - lt) / (a.length * b.length); }
      const zuf = alle.map(() => (Math.random() - 0.5) * 0.7);
      const yr = [Math.floor(ts[Math.floor(N * 0.002)]), Math.ceil(ts[Math.ceil(N * 0.998) - 1])];
      let SK = null;
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g;
        SK = achsen(lw, T, { x: [-0.5, 3.5], y: yr, xTicks: { werte: [0, 1, 2, 3], stellen: 0 }, xFormat: v => `${KLASSEN[v]} (${z(gr[v].length, 0)})`, yText: 'Komposittemperatur [°C]' });
        const sx = v => PL + (v + 0.5) / 4 * PW;
        alle.forEach((q, i) => { g.fillStyle = WK.stil.rampe('heat').farbe(0.9 - q.k * 0.22); g.globalAlpha = 0.45; g.beginPath(); g.arc(sx(q.k + zuf[i]), SK.sy(q.t), 1.8, 0, 2 * Math.PI); g.fill(); });
        g.globalAlpha = 1;
        so.forEach((s, i) => {
          if (!s.length) return;
          const q1 = quantil(s, 0.25), q3 = quantil(s, 0.75), md = quantil(s, 0.5), x0 = sx(i) - PW / 12, b = PW / 6;
          g.strokeStyle = T.fg; g.lineWidth = 1.5; g.strokeRect(x0, SK.sy(q3), b, SK.sy(q1) - SK.sy(q3));
          linie(g, [[x0, SK.sy(md)], [x0 + b, SK.sy(md)]], F.hervorhebung || '#d95f02', 3);
          marke(g, T, z(md, 1) + ' °C', sx(i), SK.sy(q3) - 6, T.fg, 'center');
        });
        text();
      }
      function text() {
        R.info.innerHTML = '';
        const md = so.map(s => quantil(s, 0.5)), d = delta(so[0], so[KLASSEN.indexOf(S.gegen)]);
        absatz(R, `<strong>Kruskal-Wallis</strong> über ${z(N, 0)} aktive Kanten: H = ${z(Hs, 1)}, Effektstärke ε² = <strong>${z(eps2, 3)}</strong>. Mediane von ${z(md[0], 2)} °C ohne Beschattung bis ${z(md[3], 2)} °C bei hoher Beschattung, eine Spanne von ${z(md[0] - md[3], 1)} K. ${abgleich(kw, 'epsilon^2 (Effektstaerke)', 3, 'Notebook, ε²')}.`);
        einordnung(R, { ...SKALA.eps2, wertText: 'ε² = ' }, eps2, 'Die Beschattungsklasse erklärt einen großen Teil der Temperaturunterschiede. Der Befund hängt also nicht an der Signifikanz, die bei so vielen Kanten fast immer gegeben ist.');
        absatz(R, `<strong>Cliff’s δ</strong> unbeschattet gegen ${S.gegen}: <strong>${z(d, 3)}</strong>. Zieht man je eine Kante aus beiden Klassen, ist die unbeschattete in ${z((1 + d) / 2 * 100, 1)} Prozent der Paare die wärmere.${S.gegen === 'hoch' ? ' ' + abgleich(kw, "Cliff's delta [unbeschattet vs hoch]", 3) + '.' : ''}`);
        const nk = gr[KLASSEN.indexOf(S.gegen)].length;
        einordnung(R, { ...SKALA.delta, wertText: 'δ = ' }, d, q => (q.ton === 'gut' ? 'Die beiden Klassen trennen sich weitgehend.' : 'Die beiden Klassen überlappen sich deutlich.') + (nk < 100 ? ` Die Klasse ${S.gegen} umfasst allerdings nur ${z(nk, 0)} Kanten.` : ''));
        absatz(R, 'Jeder Punkt ist eine Kante, die Kästen umfassen die mittlere Hälfte jeder Klasse, der Strich ist der Median. ε² ist der Anteil der Rangunterschiede, der auf die Klasse zurückgeht, ab 0,14 gilt er als groß. Der p-Wert sagt bei so vielen Kanten wenig, die Effektstärke sagt, wie groß der Unterschied ist.', 'klein');
        if (S.wahl) { const q = alle.find(p => p.id === S.wahl); if (q) absatz(R, `<strong>${X.kanteName(q.id)}</strong>: ${z(q.t, 2)} °C, ${KLASSEN[q.k]}.`); }
      }
      lw.c.addEventListener('click', ev => {
        const sx = v => PL + (v + 0.5) / 4 * PW;
        const q = treffer(lw, ev, alle.map((p, i) => ({ id: p.id, x: p.k + zuf[i], y: p.t })), v => sx(v), SK.sy);
        if (!q) return; S.wahl = q.id; text(); kanteWaehlen(ctx, q.id, { variable: 'beschattung' });
      });
      zeichnen(); X.beiThema(lw.c, zeichnen);
    },

    // 37 Raeumliche Abhaengigkeit -------------------------------------------------------------------
    raeumlich(R, ctx, kw) {
      const F = X.farben();
      const V = { lst_p90_mean: ['Temperatur', "Moran's I Kanten [lst_p90_mean]"], imd_mean: ['Versiegelung', "Moran's I Kanten [imd_mean]"], tcd_mean: ['Baumbedeckung', "Moran's I Kanten [tcd_mean]"] };
      const S = { v: 'lst_p90_mean', lage: 'echt', wahl: null };
      const wahl = X.gruppe(Object.entries(V).map(([k, v]) => [k, v[0]]), k => { S.v = k; S.wahl = null; neu(); });
      const lage = X.gruppe([['echt', 'Lage wie gemessen'], ['zufall', 'Werte zufällig vertauscht', 'So sähe es ohne räumliche Abhängigkeit aus']], k => { S.lage = k; neu(); });
      wahl.setzen(S.v); lage.setzen(S.lage);
      R.leiste.appendChild(wahl.el); R.zweite.appendChild(lage.el);
      const lw = flaeche(R, 'stat-klick');
      let D = null, SK = null;
      function neu() {
        const zz = zeilen(aktiv, S.v), ids = zz.map(r => r.id), nb = nachbarn(ids, 8);
        let w = zz.map(r => r[S.v]);
        if (S.lage === 'zufall') { w = w.slice(); for (let i = w.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [w[i], w[j]] = [w[j], w[i]]; } }
        const m = mittel(w), sd = Math.sqrt(mittel(w.map(v => (v - m) * (v - m))));
        const zv = w.map(v => (v - m) / sd), lag = zv.map((_, i) => { let s = 0; for (let j = 0; j < 8; j++) s += zv[nb[i * 8 + j]]; return s / 8; });
        let num_ = 0, den = 0; zv.forEach((v, i) => { num_ += v * lag[i]; den += v * v; });
        D = { I: num_ / den, n: zz.length, pkt: zv.map((v, i) => ({ id: ids[i], x: v, y: lag[i] })) };
        zeichnen();
      }
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g;
        SK = achsen(lw, T, { x: [-3.5, 3.5], y: [-3, 3], xText: V[S.v][0] + ' der Kante, standardisiert', yText: 'Mittel der 8 Nachbarn' });
        linie(g, [[SK.sx(0), PT], [SK.sx(0), PT + PH]], T.fg2, 1, [3, 3]); linie(g, [[PL, SK.sy(0)], [PL + PW, SK.sy(0)]], T.fg2, 1, [3, 3]);
        punkte(g, D.pkt.filter(q => Math.abs(q.x) <= 3.5 && Math.abs(q.y) <= 3), SK.sx, SK.sy, WK.stil.rampe('heat').farbe(0.75));
        linie(g, [[SK.sx(-3.5), SK.sy(-3.5 * D.I)], [SK.sx(3.5), SK.sy(3.5 * D.I)]], F.hervorhebung || '#d95f02', 2.5);
        marke(g, T, `Moran's I = ${z(D.I, 2)}`, PL + 8, PT + 18, F.hervorhebung || '#d95f02');
        if (S.wahl) { const q = D.pkt.find(p => p.id === S.wahl); if (q) { g.strokeStyle = T.fg; g.lineWidth = 2.5; g.beginPath(); g.arc(SK.sx(q.x), SK.sy(q.y), 8, 0, 2 * Math.PI); g.stroke(); } }
        text();
      }
      function text() {
        const k = n => (kw.kennwerte[n] || {}).wert;
        R.info.innerHTML = '';
        absatz(R, `<strong>Moran's I</strong> für ${V[S.v][0].toLowerCase() === 'temperatur' ? 'die Temperatur' : 'die ' + V[S.v][0]} über ${z(D.n, 0)} aktive Kanten, je acht nächste Nachbarn: <strong>${z(D.I, 3)}</strong>. ${S.lage === 'zufall' ? 'Mit zufällig vertauschten Werten liegt es nahe null.' : abgleich(kw, V[S.v][1], 3) + '.'}`);
        einordnung(R, { ...SKALA.moran, wertText: 'I = ' }, D.I, S.lage === 'zufall'
          ? 'Ohne räumliche Ordnung verschwindet die Klumpung. So sähen unabhängige Beobachtungen aus.'
          : 'Benachbarte Kanten ähneln sich. Für Umfelddaten ist das normal und kein Fehler der Daten. Für die Statistik ist es eine Grenze, denn p-Werte und Intervalle fallen zu optimistisch aus. Die Absicherung stützt sich deshalb auf Effektstärken.');
        absatz(R, 'Jeder Punkt ist eine Kante: waagerecht ihr eigener Wert, senkrecht das Mittel ihrer acht nächsten Nachbarn. Die Steigung der Linie ist Moran’s I. Liegen die Punkte von links unten nach rechts oben, ähneln sich Nachbarn. Dann sind die Kanten keine unabhängigen Beobachtungen.', 'klein');
        absatz(R, `Aus dem Notebook: Auf dem Temperaturraster beträgt Moran's I ${z(k("Moran's I LST-Raster (Queen)"), 3)}. Die 2,36 Millionen Pixel entsprechen deshalb nur rund ${z(k('effektives n Pixel-Temp~TCD'), 0)} unabhängigen Beobachtungen. Die geographisch gewichtete Regression mit ${z(k('GWR Bandbreite (Nachbarn)'), 0)} Nachbarn erklärt örtlich im Median ${z(k('GWR lokales R2 Median') * 100, 0)} Prozent. Das räumliche Lag-Modell ergibt ρ = ${z(k('Spatial Lag rho'), 2)}, das räumliche Fehlermodell λ = ${z(k('Spatial Error lambda'), 2)}.`, 'klein');
        einordnung(R, { ...SKALA.r2, name: 'örtliches Bestimmtheitsmaß der geographisch gewichteten Regression, Median', wertText: 'R² = ' }, k('GWR lokales R2 Median'),
          `Örtlich erklären Baumbedeckung und Versiegelung meist den größten Teil der Temperatur. Die Spanne von 11 bis 98 Prozent zeigt aber, dass die Wirkung nicht überall gleich stark ist. Die örtlichen Gewichte liegen im Median bei ${z(k('GWR beta TCD Median'), 2)} für die Baumbedeckung und ${z(k('GWR beta IMD Median'), 2)} für die Versiegelung. Sie zeigen in dieselbe Richtung wie das Modell aus Schritt 35, das globale Ergebnis ist also kein Mittel aus gegenläufigen örtlichen Effekten.`);
      }
      lw.c.addEventListener('click', ev => { const q = treffer(lw, ev, D.pkt, SK.sx, SK.sy); if (!q) return; S.wahl = q.id; zeichnen(); kanteWaehlen(ctx, q.id, { variable: S.v }); });
      neu(); X.beiThema(lw.c, zeichnen);
    },

    // 38 Permutationstest ---------------------------------------------------------------------------
    permutation(R, ctx) {
      const F = X.farben();
      const S = { raum: 'aktiv', fluss: 'voll', sim: [] };
      const raum = X.gruppe([['aktiv', '4.212 aktive Kanten', 'Nur aktive Kanten können hoch belastet sein'], ['alle', 'alle 72.238 Kanten', 'So hat die ursprüngliche Auswertung gemischt']], k => { S.raum = k; S.sim = []; laufen(1000); });
      const fluss = X.gruppe([['voll', 'Flusshochwasser voll'], ['bf', 'brückenfrei wie in der Arbeit']], k => { S.fluss = k; S.sim = []; laufen(1000); });
      const mehr = X.knopf('+ 1.000 Durchläufe', 'Weitere Zufallsverteilungen würfeln', () => laufen(1000));
      raum.setzen(S.raum); fluss.setzen(S.fluss);
      R.leiste.append(U.el('span', { class: 'klein' }, 'Gemischt über '), raum.el);
      R.zweite.append(fluss.el, U.el('span', { class: 'sb-luecke' }), mehr);
      const lw = flaeche(R);
      let D = null;
      function laufen(n) {
        const fs = ['hoch_pluvial', S.fluss === 'bf' ? 'hoch_fluvial_bf' : 'hoch_fluvial', 'hoch_heat'];
        const menge = WK.daten.features.filter(fe => S.raum === 'alle' || aktiv(fe.properties));
        const N = menge.length, k = fs.map(f => menge.filter(fe => fe.properties[f] === 1).length);
        const beob = menge.filter(fe => fs.reduce((s, f) => s + (fe.properties[f] === 1 ? 1 : 0), 0) >= 2).length;
        const perm = new Int32Array(N); for (let i = 0; i < N; i++) perm[i] = i;
        const zaehl = new Uint8Array(N);
        for (let r = 0; r < n; r++) {
          const benutzt = [];
          for (const kk of k) {
            for (let i = 0; i < kk; i++) { const j = i + ((Math.random() * (N - i)) | 0); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; zaehl[perm[i]]++; benutzt.push(perm[i]); }
          }
          let mehrfach = 0; for (const b of benutzt) { if (zaehl[b] >= 2) { mehrfach++; zaehl[b] = 0; } }
          for (const b of benutzt) zaehl[b] = 0;
          S.sim.push(mehrfach);
        }
        D = { N, k, beob };
        zeichnen();
      }
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g, sim = S.sim, max = Math.max(D.beob, ...sim) + 5;
        const zaehl = new Array(max + 1).fill(0); for (const v of sim) zaehl[v]++;
        const ym = Math.max(...zaehl) * 1.1;
        const { sx, sy } = achsen(lw, T, { x: [0, max], y: [0, ym], xText: 'Kanten mit mindestens zwei Gefahren im obersten Dezil', yText: 'Zahl der Durchläufe' });
        const bw = Math.max(1, PW / (max + 1)); g.fillStyle = WK.stil.rampe('importance').farbe(0.55);
        zaehl.forEach((c, v) => { if (c) g.fillRect(sx(v) - bw / 2, sy(c), Math.max(1, bw - 1), PT + PH - sy(c)); });
        linie(g, [[sx(D.beob), PT], [sx(D.beob), PT + PH]], F.hervorhebung || '#d95f02', 3);
        marke(g, T, `beobachtet ${D.beob}`, sx(D.beob) - 6, PT + 16, F.hervorhebung || '#d95f02', 'right');
        text();
      }
      function text() {
        const sim = S.sim, m = mittel(sim), sd = Math.sqrt(mittel(sim.map(v => (v - m) * (v - m)))), mx = Math.max(...sim), ge = sim.filter(v => v >= D.beob).length;
        R.info.innerHTML = '';
        absatz(R, `<strong>${z(sim.length, 0)} Zufallsverteilungen</strong> über ${z(D.N, 0)} Kanten, je Gefahr ${D.k.map(v => z(v, 0)).join(', ')} hoch belastete Kanten wie beobachtet. Erwartung <strong>${z(m, 1)}</strong> mit Standardabweichung ${z(sd, 1)}, höchstens ${z(mx, 0)}. Beobachtet sind <strong>${D.beob}</strong>, das ${z(D.beob / m, 1)}-Fache. ${ge ? `${ge} Durchläufe erreichten diesen Wert.` : `Kein Durchlauf erreichte ihn, p ≤ ${z(1 / (sim.length + 1), 4)}.`}`);
        einordnung(R, { ...SKALA.abstand, wertText: 'Abstand ' }, (D.beob - m) / (sd || 1), S.raum === 'alle'
          ? 'Gegen diese Erwartung wirkt die Häufung übertrieben groß, weil die Zufallserwartung über Kanten ohne Index gebildet ist. Der Wert liegt weit außerhalb der Skala.'
          : `Beobachtet ist das ${z(D.beob / m, 1)}-Fache der Erwartung. Die Häufung ist damit klar überzufällig. Gekoppelte Gefahren belegt sie trotzdem nicht, denn die gemeinsame Verbindungsbedeutung erzeugt einen Teil davon.`);
        absatz(R, S.raum === 'alle'
          ? 'So hat die ursprüngliche Auswertung gerechnet. Die hoch belasteten Kanten landen dabei auch auf Kanten ohne Verbindungsbedeutung, die gar keinen Index haben. Die Zufallserwartung fällt dadurch viel zu klein aus.'
          : 'Gemischt wird nur über die aktiven Kanten, denn nur sie tragen einen Index. Die Säulen zeigen, wie oft eine Zahl mehrfach belasteter Kanten im Zufall vorkam. Die Linie liegt weit rechts davon, die Häufung ist also überzufällig. Ein Teil davon geht auf die Verbindungsbedeutung zurück, die in allen drei Indizes steckt.', 'klein');
      }
      laufen(1000); X.beiThema(lw.c, zeichnen);
    },

    // 39 Konkordanz der Varianten und Pufferweiten ---------------------------------------------------
    konkordanz(R, ctx, kw) {
      const F = X.farben();
      const VAR = { vi_pct_heat_v2: 'Aufschlag Betonbelag', vi_pct_heat_v3: 'Aufschlag fehlende Beschattung', vi_pct_heat_v4: 'beide Aufschläge' };
      const S = { v: 'vi_pct_heat_v3', wahl: null };
      const wahl = X.gruppe(Object.entries(VAR).map(([k, t]) => [k, t]), k => { S.v = k; S.wahl = null; neu(); });
      wahl.setzen(S.v); R.leiste.append(U.el('span', { class: 'klein' }, 'Basis gegen '), wahl.el);
      const lw = flaeche(R, 'stat-klick');
      const zz = zeilen(aktiv, 'vi_pct_heat', 'vi_pct_heat_v2', 'vi_pct_heat_v3', 'vi_pct_heat_v4');
      const ids = zz.map(r => r.id);
      // Kendall's W ueber die vier Varianten
      const rgs = ['vi_pct_heat', 'vi_pct_heat_v2', 'vi_pct_heat_v3', 'vi_pct_heat_v4'].map(s => raenge(zz.map(r => r[s])));
      const n = zz.length, kV = 4, Rj = zz.map((_, i) => rgs.reduce((s, r) => s + r[i], 0)), mR = mittel(Rj);
      const W = 12 * Rj.reduce((s, r) => s + (r - mR) * (r - mR), 0) / (kV * kV * (n * n * n - n));
      const topB = topSet(zz.map(r => r.vi_pct_heat), ids, 25);
      let D = null, SK = null;
      function neu() {
        const topV = topSet(zz.map(r => r[S.v]), ids, 25), gem = [...topB].filter(i => topV.has(i)).length;
        D = { topV, gem, jac: gem / (50 - gem), rho: spearman(zz.map(r => r.vi_pct_heat), zz.map(r => r[S.v])), pkt: zz.map(r => ({ id: r.id, x: r.vi_pct_heat, y: r[S.v] })) };
        zeichnen();
      }
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g, hv = F.hervorhebung || '#d95f02';
        SK = achsen(lw, T, { x: [0, 1], y: [0, 1], xText: 'Thermischer Index, Basis', yText: 'Index der Variante' });
        linie(g, [[SK.sx(0), SK.sy(0)], [SK.sx(1), SK.sy(1)]], T.fg2, 1, [4, 4]);
        punkte(g, D.pkt.filter(q => !topB.has(q.id) && !D.topV.has(q.id)), SK.sx, SK.sy, WK.stil.rampe('importance').farbe(0.45), 1.8);
        for (const q of D.pkt) {
          const b = topB.has(q.id), v = D.topV.has(q.id); if (!b && !v) continue;
          g.fillStyle = b && v ? hv : b ? (F.fest || '#1b9e77') : (F.umweg || '#7570b3'); g.beginPath(); g.arc(SK.sx(q.x), SK.sy(q.y), 4, 0, 2 * Math.PI); g.fill();
        }
        if (S.wahl) { const q = D.pkt.find(p => p.id === S.wahl); if (q) { g.strokeStyle = T.fg; g.lineWidth = 2.5; g.beginPath(); g.arc(SK.sx(q.x), SK.sy(q.y), 8, 0, 2 * Math.PI); g.stroke(); } }
        text();
      }
      function text() {
        const k = n => (kw.kennwerte[n] || {}).wert;
        R.info.innerHTML = '';
        absatz(R, `<strong>${VAR[S.v]}</strong> gegen die Basis: Spearman ρ = ${z(D.rho, 3)}. Von den Top 25 sind <strong>${D.gem}</strong> gemeinsam, Jaccard-Index ${z(D.jac, 3)}. ${abgleich(kw, 'Top-25 Jaccard vi_pct_heat vs ' + S.v.replace('vi_pct_heat_', 'vi_pct_heat_'), 3)}.`);
        einordnung(R, { ...SKALA.jaccard, wertText: 'Jaccard ' }, D.jac, 'Die Spitzengruppe bleibt fast dieselbe. Nur an der Grenze der Top 25 tauschen einzelne Kanten. Deshalb stützt sich die Arbeit auf den Robustheitskern und nicht auf eine einzelne Liste.');
        R.info.appendChild(U.el('p', { class: 'klein', html: `<span style="color:${F.hervorhebung}">●</span> in beiden Top 25 <span style="color:${F.fest}">●</span> nur in der Basis <span style="color:${F.umweg}">●</span> nur in der Variante. Punkte auf der gestrichelten Linie haben in beiden Fassungen denselben Wert. Die Aufschläge heben einzelne Kanten an, die Gesamtreihenfolge bleibt fast gleich.` }));
        absatz(R, `<strong>Kendall's W</strong> über alle vier Varianten: <strong>${z(W, 3)}</strong>, eins hieße identische Reihenfolge. ${abgleich(kw, "Kendall's W (Suszept.-Varianten)", 3)}, Intraklassen-Korrelation ${z(k('ICC(2,1) Suszept.-Varianten'), 3)}.`);
        einordnung(R, { ...SKALA.konkordanzW, wertText: 'W = ' }, W, 'Die Varianten ordnen die Kanten praktisch gleich. Die Aufschläge für Betonbelag und fehlende Beschattung verschieben die Rangfolge kaum, das Ergebnis hängt also nicht an diesen Setzungen.');
        absatz(R, `<strong>Pufferweiten</strong>, Rangkorrelation der Komposittemperatur gegen 50 m, Kendall's W über alle sechs Weiten ${z(k("Kendall's W (Pufferbreiten)"), 3)}:`);
        R.info.appendChild(balken(kw.puffer.filter(p => p.m !== 50).map(p => ({ text: `${p.m} m`, wert: p.rho })), 1, WK.stil.rampe('heat').farbe(0.7), 3));
      }
      lw.c.addEventListener('click', ev => { const q = treffer(lw, ev, D.pkt, SK.sx, SK.sy); if (!q) return; S.wahl = q.id; zeichnen(); kanteWaehlen(ctx, q.id, { variable: S.v }); });
      neu(); X.beiThema(lw.c, zeichnen);
    },

    // 40 Fehlermasse gegen ECOSTRESS ---------------------------------------------------------------
    fehler(R, ctx, kw) {
      const F = X.farben();
      const S = { mass: 'versatz' };
      const wahl = X.gruppe([['versatz', 'mittlerer Versatz'], ['fehler', 'RMSE und MAE'], ['gleichlauf', 'r und Konkordanz']], k => { S.mass = k; zeichnen(); });
      wahl.setzen(S.mass); R.leiste.appendChild(wahl.el);
      const lw = flaeche(R);
      const E = kw.ecostress;
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g, hv = F.hervorhebung || '#d95f02', zweit = F.umweg || '#7570b3';
        const ber = S.mass === 'versatz' ? [-10, 5] : S.mass === 'fehler' ? [0, 10] : [0, 1];
        g.fillStyle = T.bg; g.fillRect(0, 0, B, H);
        const L2 = 150, sx = v => L2 + (v - ber[0]) / (ber[1] - ber[0]) * (B - L2 - PR), zh = (H - PT - PB) / E.length;
        const t = teilung(ber[0], ber[1], 5);
        g.strokeStyle = T.bg3; g.lineWidth = 1; g.fillStyle = T.fg2; g.font = `11px ${T.schrift}`; g.textAlign = 'center';
        for (const v of t.werte) { g.beginPath(); g.moveTo(sx(v), PT); g.lineTo(sx(v), H - PB); g.stroke(); g.fillText(z(v, t.stellen), sx(v), H - PB + 14); }
        g.fillStyle = T.fg; g.font = `12px ${T.schrift}`;
        g.fillText(S.mass === 'versatz' ? 'ECOSTRESS minus Landsat [K]' : S.mass === 'fehler' ? 'Abweichung [K]' : 'Übereinstimmung', L2 + (B - L2 - PR) / 2, H - 6);
        E.forEach((e, i) => {
          const y = PT + i * zh + zh / 2;
          g.fillStyle = T.fg; g.font = `12px ${T.schrift}`; g.textAlign = 'right'; g.fillText(`${e.name} (${e.tage} T.)`, L2 - 8, y + 4);
          if (S.mass === 'versatz') {
            g.fillStyle = e.bias >= 0 ? hv : (F.fest || '#1b9e77'); const x0 = sx(0), x1 = sx(e.bias);
            g.fillRect(Math.min(x0, x1), y - zh * 0.28, Math.abs(x1 - x0), zh * 0.56);
          } else {
            const [a, b] = S.mass === 'fehler' ? [e.rmse, e.mae] : [e.r, e.ccc];
            linie(g, [[sx(Math.min(a, b)), y], [sx(Math.max(a, b)), y]], T.fg2, 2);
            g.fillStyle = hv; g.beginPath(); g.arc(sx(a), y, 6, 0, 2 * Math.PI); g.fill();
            g.fillStyle = zweit; g.beginPath(); g.arc(sx(b), y, 6, 0, 2 * Math.PI); g.fill();
          }
        });
        if (S.mass === 'versatz') linie(g, [[sx(0), PT], [sx(0), H - PB]], T.fg, 1.5);
        text();
      }
      function text() {
        const a = E.find(e => e.id === 'eco_alle') || E[0], hv = F.hervorhebung, zw = F.umweg;
        R.info.innerHTML = '';
        if (S.mass === 'versatz') absatz(R, `<strong>Mittlerer Versatz</strong>: Das Komposit aller Aufnahmen ist ${z(a.bias, 1)} K wärmer als Landsat. Die Aufnahmen am Nachmittag liegen darüber, die am Vormittag weit darunter. Der Versatz folgt also der Uhrzeit der Aufnahme, Landsat überfliegt den Landkreis am Vormittag.`);
        else if (S.mass === 'fehler') absatz(R, `<span style="color:${hv}">●</span> <strong>RMSE</strong>, die Wurzel der mittleren quadratischen Abweichung, gewichtet große Abweichungen stärker. <span style="color:${zw}">●</span> <strong>MAE</strong>, der mittlere absolute Fehler, zählt alle gleich. Liegen beide weit auseinander, prägen einzelne große Abweichungen das Bild. Beim Komposit aller Aufnahmen sind es ${z(a.rmse, 2)} und ${z(a.mae, 2)} K.`);
        else absatz(R, `<span style="color:${hv}">●</span> <strong>r</strong> misst den Gleichlauf der Kanten, <span style="color:${zw}">●</span> die <strong>Konkordanz nach Lin</strong> zusätzlich die Nähe zur Linie gleicher Werte. Sie liegt immer unter r, weil sie den Versatz mitbewertet. Für die Rangfolge der Kanten zählt der Gleichlauf, für absolute Temperaturen die Konkordanz.`);
        if (S.mass === 'versatz') einordnung(R, { ...SKALA.kelvin, name: 'mittlerer Versatz, Komposit aller Aufnahmen', wertText: 'Versatz ' }, a.bias, 'Absolut weichen die beiden Sensoren deutlich voneinander ab. Für die Arbeit ist das tragbar, weil sie nur die Rangfolge der Kanten nutzt und keine Gradzahlen.');
        else if (S.mass === 'fehler') einordnung(R, { ...SKALA.kelvin, name: 'RMSE, Komposit aller Aufnahmen', wertText: 'RMSE ' }, a.rmse, `Die typische Abweichung ist etwa so groß wie der Interquartilsabstand aller Kantentemperaturen von ${z((kw.kennwerte['lst_p90_mean: IQR'] || {}).wert, 1)} K. Als absolute Temperatur taugt die Komposittemperatur deshalb nicht, als Maß für die Rangfolge schon.`);
        else {
          einordnung(R, { ...SKALA.staerke, name: 'Gleichlauf r, Komposit aller Aufnahmen', wertText: 'r = ' }, a.r, 'Beide Sensoren ordnen die Kanten ähnlich ein. Das ist die Ebene, auf der die Arbeit die Komposittemperatur nutzt.');
          einordnung(R, { ...SKALA.ccc, wertText: 'Konkordanz ' }, a.ccc, 'Als Ersatz für eine Messung des anderen Sensors taugen die Werte nicht. Das erwartet man bei verschiedenen Überflugzeiten, und es ist der Grund, warum die Arbeit nur Ränge verwendet.');
        }
        absatz(R, `Die Werte stammen aus dem Notebook, je Kante gerechnet über ${z(a.n, 0)} aktive Kanten. Gegenprobe mit dem Deutschen Wetterdienst: Die mittlere Zahl heißer Tage von 2016 bis 2025 hängt über ${z(kw.kennwerte['DWD hot_days ~ LST (Spearman)'].n, 0)} Kanten nur mit ρ = ${z(kw.kennwerte['DWD hot_days ~ LST (Spearman)'].wert, 2)} mit der Komposittemperatur zusammen. Das Klima der Luft unterscheidet die Kanten kaum, das Muster der Oberfläche schon.`, 'klein');
        const kk = X.kartenKnopf(ctx, { preset: 'lst', ebenen: ['hot_days'] }, 'Komposittemperatur und heiße Tage'); if (kk) R.info.appendChild(U.el('div', { class: 'sb-info-kopf' }, kk));
      }
      zeichnen(); X.beiThema(lw.c, zeichnen);
    },

    // 41 Monte-Carlo --------------------------------------------------------------------------------
    montecarlo(R, ctx, kw) {
      const F = X.farben();
      const zz = zeilen(aktiv, 'lst_p90_mean', 'imp_pct'), n = zz.length, ids = zz.map(r => r.id);
      const lst = Float64Array.from(zz.map(r => r.lst_p90_mean)), imp = Float64Array.from(zz.map(r => r.imp_pct));
      function index(t) { const r = raenge(t), v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = r[i] / n * imp[i]; return v; }
      const basis = topSet(index(lst), ids, 50);
      const S = { sigma: 1, laeufe: 200, ergebnis: new Map() };
      const sig = X.regler('Unsicherheit σ', { min: 0.25, max: 5, step: 0.25, wert: 1, format: v => z(v, 2) + ' K' }, v => { S.sigma = v; rechnen(); });
      R.leiste.appendChild(sig.el);
      R.zweite.appendChild(U.el('span', { class: 'klein' }, 'Je Stufe 200 Durchläufe. Den Regler verschieben rechnet neu.'));
      const lw = flaeche(R);
      function rechnen() {
        if (!S.ergebnis.has(S.sigma)) {
          const t = new Float64Array(n), ue = [];
          for (let l = 0; l < S.laeufe; l++) {
            for (let i = 0; i < n; i++) t[i] = lst[i] + S.sigma * zufall();
            const top = topSet(index(t), ids, 50); let g = 0; for (const id of top) if (basis.has(id)) g++;
            ue.push(g / 50);
          }
          const s = sortiert(ue); S.ergebnis.set(S.sigma, { m: mittel(ue), lo: quantil(s, 0.025), hi: quantil(s, 0.975) });
        }
        zeichnen();
      }
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g, hv = F.hervorhebung || '#d95f02';
        const { sx, sy } = achsen(lw, T, { x: [0, 5], y: [0, 1], xText: 'Angenommene Messunsicherheit σ [K]', yText: 'Anteil der Top 50, der bleibt' });
        const iqr = (kw.kennwerte['lst_p90_mean: IQR'] || {}).wert, eco = (kw.ecostress.find(e => e.id === 'eco_tag_pm0_zeitnah') || {}).rmse;
        if (iqr) { linie(g, [[sx(iqr), PT], [sx(iqr), PT + PH]], T.fg2, 1, [4, 4]); marke(g, T, 'IQR Temperatur', sx(iqr) + 4, PT + PH - 8, T.fg2); }
        if (eco) { linie(g, [[sx(eco), PT], [sx(eco), PT + PH]], T.fg2, 1, [4, 4]); const rechts = sx(eco) + 80 > B - PR; marke(g, T, 'ECOSTRESS', sx(eco) + (rechts ? -4 : 4), PT + 16, T.fg2, rechts ? 'right' : 'left'); }
        // Notebook-Werte grau mit Intervall
        for (const p of kw.montecarlo) {
          if (p.ci) linie(g, [[sx(p.sigma), sy(p.ci[0])], [sx(p.sigma), sy(p.ci[1])]], T.fg2, 2);
          g.fillStyle = T.fg2; g.fillRect(sx(p.sigma) - 5, sy(p.wert) - 5, 10, 10);
        }
        // live gerechnete Stufen
        const live = [...S.ergebnis.entries()].sort((a, b) => a[0] - b[0]);
        linie(g, live.map(([s, e]) => [sx(s), sy(e.m)]), hv, 1.5);
        for (const [s, e] of live) {
          linie(g, [[sx(s), sy(e.lo)], [sx(s), sy(e.hi)]], hv, 1.5);
          g.fillStyle = hv; g.beginPath(); g.arc(sx(s), sy(e.m), s === S.sigma ? 6 : 4, 0, 2 * Math.PI); g.fill();
        }
        text();
      }
      function text() {
        const e = S.ergebnis.get(S.sigma), hv = F.hervorhebung;
        R.info.innerHTML = '';
        absatz(R, `Bei σ = <strong>${z(S.sigma, 2)} K</strong> bleiben im Mittel <strong>${z(e.m * 100, 0)} Prozent</strong> der 50 höchstbewerteten Kanten an der Spitze, in 95 Prozent der Durchläufe zwischen ${z(e.lo * 100, 0)} und ${z(e.hi * 100, 0)} Prozent.`);
        einordnung(R, { ...SKALA.sigma, wertText: 'σ = ' }, S.sigma, S.sigma <= 1.0001
          ? 'Eine Unsicherheit in dieser Größe ist für Temperaturen aus Satellitendaten üblich.'
          : S.sigma < 3.3 ? 'Eine so große Unsicherheit ist eine vorsichtige Annahme.' : 'Rauschen dieser Größe übersteigt die Unterschiede zwischen den Kanten selbst. Das ist eine bewusst pessimistische Obergrenze.');
        einordnung(R, { ...SKALA.ueberlappung, wertText: 'Anteil ' }, e.m, q => (q.ton === 'gut' ? 'Die Spitzengruppe bleibt zum größten Teil erhalten. ' : q.ton === 'mittel' ? 'Ein spürbarer Teil der Spitze tauscht. ' : 'Die Liste zerfällt weitgehend, was bei dieser Annahme erwartbar ist. ') + 'Betroffen ist vor allem die harte Grenze bei Platz 50, deshalb berichtet die Arbeit die Spitze als oberstes Dezil und als Robustheitskern.');
        R.info.appendChild(U.el('p', { class: 'klein', html: `Jeder Durchlauf addiert auf die Komposittemperatur aller ${z(n, 0)} aktiven Kanten ein zufälliges Rauschen, bildet Rang und Index neu und zählt die Kanten, die in den Top 50 bleiben. <span style="color:${hv}">●</span> live gerechnet, ■ grau die Werte des Notebooks mit je 500 Durchläufen. Die gestrichelten Linien markieren den Interquartilsabstand aller Kantentemperaturen und die Abweichung zwischen Landsat und dem zeitnahen ECOSTRESS-Komposit. Rauschen in dieser Größe ist eine pessimistische Annahme.` }));
      }
      rechnen(); X.beiThema(lw.c, zeichnen);
    },

    // 42 Schwellen ----------------------------------------------------------------------------------
    schwellen(R, ctx, kw) {
      const F = X.farben();
      const S = { p: 0.9, fluss: 'voll' };
      const reg = X.regler('Schwelle', { min: 80, max: 98, step: 1, wert: 90, format: v => v + '. Perzentil' }, v => { S.p = v / 100; zeichnen(); });
      const fluss = X.gruppe([['voll', 'Flusshochwasser voll'], ['bf', 'brückenfrei']], k => { S.fluss = k; rechnen(); });
      fluss.setzen(S.fluss);
      R.leiste.appendChild(reg.el); R.zweite.appendChild(fluss.el);
      const lw = flaeche(R);
      const idx = { pl: zeilen(null, 'vi_pct'), he: zeilen(null, 'vi_pct_heat') };
      const AKTIV_N = WK.daten.features.filter(fe => aktiv(fe.properties)).length;
      let D = null;
      function rechnen() {
        const fl = zeilen(null, S.fluss === 'bf' ? 'vi_pct_fluvial' : 'vi_pct_fluvial_voll');
        const mengen = [[idx.pl, 'vi_pct'], [fl, S.fluss === 'bf' ? 'vi_pct_fluvial' : 'vi_pct_fluvial_voll'], [idx.he, 'vi_pct_heat']];
        const kurve = [];
        for (let p = 80; p <= 98; p++) {
          const zaehl = new Map(), je = [];
          for (const [m, s] of mengen) {
            const thr = quantil(sortiert(m.map(r => r[s])), p / 100); let c = 0;
            for (const r of m) if (r[s] >= thr) { zaehl.set(r.id, (zaehl.get(r.id) || 0) + 1); c++; }
            je.push(c);
          }
          let n2 = 0; for (const v of zaehl.values()) if (v >= 2) n2++;
          kurve.push({ p, n: n2, je });
        }
        D = { kurve };
        zeichnen();
      }
      function zeichnen() {
        const T = X.textFarben(R.wrap), g = lw.g, hv = F.hervorhebung || '#d95f02', ym = Math.max(...D.kurve.map(k => k.n), ...kw.schwellen.map(s => s.n)) * 1.1;
        const { sx, sy } = achsen(lw, T, { x: [80, 98], y: [0, ym], xText: 'Schwelle des obersten Bereichs, Perzentil', yText: 'Mehrfach belastete Kanten' });
        linie(g, [[sx(90), PT], [sx(90), PT + PH]], T.fg2, 1, [4, 4]); marke(g, T, 'oberstes Dezil der Arbeit', sx(90) + 4, PT + 16, T.fg2);
        linie(g, D.kurve.map(k => [sx(k.p), sy(k.n)]), hv, 2);
        for (const s of kw.schwellen) { g.fillStyle = T.fg2; g.fillRect(sx(s.p) - 5, sy(s.n) - 5, 10, 10); }
        const akt = D.kurve.find(k => k.p === Math.round(S.p * 100));
        g.fillStyle = hv; g.beginPath(); g.arc(sx(akt.p), sy(akt.n), 6, 0, 2 * Math.PI); g.fill();
        marke(g, T, String(akt.n), sx(akt.p) + 8, sy(akt.n) - 6, hv);
        text(akt);
      }
      function text(akt) {
        R.info.innerHTML = '';
        absatz(R, `Ab dem <strong>${akt.p}. Perzentil</strong> zählen je Gefahr ${akt.je.map(v => z(v, 0)).join(', ')} Kanten als hoch belastet. <strong>${z(akt.n, 0)} Kanten</strong> sind es in mindestens zwei Gefahren zugleich.`);
        einordnung(R, { ...SKALA.anteilAktiv, wertText: 'Anteil ' }, akt.n / AKTIV_N, q => (q.ton === 'gut' ? 'Auch bei dieser Schwelle bleibt eine kleine, klar abgegrenzte Menge. Die Aussage hängt also nicht an der Wahl des obersten Dezils.' : 'Bei dieser großzügigen Schwelle wächst die Menge deutlich. Für eine Priorisierung wäre sie weniger scharf.'));
        R.info.appendChild(U.el('p', { class: 'klein', html: `Die Linie ist live aus den Indizes der Karte gerechnet, ■ grau die drei Werte des Notebooks. Die Zahl hängt stark an der Schwelle, die Aussage weniger. Die Arbeit zählt das Flusshochwasser brückenfrei und kommt beim obersten Dezil auf 106 Kanten.` }));
        const kk = X.kartenKnopf(ctx, { preset: 'belastungsprofil' }, 'Belastungsprofil der Arbeit'); if (kk) R.info.appendChild(U.el('div', { class: 'sb-info-kopf' }, kk));
      }
      rechnen(); X.beiThema(lw.c, zeichnen);
    },
  };
})();
