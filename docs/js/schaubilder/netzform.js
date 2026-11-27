/* Schaubild "netzform": staedtisches Raster gegen laendlichen Baum. Zwei erfundene Netze nebeneinander, ihre
   Kennzahlen werden live berechnet: mittlerer Knotengrad, Sackgassenanteil, Anteil der Knoten mit drei oder mehr
   Anschluessen und Anteil der Kanten, deren Sperrung Orte abschneidet (cut links). Daneben die Werte des Landkreises
   innerhalb der Kreisgrenze aus der Tabelle der Netzkenngroessen und Referenzwerte aus dem Theoriekapitel.
   Ein Klick auf eine Kante sperrt sie: Das Schaubild zeigt den mittleren Umweg ueber alle noch verbundenen
   Knotenpaare und wie viele Paare getrennt werden. Modus "graph" zeigt zusaetzlich den Grad jedes Knotens. */
(() => {
  const X = WK.sbx, U = WK.util;
  const B = 640, H = 300, PW = 300, PX = [10, 330], PY = 40;

  // erfundene Netze, Koordinaten je Feld 0..300 x 0..240
  function raster() {
    const k = [], e = [];
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) k.push([30 + i * 58, 20 + j * 50]);
    const id = (i, j) => j * 5 + i;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { if (i < 4) e.push([id(i, j), id(i + 1, j)]); if (j < 4) e.push([id(i, j), id(i, j + 1)]); }
    k.push([290, 70]); e.push([id(4, 1), 25]);          // zwei Sackgassen
    k.push([88, 236]); e.push([id(1, 4), 26]);
    return { name: 'Städtisches Raster', k, e };
  }
  function baum() {
    const P = { a0: [20, 120], a1: [80, 120], a2: [140, 120], a3: [205, 120], a4: [270, 120], b1: [80, 50], b2: [35, 25], b3: [125, 30],
                c1: [140, 185], c2: [95, 225], c3: [185, 225], c4: [230, 185], d1: [205, 50], d2: [255, 25], d3: [170, 22], e1: [270, 190], e2: [45, 180] };
    const n = Object.keys(P), idx = Object.fromEntries(n.map((x, i) => [x, i]));
    const E = [['a0', 'a1'], ['a1', 'a2'], ['a2', 'a3'], ['a3', 'a4'], ['a1', 'b1'], ['b1', 'b2'], ['b1', 'b3'], ['a2', 'c1'], ['c1', 'c2'], ['c1', 'c3'], ['c3', 'c4'], ['c4', 'a3'],
               ['a3', 'd1'], ['d1', 'd2'], ['d1', 'd3'], ['a4', 'e1'], ['a1', 'e2']];
    return { name: 'Ländlicher Baum', k: n.map(x => P[x]), e: E.map(([a, b]) => [idx[a], idx[b]]) };
  }

  // kuerzeste Wege nach Floyd-Warshall, gesperrte Kante ausgelassen
  function distanzen(netz, gesperrt) {
    const n = netz.k.length, D = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
    netz.e.forEach(([a, b], i) => { if (i === gesperrt) return; const l = Math.hypot(netz.k[a][0] - netz.k[b][0], netz.k[a][1] - netz.k[b][1]); D[a][b] = D[b][a] = Math.min(D[a][b], l); });
    for (let m = 0; m < n; m++) for (let i = 0; i < n; i++) { const dim = D[i][m]; if (dim === Infinity) continue; for (let j = 0; j < n; j++) if (dim + D[m][j] < D[i][j]) D[i][j] = dim + D[m][j]; }
    return D;
  }
  function kennzahlen(netz) {
    const n = netz.k.length, grad = new Array(n).fill(0);
    for (const [a, b] of netz.e) { grad[a]++; grad[b]++; }
    const basis = distanzen(netz, -1);
    let cut = 0; const istCut = netz.e.map((_, i) => { const D = distanzen(netz, i); const c = D.some(r => r.some(v => v === Infinity)); if (c) cut++; return c; });
    return { n, m: netz.e.length, grad, mittel: 2 * netz.e.length / n, sack: grad.filter(g => g === 1).length / n, drei: grad.filter(g => g >= 3).length / n, cut: cut / netz.e.length, istCut, basis };
  }
  function sperrung(netz, K, i) {
    const D = distanzen(netz, i), n = netz.k.length;
    let paare = 0, getrennt = 0, summe = 0, summe0 = 0;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { paare++; if (D[a][b] === Infinity) { getrennt++; continue; } summe += D[a][b]; summe0 += K.basis[a][b]; }
    // abgeschnittene Knoten: nicht mehr in der Komponente des ersten Knotens der groessten Gruppe
    const erreichbar = D.map(r => r.filter(v => v < Infinity).length), gross = Math.max(...erreichbar);
    const ab = erreichbar.map((c, k) => (c < gross ? k : -1)).filter(k => k >= 0);
    return { paare, getrennt, umweg: summe0 > 0 ? summe / summe0 - 1 : 0, ab };
  }

  WK.schaubild.typ('netzform', (spec, ctx) => {
    const R = X.rahmen('netzform');
    aufbauen(R, spec || {}, ctx);
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    R.buehne.innerHTML = '';
    const F = X.farben(), rot = F.gesperrt || '#d7191c', hf = F.hervorhebung || '#d95f02';
    const netze = [raster(), baum()], K = netze.map(kennzahlen);
    const S = { modus: spec.modus === 'graph' ? 'graph' : 'vergleich', gesperrt: [null, null] };

    const modi = X.gruppe([['vergleich', 'Vergleich', 'Kennzahlen beider Netze und des Landkreises'], ['graph', 'Knoten und Grad', 'Grad jedes Knotens zeigen']], id => { S.modus = id; zeichnen(); });
    modi.setzen(S.modus);
    R.leiste.appendChild(modi.el);
    R.leiste.appendChild(U.el('span', { class: 'sb-luecke' }));
    R.leiste.appendChild(X.knopf('Sperrungen aufheben', 'Alle gesperrten Kanten wieder freigeben', () => { S.gesperrt = [null, null]; zeichnen(); }));
    R.zweite.remove();

    const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg nf-svg', role: 'img', 'aria-label': 'Städtisches Raster und ländlicher Baum als Graphen' });
    R.buehne.appendChild(svg);
    const tabelle = U.el('div', { class: 'nf-tabelle' });
    R.buehne.appendChild(tabelle);

    function zeichnen() {
      svg.innerHTML = '';
      netze.forEach((netz, p) => {
        const g = X.s('g', { transform: `translate(${PX[p]},${PY})` }); svg.appendChild(g);
        svg.appendChild(X.s('text', { x: PX[p] + PW / 2, y: 22, 'text-anchor': 'middle', class: 'nf-titel' }, netz.name));
        const sp = S.gesperrt[p], erg = sp === null ? null : sperrung(netz, K[p], sp), ab = new Set(erg ? erg.ab : []);
        netz.e.forEach(([a, b], i) => {
          const [x1, y1] = netz.k[a], [x2, y2] = netz.k[b];
          const zu = i === sp, istCut = K[p].istCut[i];
          const ln = X.s('line', { x1, y1, x2, y2, class: 'nf-kante' + (zu ? ' zu' : ''), stroke: zu ? rot : (S.modus === 'graph' && istCut ? hf : 'var(--fg2)'), 'stroke-width': zu ? 5 : 4, 'stroke-dasharray': zu ? '6 5' : null });
          const treffer = X.s('line', { x1, y1, x2, y2, stroke: 'transparent', 'stroke-width': 16, class: 'nf-treffer' });
          treffer.addEventListener('click', () => { S.gesperrt[p] = S.gesperrt[p] === i ? null : i; zeichnen(); });
          g.appendChild(ln); g.appendChild(treffer);
          if (zu) { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; g.appendChild(X.s('text', { x: mx, y: my + 6, 'text-anchor': 'middle', class: 'dj-kreuz', fill: rot }, '✕')); }
        });
        netz.k.forEach(([x, y], k) => {
          const gr = K[p].grad[k], getrennt = ab.has(k);
          const fill = getrennt ? rot : gr === 1 ? 'var(--bg)' : gr >= 3 ? 'var(--fg)' : 'var(--fg2)';
          g.appendChild(X.s('circle', { cx: x, cy: y, r: S.modus === 'graph' ? 9 : 6, fill, stroke: gr === 1 && !getrennt ? 'var(--fg)' : 'var(--bg)', 'stroke-width': 2 }));
          if (S.modus === 'graph') g.appendChild(X.s('text', { x, y: y + 4, 'text-anchor': 'middle', class: 'nf-grad', fill: gr === 1 && !getrennt ? 'var(--fg)' : 'var(--bg)' }, String(gr)));
        });
      });
      tabelleZeichnen();
      info();
    }
    function prozent(v) { return X.zahl(v * 100, 0) + ' %'; }
    function tabelleZeichnen() {
      tabelle.innerHTML = '';
      const t = U.el('table', {});
      t.appendChild(U.el('tr', {}, U.el('th', {}, 'Kennwert'), U.el('th', {}, 'Raster'), U.el('th', {}, 'Baum'), U.el('th', { title: 'Innerhalb der Kreisgrenze, Tabelle der Netzkenngrößen der Arbeit' }, 'Landkreis'), U.el('th', {}, 'Vergleich')));
      const zeile = (a, b, c, d, e) => t.appendChild(U.el('tr', {}, U.el('td', {}, a), U.el('td', {}, b), U.el('td', {}, c), U.el('td', {}, d), U.el('td', { class: 'klein' }, e)));
      zeile('mittlerer Knotengrad', X.zahl(K[0].mittel, 2), X.zahl(K[1].mittel, 2), '2,59', 'etwa 2,9 in 27.000 US-Netzen');
      zeile('Anteil Sackgassen', prozent(K[0].sack), prozent(K[1].sack), '22,7 %', 'US-Median 21 %');
      zeile('Knoten mit drei oder mehr Anschlüssen', prozent(K[0].drei), prozent(K[1].drei), '74,1 %', '');
      zeile('Kanten, deren Sperrung Orte abschneidet', prozent(K[0].cut), prozent(K[1].cut), '', '');
      tabelle.appendChild(t);
    }
    function info() {
      R.info.innerHTML = '';
      if (S.modus === 'graph') {
        R.info.appendChild(U.el('p', {}, 'Kreuzungen und Ortsmitten sind Knoten, die Straßenabschnitte dazwischen sind Kanten. Der Grad eines Knotens ist die Zahl seiner Anschlüsse. Weiße Knoten mit Grad 1 sind Sackgassen. Orange Kanten sind cut links: Ihre Sperrung trennt einen Teil des Netzes ab, weil es keinen anderen Weg gibt.'));
        R.info.appendChild(U.el('p', { class: 'klein' }, 'Straßennetze sind nahezu planar, Kanten kreuzen sich also nur an Knoten. Ausnahmen sind Brücken und Tunnel. Die meisten Kreuzungen sind drei- oder vierarmig, deshalb liegt der mittlere Knotengrad meist zwischen 2 und 4.'));
      }
      const satz = p => {
        const sp = S.gesperrt[p]; if (sp === null) return null;
        const e = sperrung(netze[p], K[p], sp);
        return e.getrennt > 0
          ? `${netze[p].name}: Die Sperrung schneidet ${e.ab.length === 1 ? 'einen Knoten' : X.zahl(e.ab.length, 0) + ' Knoten'} ab, ${X.zahl(e.getrennt, 0)} von ${X.zahl(e.paare, 0)} Knotenpaaren sind nicht mehr verbunden.`
          : `${netze[p].name}: Kein Knoten wird abgeschnitten. Die Wege zwischen allen Knotenpaaren werden im Mittel um ${X.zahl(e.umweg * 100, 1)} Prozent länger.`;
      };
      const saetze = [satz(0), satz(1)].filter(Boolean);
      if (saetze.length) for (const s of saetze) R.info.appendChild(U.el('p', {}, s));
      else if (S.modus === 'vergleich') R.info.appendChild(U.el('p', {}, 'Eine Kante anklicken sperrt sie. Im Raster gibt es fast immer einen Umweg, im Baum trennt die Sperrung meist ganze Ortsteile ab. Die Landkreiswerte liegen zwischen beiden Formen: Der Knotengrad ist niedriger als in den US-Netzen, der Sackgassenanteil höher.'));
      R.info.appendChild(U.el('p', { class: 'klein' }, 'Beide Netze sind erfunden. Die Landkreiswerte stammen aus der Tabelle der Netzkenngrößen der Arbeit, innerhalb der Kreisgrenze, die Vergleichswerte aus dem Theoriekapitel.'));
    }
    zeichnen();
  }
})();
