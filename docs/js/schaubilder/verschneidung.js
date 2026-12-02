/* Schaubild "verschneidung": der Verschneidungsindex als Produkt zweier Perzentilraenge, mit allen Kanten der
   Bezugsmenge M als Punkte. Linien gleichen Indexwerts, oberstes Dezil, Umschalter multiplikativ oder additiv,
   zwei Regler fuer eine gedachte Kante. Ein Klick auf einen Punkt waehlt die Kante in der Karte.
   Die Spalten je Gefahr sind die gespeicherten Raenge der Arbeit (vi = Rang Verbindungsbedeutung x Rang Gefahr). */
(() => {
  const X = WK.sbx, U = WK.util;
  const MODI = {
    pluvial: { titel: 'Starkregen', x: 'imp_pct_pluvial', y: 'dv_pct', vi: 'vi_pct', yText: 'Rang von Tiefe × Geschwindigkeit', karte: 'pluvial_index' },
    fluvial: { titel: 'Flusshochwasser', x: 'imp_pct_nb', y: 'haz_pct_nb', vi: 'vi_pct_fluvial', yText: 'Rang der Gefährdungsstufe', karte: 'fluvial_c' },
    hitze: { titel: 'Hitze', x: 'imp_pct', y: 'heat_pct', vi: 'vi_pct_heat', yText: 'Rang der Komposittemperatur', karte: 'heat_index' },
  };
  const B = 440, H = 418, L = 52, O = 14, P = 360;          // Leinwand, Rand links/oben, Plotgroesse

  WK.schaubild.typ('verschneidung', (spec, ctx) => {
    const R = X.rahmen('verschneidung');
    X.mitDaten(R, () => aufbauen(R, spec || {}, ctx));
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    const F = X.farben();
    const S = { modus: MODI[spec.modus] ? spec.modus : 'pluvial', art: 'mult', wahl: null, rx: 0.8, ry: 0.8 };
    const modi = X.gruppe(Object.entries(MODI).map(([id, m]) => [id, m.titel, `${m.titel}: Verbindungsbedeutung × Gefahr`]), m => { S.modus = m; S.wahl = null; rechnen(); zeichnen(); });
    modi.setzen(S.modus); R.leiste.appendChild(modi.el);
    const art = X.gruppe([['mult', 'multiplikativ', 'Produkt der Ränge wie in der Arbeit'], ['add', 'additiv', 'Mittel der Ränge zum Vergleich']], a => { S.art = a; rechnen(); zeichnen(); });
    art.setzen(S.art); R.leiste.appendChild(U.el('span', { class: 'sb-luecke' })); R.leiste.appendChild(art.el);
    const rx = X.regler('Verbindungsbedeutung', { min: 0, max: 100, wert: 80, format: v => X.zahl(v / 100, 2), aria: 'Rang der Verbindungsbedeutung einer gedachten Kante' }, v => { S.rx = v / 100; zeichnen(); });
    const ry = X.regler('Gefahr', { min: 0, max: 100, wert: 80, format: v => X.zahl(v / 100, 2), aria: 'Rang der Gefahr einer gedachten Kante' }, v => { S.ry = v / 100; zeichnen(); });
    R.zweite.appendChild(U.el('span', { class: 'klein' }, 'Gedachte Kante: ')); R.zweite.appendChild(rx.el); R.zweite.appendChild(ry.el);

    const lw = X.leinwand(B, H);
    lw.c.classList.add('versch-leinwand');
    R.buehne.appendChild(lw.c);
    const g = lw.g;
    const sx = v => L + v * P, sy = v => O + (1 - v) * P;
    let D = null;
    const wert = (x, y) => (S.art === 'mult' ? x * y : (x + y) / 2);

    function rechnen() {
      const m = MODI[S.modus], pkt = [];
      for (const fe of WK.daten.features) {
        const p = fe.properties;
        if (typeof p[m.vi] === 'number' && typeof p[m.x] === 'number' && typeof p[m.y] === 'number') pkt.push({ id: fe.id, x: p[m.x], y: p[m.y], vi: p[m.vi] });
      }
      for (const q of pkt) q.w = wert(q.x, q.y);
      // Dezilschwelle: 90. Perzentil des Werts innerhalb von M
      const ws = pkt.map(q => q.w).sort((a, b) => a - b);
      const schwelle = U.quantil(ws, 0.9);
      const viS = U.quantil(pkt.map(q => q.vi).sort((a, b) => a - b), 0.9);
      // Schwellen einmal rechnen, nicht je Punkt (sonst quadratisch in der Zahl der Kanten)
      const qMult = U.quantil(pkt.map(r => r.x * r.y).sort((a, b) => a - b), 0.9);
      const qAdd = U.quantil(pkt.map(r => (r.x + r.y) / 2).sort((a, b) => a - b), 0.9);
      const multOben = new Set(pkt.filter(q => q.x * q.y >= qMult).map(q => q.id));
      const addOben = new Set(pkt.filter(q => (q.x + q.y) / 2 >= qAdd).map(q => q.id));
      D = { m, pkt, schwelle, viS, multOben, addOben, max: ws[ws.length - 1] };
    }
    function zeichnen() {
      const T = X.textFarben(R.wrap), m = D.m, rolle = (WK.daten.variable(m.vi) || {}).rolle || 'pluvial', rampe = WK.stil.rampe(rolle);
      const schrift = (gr, fett) => `${fett ? 'bold ' : ''}${gr}px ${T.schrift}`;
      g.clearRect(0, 0, B, H);
      g.fillStyle = T.bg; g.fillRect(0, 0, B, H);
      // oberstes Dezil als Flaeche
      g.save(); g.beginPath();
      for (let i = 0; i <= 200; i++) {
        const x = i / 200;
        const y = S.art === 'mult' ? (x > 0 ? D.schwelle / x : 2) : 2 * D.schwelle - x;
        const yy = Math.max(0, Math.min(1, y));
        if (i === 0) g.moveTo(sx(x), sy(yy)); else g.lineTo(sx(x), sy(yy));
      }
      g.lineTo(sx(1), sy(1)); g.lineTo(sx(0), sy(1)); g.closePath();
      g.fillStyle = F.hervorhebung || '#d95f02'; g.globalAlpha = 0.08; g.fill(); g.restore();
      // Linien gleichen Werts
      g.lineWidth = 1; g.strokeStyle = T.fg2; g.globalAlpha = 0.35; g.font = schrift(11); g.fillStyle = T.fg2;
      for (let c = 0.1; c < 0.95; c += 0.1) {
        g.beginPath(); let erst = true;
        for (let i = 1; i <= 200; i++) {
          const x = i / 200, y = S.art === 'mult' ? c / x : 2 * c - x;
          if (y < 0 || y > 1) { erst = true; continue; }
          if (erst) { g.moveTo(sx(x), sy(y)); erst = false; } else g.lineTo(sx(x), sy(y));
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      // Punkte
      const r = D.pkt.length < 400 ? 4 : 2.2;
      const vmax = D.max || 1;
      for (const q of D.pkt) {
        g.fillStyle = rampe.farbe(0.15 + 0.85 * q.w / vmax);
        g.globalAlpha = D.pkt.length < 400 ? 0.95 : 0.75;
        g.beginPath(); g.arc(sx(q.x), sy(q.y), r, 0, 2 * Math.PI); g.fill();
      }
      g.globalAlpha = 1;
      // Dezilschwelle
      g.strokeStyle = F.hervorhebung || '#d95f02'; g.lineWidth = 2.2; g.beginPath(); let erst = true;
      for (let i = 1; i <= 300; i++) {
        const x = i / 300, y = S.art === 'mult' ? D.schwelle / x : 2 * D.schwelle - x;
        if (y < 0 || y > 1) { erst = true; continue; }
        if (erst) { g.moveTo(sx(x), sy(y)); erst = false; } else g.lineTo(sx(x), sy(y));
      }
      g.stroke();
      // Beschriftung der Schwelle mit Hintergrund, damit die Punkte sie nicht verdecken
      g.font = schrift(12, true); g.textAlign = 'right';
      const lb = g.measureText('oberstes Dezil').width + 10;
      g.fillStyle = T.bg; g.globalAlpha = 0.9; g.fillRect(sx(1) - lb - 2, sy(1) + 3, lb, 17); g.globalAlpha = 1;
      g.fillStyle = F.hervorhebung || '#d95f02'; g.fillText('oberstes Dezil', sx(1) - 7, sy(1) + 16);
      // Achsen
      g.strokeStyle = T.fg2; g.lineWidth = 1; g.strokeRect(sx(0), sy(1), P, P);
      g.fillStyle = T.fg2; g.font = schrift(11); g.textAlign = 'center';
      for (const t of [0, 0.25, 0.5, 0.75, 1]) { g.fillText(X.zahl(t, 2), sx(t), sy(0) + 14); }
      g.textAlign = 'right';
      for (const t of [0, 0.25, 0.5, 0.75, 1]) { g.fillText(X.zahl(t, 2), sx(0) - 5, sy(t) + 4); }
      g.textAlign = 'center'; g.fillStyle = T.fg; g.font = schrift(12);
      g.fillText('Rang der Verbindungsbedeutung', sx(0.5), H - 6);
      g.save(); g.translate(13, sy(0.5)); g.rotate(-Math.PI / 2); g.fillText(m.yText, 0, 0); g.restore();
      // gedachte Kante
      g.strokeStyle = F.weg || '#d95f02'; g.lineWidth = 1.5; g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(sx(S.rx), sy(0)); g.lineTo(sx(S.rx), sy(S.ry)); g.lineTo(sx(0), sy(S.ry)); g.stroke(); g.setLineDash([]);
      g.fillStyle = T.bg; g.strokeStyle = F.weg || '#d95f02'; g.lineWidth = 3;
      g.beginPath(); g.arc(sx(S.rx), sy(S.ry), 7, 0, 2 * Math.PI); g.fill(); g.stroke();
      // gewaehlte Kante
      if (S.wahl) { const q = D.pkt.find(p => p.id === S.wahl); if (q) { g.strokeStyle = T.fg; g.lineWidth = 2.5; g.beginPath(); g.arc(sx(q.x), sy(q.y), 9, 0, 2 * Math.PI); g.stroke(); } }
      text();
    }
    function text() {
      const m = D.m, mult = S.rx * S.ry, add = (S.rx + S.ry) / 2;
      const wGedacht = wert(S.rx, S.ry), oben = wGedacht >= D.schwelle;
      const nur = [...D.multOben].filter(id => !D.addOben.has(id)).length, neu = [...D.addOben].filter(id => !D.multOben.has(id)).length;
      R.info.innerHTML = '';
      R.info.appendChild(U.el('p', { html: `<strong>${m.titel}:</strong> ${X.zahl(D.pkt.length, 0)} Kanten in M, jede als Punkt aus ihren beiden Rängen. Die Farbe zeigt den ${S.art === 'mult' ? 'Verschneidungsindex' : 'additiven Vergleichswert'}, die Linie das oberste Dezil ab ${X.zahl(D.schwelle, 3)}.` }));
      R.info.appendChild(U.el('p', { html: `Gedachte Kante mit den Rängen ${X.zahl(S.rx, 2)} und ${X.zahl(S.ry, 2)}: Produkt <strong>${X.zahl(mult, 3)}</strong>, Mittel ${X.zahl(add, 3)}. ${oben ? 'Sie läge im obersten Dezil.' : 'Sie läge nicht im obersten Dezil.'} ${S.art === 'mult' && (S.rx < 0.4 || S.ry < 0.4) ? 'Ein kleiner Faktor hält das Produkt klein, auch wenn der andere hoch ist.' : ''}` }));
      R.info.appendChild(U.el('p', { class: 'klein', html: `Additiv gerechnet wären ${neu} andere Kanten im obersten Dezil, ${nur} Kanten fielen heraus. Die Multiplikation hebt Kanten hervor, die in beiden Rängen zugleich weit oben liegen.` }));
      if (S.wahl) {
        const q = D.pkt.find(p => p.id === S.wahl);
        if (q) {
          const platz = 1 + D.pkt.filter(p => p.vi > q.vi).length;
          const box = U.el('div', { class: 'sb-erkl' });
          const kk = X.kartenKnopf(ctx, { preset: m.karte, kante: q.id }, 'Kante in der Karte');
          if (kk) box.appendChild(U.el('div', { class: 'sb-info-kopf' }, kk));
          box.appendChild(U.el('p', { html: `<strong>${X.kanteName(q.id)}</strong><br>Rang Verbindungsbedeutung ${X.zahl(q.x, 3)} × ${m.yText.replace('Rang ', 'Rang ')} ${X.zahl(q.y, 3)} = <strong>${X.zahl(q.vi, 3)}</strong>, Platz ${X.zahl(platz, 0)} von ${X.zahl(D.pkt.length, 0)}${q.vi >= D.viS ? ', im obersten Dezil' : ''}.` }));
          R.info.appendChild(box);
        }
      } else R.info.appendChild(U.el('p', { class: 'klein' }, 'Einen Punkt anklicken zeigt die Kante und ihre Werte.'));
    }
    lw.c.addEventListener('click', ev => {
      const p = lw.punkt(ev);
      let best = null, bd = 12 * 12;
      for (const q of D.pkt) { const dx = sx(q.x) - p.x, dy = sy(q.y) - p.y, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = q; } }
      if (!best) return;
      S.wahl = best.id;
      zeichnen();
      if (ctx && ctx.handbuch && ctx.handbuch.karteFolgt) X.karte(ctx, { preset: D.m.karte, kante: best.id });
      else if (WK.karte.bereit) WK.karte.waehlen(best.id, { quelle: 'handbuch' });
    });
    rechnen(); zeichnen();
    X.beiThema(lw.c, zeichnen);
  }
})();
