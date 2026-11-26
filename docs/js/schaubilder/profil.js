/* Schaubild "belastungsprofil": welche Kanten in mehreren Gefahren zugleich im obersten Dezil ihres Index liegen.
   Drei Kreise fuer Starkregen, Flusshochwasser (brueckenfrei, wie in der Abbildung der Arbeit) und Hitze. Die Zahlen
   zaehlt das Schaubild aus den Kartendaten (Spalten hoch_pluvial, hoch_fluvial_bf, hoch_heat). Ein Klick auf eine
   Teilflaeche zeigt genau diese Kanten in der Karte. Kreisgroessen sind schematisch. */
(() => {
  const X = WK.sbx, U = WK.util;
  const G = [
    { id: 'p', spalte: 'hoch_pluvial', name: 'Starkregen', rolle: 'pluvial', index: 'vi_pct', cx: 250, cy: 150 },
    { id: 'h', spalte: 'hoch_heat', name: 'Hitze', rolle: 'heat', index: 'vi_pct_heat', cx: 390, cy: 150 },
    { id: 'f', spalte: 'hoch_fluvial_bf', name: 'Flusshochwasser', rolle: 'fluvial', index: 'vi_pct_fluvial', cx: 320, cy: 262 },
  ];
  const B = 640, H = 400, RAD = 112;

  WK.schaubild.typ('belastungsprofil', (spec, ctx) => {
    const R = X.rahmen('profil');
    X.mitDaten(R, () => aufbauen(R, spec || {}, ctx));
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    const F = X.farben();
    // Starkregen und Hitze in den Farben ihrer Rollen, Flusshochwasser in der Canvas-Farbe 5, damit es sich vom
    // Starkregen abhebt (beide Wasserrollen sind im Schema der Arbeit blau)
    const farbe = Object.fromEntries(G.map(g => [g.id, WK.stil.rampe(g.rolle).farbe(0.8)]));
    farbe.f = (F.farben || {})['5'] || farbe.f;
    // Regionen zaehlen: Schluessel aus den Buchstaben der Gefahren, in denen die Kante im obersten Dezil liegt
    const regionen = new Map();
    for (const fe of WK.daten.features) {
      const p = fe.properties, k = G.filter(g => p[g.spalte] === 1).map(g => g.id).join('');
      if (!k) continue;
      if (!regionen.has(k)) regionen.set(k, []);
      regionen.get(k).push(fe.id);
    }
    const anzahl = k => (regionen.get(k) || []).length;
    const gesamt = id => [...regionen.entries()].filter(([k]) => k.includes(id)).reduce((s, [, v]) => s + v.length, 0);
    const mehrfach = [...regionen.entries()].filter(([k]) => k.length >= 2).reduce((s, [, v]) => s + v.length, 0);
    const S = { wahl: null };

    R.leiste.appendChild(U.el('span', { class: 'klein' }, `Kanten im obersten Dezil je Gefahr, ${mehrfach} davon mehrfach`));
    R.leiste.appendChild(U.el('span', { class: 'sb-luecke' }));
    const kkAlle = X.kartenKnopf(ctx, { preset: 'belastungsprofil' }, 'Ganzes Profil in der Karte');
    if (kkAlle) R.leiste.appendChild(kkAlle);
    R.zweite.remove();

    const lw = X.leinwand(B, H); lw.c.classList.add('profil-leinwand');
    R.buehne.appendChild(lw.c);
    const drin = (g, x, y) => (x - g.cx) ** 2 + (y - g.cy) ** 2 <= RAD * RAD;
    const regionAn = (x, y) => G.filter(g => drin(g, x, y)).map(g => g.id).join('');
    // Ankerpunkte fuer die Zahlen je Region (Schwerpunkt der Teilflaeche)
    const anker = new Map();
    for (let y = 0; y < H; y += 3) for (let x = 0; x < B; x += 3) {
      const k = regionAn(x, y); if (!k) continue;
      const a = anker.get(k) || [0, 0, 0]; a[0] += x; a[1] += y; a[2]++; anker.set(k, a);
    }
    function zeichnen() {
      const g = lw.g, T = X.textFarben(R.wrap);
      g.clearRect(0, 0, B, H); g.fillStyle = T.bg; g.fillRect(0, 0, B, H);
      for (const gg of G) { g.globalAlpha = S.wahl ? 0.1 : 0.2; g.fillStyle = farbe[gg.id]; g.beginPath(); g.arc(gg.cx, gg.cy, RAD, 0, 2 * Math.PI); g.fill(); }
      if (S.wahl) {
        // gewaehlte Teilflaeche pixelweise hervorheben
        g.globalAlpha = 0.55; g.fillStyle = F.hervorhebung || '#d95f02';
        for (let y = 0; y < H; y += 2) for (let x = 0; x < B; x += 2) if (regionAn(x + 1, y + 1) === S.wahl) g.fillRect(x, y, 2, 2);
      }
      g.globalAlpha = 1;
      for (const gg of G) { g.strokeStyle = farbe[gg.id]; g.lineWidth = 3; g.beginPath(); g.arc(gg.cx, gg.cy, RAD, 0, 2 * Math.PI); g.stroke(); }
      g.textAlign = 'center'; g.fillStyle = T.fg;
      for (const [k, a] of anker) {
        g.font = `${k.length === 3 ? 'bold ' : ''}${k.length > 1 ? 17 : 20}px ${T.schrift}`;
        g.fillText(X.zahl(anzahl(k), 0), a[0] / a[2], a[1] / a[2] + 6);
      }
      g.font = `bold 14px ${T.schrift}`;
      const lage = { p: [G[0].cx - 92, G[0].cy - RAD - 10], h: [G[1].cx + 92, G[1].cy - RAD - 10], f: [G[2].cx, G[2].cy + RAD + 22] };
      for (const gg of G) {
        const t = `${gg.name} · ${X.zahl(gesamt(gg.id), 0)}`, [lx, ly] = lage[gg.id], w = g.measureText(t).width;
        g.fillStyle = farbe[gg.id]; g.beginPath(); g.arc(lx - w / 2 - 10, ly - 5, 6, 0, 2 * Math.PI); g.fill();
        g.fillStyle = T.fg; g.fillText(t, lx, ly);
      }
    }
    function info() {
      R.info.innerHTML = '';
      if (!S.wahl) {
        R.info.appendChild(U.el('p', { html: `Je Gefahr zählt eine Kante als hoch belastet, wenn ihr Verschneidungsindex im obersten Dezil liegt. <strong>${mehrfach} Kanten</strong> erreichen das bei mehr als einer Gefahr. Die Schwerpunkte bleiben weitgehend getrennt: Überflutungsgefährdete Abschnitte liegen an den Gewässern, die thermische Belastung ist im versiegelten Umfeld am höchsten.` }));
        R.info.appendChild(U.el('p', { class: 'klein' }, 'Eine Teilfläche anklicken zeigt ihre Kanten in der Karte. Flusshochwasser ohne Querbauwerke wie in der Abbildung der Arbeit. Das Profil setzt die je Gefahr höchstbewerteten Kanten zusammen und ist keine gemeinsame Eintrittswahrscheinlichkeit.'));
        return;
      }
      const ids = regionen.get(S.wahl) || [];
      const namen = G.filter(g => S.wahl.includes(g.id)).map(g => g.name), ohne = G.filter(g => !S.wahl.includes(g.id)).map(g => g.name);
      const kk = X.kartenKnopf(ctx, angabe(S.wahl), 'Diese Kanten in der Karte');
      if (kk) R.info.appendChild(U.el('div', { class: 'sb-info-kopf' }, kk));
      R.info.appendChild(U.el('p', { html: `<strong>${ids.length === 1 ? 'Eine Kante' : X.zahl(ids.length, 0) + ' Kanten'}</strong> im obersten Dezil bei ${namen.join(' und ')}${ohne.length ? `, nicht bei ${ohne.join(' und ')}` : ''}.` }));
      // die Kanten mit den hoechsten Indexwerten dieser Teilflaeche
      const wert = id => { const p = WK.daten.feature(id).properties; return Math.max(...G.filter(g => S.wahl.includes(g.id)).map(g => p[g.index] || 0)); };
      const top = ids.slice().sort((a, b) => wert(b) - wert(a)).slice(0, 6);
      const liste = U.el('div', { class: 'hb-chips' }, U.el('span', { class: 'klein' }, ids.length > 6 ? 'Höchste Indexwerte:' : 'Kanten:'));
      for (const id of top) liste.appendChild(U.el('button', { type: 'button', title: 'Kante in der Karte wählen', onclick: () => X.karte(ctx, Object.assign(angabe(S.wahl), { kante: id }), true) }, X.kanteName(id)));
      R.info.appendChild(liste);
      if (S.wahl.length === 3 && ids.length === 1) {
        const p = WK.daten.feature(ids[0]).properties;
        R.info.appendChild(U.el('p', { class: 'klein' }, `Verbindungsbedeutung ${X.zahl(p.importance_s, 2)}, Indexwerte ${X.zahl(p.vi_pct, 3)} pluvial, ${X.zahl(p.vi_pct_fluvial, 3)} fluvial und ${X.zahl(p.vi_pct_heat, 3)} thermisch.`));
      }
    }
    function angabe(k) {
      const menge = {}; for (const g of G) menge[g.spalte] = k.includes(g.id) ? 1 : 0;
      const a = { preset: 'belastungsprofil', menge };
      const ids = regionen.get(k) || [];
      if (ids.length === 1) a.kante = ids[0];
      return a;
    }
    lw.c.addEventListener('click', ev => {
      const p = lw.punkt(ev), k = regionAn(p.x, p.y);
      S.wahl = !k || S.wahl === k ? null : k;
      zeichnen(); info();
      if (S.wahl) X.karte(ctx, angabe(S.wahl)); else X.karte(ctx, { preset: 'belastungsprofil' });
    });
    zeichnen(); info();
    X.beiThema(lw.c, zeichnen);
  }
})();
