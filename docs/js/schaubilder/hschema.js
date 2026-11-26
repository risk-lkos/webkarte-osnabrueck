/* Schaubild "hschema": Gefaehrdungsstufen H1 bis H6 aus Tiefe und Fliessgeschwindigkeit.
   pluvial  Ebene aus Geschwindigkeit und Tiefe mit den Stufenflaechen, jede Kante als Punkt an ihrem Stuetzpunkt mit
            dem groessten Produkt aus Tiefe und Geschwindigkeit. Klick auf eine Flaeche zeigt Schwellen und Kantenzahl
            und stellt die Karte auf diese Stufe ein.
   fluvial  Zuordnung der fuenf Tiefenklassen der Gefahrenkarten zu den Stufen ueber die Klassenobergrenze.
   Stufen, Schwellen und Texte aus data/handbuch/schaubilder/hschema.json, Farben wie in der Karte. */
(() => {
  const X = WK.sbx, U = WK.util;

  WK.schaubild.typ('hschema', (spec, ctx) => {
    const R = X.rahmen('hschema');
    X.laden(spec.quelle || 'hschema', R, d => X.mitDaten(R, () => aufbauen(R, d, spec || {}, ctx)));
    return R.wrap;
  });

  function aufbauen(R, d, spec, ctx) {
    const S = { modus: spec.modus === 'fluvial' ? 'fluvial' : 'pluvial', detail: false, wahl: null, maus: null };
    const stufen = d.stufen, ids = stufen.map(s => s.id);
    const metaP = WK.daten.variable('hazard_klasse') || { werte: ids }, metaF = WK.daten.variable('h_klasse_fl') || { werte: ids.slice(1) };
    const farbe = WK.stil.kategorieFarben('hazard_klasse', metaP.werte);
    const farbeF = WK.stil.kategorieFarben('h_klasse_fl', metaF.werte);
    const stufe = (dd, v) => { const dv = dd * v; for (const s of stufen) { if (s.d === undefined) return s.id; if (dv <= s.dv + 1e-12 && dd <= s.d + 1e-12 && v <= s.v + 1e-12) return s.id; } return ids[ids.length - 1]; };
    const fmt = (v, n) => X.zahl(v, n === undefined ? 1 : n);

    const modi = X.gruppe([['pluvial', 'Starkregen', 'Tiefe und Geschwindigkeit'], ['fluvial', 'Flusshochwasser', 'nur Tiefe, stehendes Wasser']], m => { S.modus = m; S.wahl = null; zweite(); zeichnen(); });
    modi.setzen(S.modus); R.leiste.appendChild(modi.el);
    function zweite() {
      R.zweite.innerHTML = '';
      if (S.modus === 'pluvial') {
        const det = X.gruppe([['voll', 'bis 5 m', 'ganzer Bereich'], ['detail', 'bis 2,5 m', 'Ausschnitt der unteren Stufen']], v => { S.detail = v === 'detail'; zeichnen(); });
        det.setzen(S.detail ? 'detail' : 'voll'); R.zweite.appendChild(det.el);
      }
      const chips = U.el('span', { class: 'hb-chips hs-chips' });
      for (const id of (S.modus === 'pluvial' ? ids : d.fluvial.klassen.map(k => k.stufe))) {
        const b = U.el('button', { type: 'button', title: (stufen.find(s => s.id === id) || {}).text || '', onclick: () => waehlen(id, true) }, U.el('span', { class: 'hs-farbe', style: { background: (S.modus === 'pluvial' ? farbe : farbeF)[id] } }), id);
        chips.appendChild(b);
      }
      R.zweite.appendChild(chips);
    }
    zweite();

    // Kantenpunkte (Starkregen) und Zaehlungen
    const punkte = [], zahl = {}, zahlAktiv = {}, zahlF = {}, zahlFAktiv = {};
    for (const fe of WK.daten.features) {
      const p = fe.properties, h = p.hazard_klasse;
      if (typeof h === 'string' && h[0] === 'H') {
        zahl[h] = (zahl[h] || 0) + 1; if (p.importance_s > 0) zahlAktiv[h] = (zahlAktiv[h] || 0) + 1;
        if (typeof p.d_at === 'number' && typeof p.v_at === 'number') punkte.push([p.v_at, p.d_at]);
      }
      const hf = p.h_klasse_fl;
      if (typeof hf === 'string') { zahlF[hf] = (zahlF[hf] || 0) + 1; if (p.importance_s > 0) zahlFAktiv[hf] = (zahlFAktiv[hf] || 0) + 1; }
    }

    const B = 440, H = 400, L = 50, O = 12, P = 340;
    const lw = X.leinwand(B, H); lw.c.classList.add('hs-leinwand');
    const svgF = X.s('svg', { viewBox: '0 0 640 330', class: 'sb-svg sbx-svg hs-fluvial', role: 'img', 'aria-label': 'Fluviale Klassenzuordnung' });
    const status = U.el('div', { class: 'klein hs-status' });
    R.buehne.appendChild(lw.c); R.buehne.appendChild(svgF); R.buehne.appendChild(status);
    const ach = () => S.detail ? { v: d.achsen.v_detail, d: d.achsen.d_detail } : { v: d.achsen.v_max, d: d.achsen.d_max };
    const sx = v => L + v / ach().v * P, sy = dd => O + (1 - dd / ach().d) * P;

    // Flaechen, Punkte und Achsen einmal in eine Zwischenleinwand, die Mausmarke darueber
    function zeichnenP() {
      lw.c.style.display = ''; svgF.style.display = 'none';
      const T = X.textFarben(R.wrap), dpr = lw.c.width / B, key = `${S.detail}|${S.wahl}|${T.bg}|${T.fg}`;
      if (!S.cache || S.cache.key !== key) {
        const oc = document.createElement('canvas'); oc.width = lw.c.width; oc.height = lw.c.height;
        const og = oc.getContext('2d'); og.setTransform(dpr, 0, 0, dpr, 0, 0);
        S.cache = { key, oc, text: flaeche(og, T) };
      }
      const g = lw.g;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, lw.c.width, lw.c.height); g.drawImage(S.cache.oc, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (S.maus) { g.strokeStyle = T.fg; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(sx(S.maus.v), O); g.lineTo(sx(S.maus.v), O + P); g.moveTo(L, sy(S.maus.d)); g.lineTo(L + P, sy(S.maus.d)); g.stroke(); g.setLineDash([]); }
      status.textContent = S.maus ? `Geschwindigkeit ${fmt(S.maus.v, 2)} m/s, Tiefe ${fmt(S.maus.d, 2)} m, Produkt ${fmt(S.maus.v * S.maus.d, 2)} m²/s: ${stufe(S.maus.d, S.maus.v)}` : S.cache.text;
    }
    function flaeche(g, T) {
      const A = ach(), schritt = 2;
      g.fillStyle = T.bg; g.fillRect(0, 0, B, H);
      const schwer = {};
      for (let py = 0; py < P; py += schritt) for (let px = 0; px < P; px += schritt) {
        const v = (px + schritt / 2) / P * A.v, dd = (1 - (py + schritt / 2) / P) * A.d, id = stufe(dd, v);
        g.globalAlpha = S.wahl && S.wahl !== id ? 0.22 : 0.8;
        g.fillStyle = farbe[id]; g.fillRect(L + px, O + py, schritt, schritt);
        const s = schwer[id] || (schwer[id] = [0, 0, 0]); s[0] += px; s[1] += py; s[2]++;
      }
      g.globalAlpha = 1;
      // Punkte der Kanten
      g.fillStyle = T.fg; g.globalAlpha = S.detail ? 0.14 : 0.09;
      let ausserhalb = 0;
      for (const [v, dd] of punkte) { if (v > A.v || dd > A.d) { ausserhalb++; continue; } g.fillRect(sx(v) - 0.6, sy(dd) - 0.6, 1.2, 1.2); }
      g.globalAlpha = 1;
      // Beschriftung der Flaechen
      g.font = `bold 15px ${T.schrift}`; g.textAlign = 'center'; g.fillStyle = T.fg;
      for (const [id, s] of Object.entries(schwer)) if (s[2] > 120) g.fillText(id, L + s[0] / s[2], O + s[1] / s[2] + 5);
      // Achsen
      g.strokeStyle = T.fg2; g.lineWidth = 1; g.strokeRect(L, O, P, P);
      g.font = `11px ${T.schrift}`; g.fillStyle = T.fg2;
      const tv = U.ticks(0, A.v, 5), td = U.ticks(0, A.d, 5);
      g.textAlign = 'center'; for (const t of tv) g.fillText(fmt(t), sx(t), O + P + 14);
      g.textAlign = 'right'; for (const t of td) g.fillText(fmt(t), L - 5, sy(t) + 4);
      g.fillStyle = T.fg; g.font = `12px ${T.schrift}`; g.textAlign = 'center';
      g.fillText('Fließgeschwindigkeit in m/s', L + P / 2, H - 8);
      g.save(); g.translate(13, O + P / 2); g.rotate(-Math.PI / 2); g.fillText('Tiefe in m', 0, 0); g.restore();
      return `${X.zahl(punkte.length, 0)} Kanten als Punkte${ausserhalb ? `, davon ${X.zahl(ausserhalb, 0)} außerhalb des Ausschnitts` : ''}. Mit der Maus über die Fläche fahren zeigt Tiefe, Geschwindigkeit und Stufe.`;
    }
    function zeichnenF() {
      lw.c.style.display = 'none'; svgF.style.display = '';
      svgF.innerHTML = '';
      const y0 = 24, y1 = 296, dmax = 5, yy = dd => y1 - Math.min(dd, dmax) / dmax * (y1 - y0);
      const xa = 150, xb = 430, bw = 90;
      svgF.appendChild(X.s('text', { x: xa + bw / 2, y: 16, 'text-anchor': 'middle', class: 'sbx-label' }, 'Tiefenklassen der Gefahrenkarten'));
      svgF.appendChild(X.s('text', { x: xb + bw / 2, y: 16, 'text-anchor': 'middle', class: 'sbx-label' }, 'Stufen bei stehendem Wasser'));
      for (const t of [0, 0.5, 1, 2, 3, 4, 5]) { svgF.appendChild(X.s('text', { x: xa - 8, y: yy(t) + 4, 'text-anchor': 'end', class: 'sbx-achse' }, `${fmt(t)} m`)); svgF.appendChild(X.s('line', { x1: xa - 4, x2: xb + bw + 4, y1: yy(t), y2: yy(t), class: 'sbx-linie', opacity: 0.15 })); }
      // rechte Saeule: Stufen nach Tiefe bei v = 0
      let unten = 0;
      for (const s of stufen) {
        const oben = s.d === undefined ? dmax : s.d;
        if (oben <= unten) continue;
        const g = X.s('g', { class: 'hs-seg' + (S.wahl && S.wahl !== s.id ? ' blass' : '') });
        g.appendChild(X.s('rect', { x: xb, y: yy(oben), width: bw, height: yy(unten) - yy(oben), fill: (metaF.werte.includes(s.id) ? farbeF : farbe)[s.id], 'fill-opacity': 0.75, stroke: 'var(--bg)' }));
        if (yy(unten) - yy(oben) > 12) g.appendChild(X.s('text', { x: xb + bw / 2, y: (yy(oben) + yy(unten)) / 2 + 5, 'text-anchor': 'middle', class: 'hs-seg-text' }, s.id));
        svgF.appendChild(g); unten = oben;
      }
      // linke Saeule: Datenklassen, Farbe der zugeordneten Stufe, Pfeil zur Obergrenze
      let u2 = 0;
      for (const k of d.fluvial.klassen) {
        const oben = k.bis === null ? dmax : k.bis;
        const g = X.s('g', { class: 'hs-seg klickbar' + (S.wahl && S.wahl !== k.stufe ? ' blass' : ''), tabindex: 0, role: 'button', 'aria-label': `${k.klasse}: ${k.stufe}` });
        g.appendChild(X.s('rect', { x: xa, y: yy(oben), width: bw, height: yy(u2) - yy(oben), fill: farbeF[k.stufe], 'fill-opacity': 0.75, stroke: 'var(--bg)' }));
        const ym = (yy(oben) + yy(u2)) / 2;
        g.appendChild(X.s('text', { x: xa + bw / 2, y: ym + 4, 'text-anchor': 'middle', class: 'hs-seg-text klein' }, `${k.stufe} · ${X.zahl(zahlF[k.stufe] || 0, 0)}`));
        const yz = yy(Math.min(oben, dmax));
        g.appendChild(X.s('path', { d: `M ${xa + bw + 4} ${ym} C ${xa + bw + 80} ${ym} ${xb - 80} ${yz} ${xb - 6} ${yz}`, fill: 'none', stroke: farbeF[k.stufe], 'stroke-width': 2, 'marker-end': 'url(#hs-pfeil)' }));
        g.addEventListener('click', () => waehlen(k.stufe, true));
        svgF.appendChild(g); u2 = oben;
      }
      const defs = X.s('defs'), mk = X.s('marker', { id: 'hs-pfeil', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
      mk.appendChild(X.s('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: 'var(--fg2)' })); defs.appendChild(mk); svgF.insertBefore(defs, svgF.firstChild);
      status.textContent = 'Die Zahl hinter der Stufe ist die Zahl der Kanten mit dieser fluvialen Stufe. Jeder Pfeil führt von der Obergrenze einer Tiefenklasse zur Stufe, in die sie fällt.';
    }
    function zeichnen() { if (S.modus === 'pluvial') zeichnenP(); else zeichnenF(); info(); }
    function info() {
      R.info.innerHTML = '';
      if (!S.wahl) {
        R.info.appendChild(U.el('p', { class: 'hinweis' }, S.modus === 'pluvial' ? (d.hinweis || '') : (d.fluvial.hinweis || 'Eine Tiefenklasse anklicken zeigt ihre Stufe und stellt die Karte auf diese Stufe ein.')));
        R.info.appendChild(U.el('p', { class: 'klein' }, d.quelle || ''));
        return;
      }
      const s = stufen.find(x => x.id === S.wahl) || {};
      const schw = s.d === undefined ? 'Alles oberhalb der Stufe H5.' : `Tiefe bis ${fmt(s.d)} m, Geschwindigkeit bis ${fmt(s.v)} m/s und Produkt aus beiden bis ${fmt(s.dv)} m²/s, sofern keine niedrigere Stufe zutrifft.`;
      const angabe = S.modus === 'pluvial' ? { preset: 'pluvial_hstufen', klassen: [S.wahl] } : { variable: 'h_klasse_fl', klassen: [S.wahl] };
      const kk = X.kartenKnopf(ctx, angabe, 'Nur diese Stufe in der Karte');
      if (kk) R.info.appendChild(U.el('div', { class: 'sb-info-kopf' }, kk));
      R.info.appendChild(U.el('p', { html: `<strong>${S.wahl}</strong>: ${s.text || ''}` }));
      R.info.appendChild(U.el('p', {}, schw));
      const n = S.modus === 'pluvial' ? zahl[S.wahl] || 0 : zahlF[S.wahl] || 0, na = S.modus === 'pluvial' ? zahlAktiv[S.wahl] || 0 : zahlFAktiv[S.wahl] || 0;
      R.info.appendChild(U.el('p', { class: 'klein' }, `${X.zahl(n, 0)} Kanten im Netz tragen ${S.modus === 'pluvial' ? 'bei Starkregen' : 'beim Flusshochwasser'} diese Stufe, ${X.zahl(na, 0)} davon sind aktive Kanten.`));
    }
    function waehlen(id, karte) {
      S.wahl = S.wahl === id ? null : id;
      zeichnen();
      if (S.wahl && karte !== false) X.karte(ctx, S.modus === 'pluvial' ? { preset: 'pluvial_hstufen', klassen: [S.wahl] } : { variable: 'h_klasse_fl', klassen: [S.wahl] });
    }
    lw.c.addEventListener('click', ev => {
      const p = lw.punkt(ev), A = ach();
      if (p.x < L || p.x > L + P || p.y < O || p.y > O + P) { if (S.wahl) waehlen(S.wahl); return; }
      waehlen(stufe((1 - (p.y - O) / P) * A.d, (p.x - L) / P * A.v));
    });
    lw.c.addEventListener('pointermove', ev => {
      const p = lw.punkt(ev), A = ach();
      S.maus = (p.x < L || p.x > L + P || p.y < O || p.y > O + P) ? null : { v: (p.x - L) / P * A.v, d: (1 - (p.y - O) / P) * A.d };
      if (!S.lauf) S.lauf = requestAnimationFrame(() => { S.lauf = null; zeichnenP(); });
    });
    lw.c.addEventListener('pointerleave', () => { S.maus = null; zeichnenP(); });
    zeichnen();
    X.beiThema(lw.c, () => { if (S.modus === 'pluvial') zeichnenP(); });
  }
})();
