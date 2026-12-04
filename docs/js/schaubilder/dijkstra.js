/* Schaubild "dijkstra": die Verbindungsbedeutung am Beispielnetz in fuenf Schritten.
   saum         Ausweichraum: Landkreis mit Fuenf-Kilometer-Saum, dahinter nur Bundesstrassen und Autobahnen
   vereinfachen Sackgassen (Grad 1) iterativ entfernen, Kurvenknoten (Grad 2) aufloesen
   dijkstra     kuerzeste Reisezeit Schritt fuer Schritt
   sperren      eine Kante sperren, Umweg und Reisezeitanstieg fuer ein Paar
   mittel       Anstieg ueber alle relevanten Paare gemittelt, alle Kanten nacheinander, dann echte Kanten
   Das Netz steht in data/handbuch/schaubilder/beispielnetz.json (im Vault editierbar). Die Rechnung folgt dem Skript
   der Arbeit: Summe der Anstiege geteilt durch die Zahl der relevanten Paare, gerechnet werden nur Kanten, deren Mitte
   im Landkreis liegt, ein Paar ist relevant, wenn mindestens ein Endpunkt im Landkreis liegt. */
(() => {
  const X = WK.sbx, U = WK.util;
  const MODI = [['saum', 'Ausweichraum', 'Landkreis, Saum und übergeordnetes Netz'], ['vereinfachen', 'Vereinfachung', 'Sackgassen und Kurvenknoten'],
    ['dijkstra', 'Dijkstra', 'Kürzeste Reisezeit Schritt für Schritt'], ['sperren', 'Sperrung', 'Eine Kante sperren und den Umweg sehen'],
    ['mittel', 'Mittelung', 'Anstieg über alle relevanten Paare']];

  WK.schaubild.typ('dijkstra', (spec, ctx) => {
    const R = X.rahmen('dijkstra');
    X.laden(spec.quelle || 'beispielnetz', R, d => aufbauen(R, d, spec || {}, ctx));
    return R.wrap;
  });

  // ---------------------------------------------------------------- Geometrie und Netz
  function innen(poly, x, y) {
    let drin = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) drin = !drin;
    }
    return drin;
  }
  function vereinfachen(kn, kanten) {
    kanten = kanten.map(e => Object.assign({}, e, { kette: [e.a, e.b] }));
    const grade = () => { const m = new Map(); for (const e of kanten) { m.set(e.a, (m.get(e.a) || 0) + 1); m.set(e.b, (m.get(e.b) || 0) + 1); } return m; };
    const runden = [];
    for (;;) {
      const g = grade(), weg = [...g.keys()].filter(id => g.get(id) <= 1 && !kn.get(id).zentrum);
      if (!weg.length) break;
      const w = new Set(weg);
      runden.push({ knoten: weg, kanten: kanten.filter(e => w.has(e.a) || w.has(e.b)) });
      kanten = kanten.filter(e => !w.has(e.a) && !w.has(e.b));
    }
    const nachSackgassen = kanten.slice();
    const aufgeloest = [];
    for (;;) {
      const g = grade();
      // Grad-2-Knoten aufloesen, ausser die Zusammenfassung ergaebe eine zweite Kante zwischen denselben Knoten
      const ende = (e, x) => (e.a === x ? e.b : e.a);
      const verbunden = (u, v) => kanten.some(e => (e.a === u && e.b === v) || (e.a === v && e.b === u));
      const x = [...g.keys()].find(id => {
        if (g.get(id) !== 2 || kn.get(id).zentrum) return false;
        const [e1, e2] = kanten.filter(e => e.a === id || e.b === id);
        return ende(e1, id) !== ende(e2, id) && !verbunden(ende(e1, id), ende(e2, id));
      });
      if (!x) break;
      const [e1, e2] = kanten.filter(e => e.a === x || e.b === x);
      const k1 = e1.b === x ? e1.kette : e1.kette.slice().reverse();          // ... -> x
      const k2 = e2.a === x ? e2.kette : e2.kette.slice().reverse();          // x -> ...
      const kette = k1.concat(k2.slice(1));
      const neu = { a: kette[0], b: kette[kette.length - 1], klasse: e1.klasse, t: e1.t + e2.t, kette };
      kanten = kanten.filter(e => e !== e1 && e !== e2); kanten.push(neu);
      aufgeloest.push(x);
    }
    for (const e of kanten) e.id = `${e.a}-${e.b}`;
    const knoten = [...new Set(kanten.flatMap(e => [e.a, e.b]))];
    return { kanten, knoten, runden, nachSackgassen, aufgeloest };
  }
  function graph(netz, gesperrt) {
    const adj = new Map(netz.knoten.map(id => [id, []]));
    for (const e of netz.kanten) { if (e.id === gesperrt) continue; adj.get(e.a).push({ nach: e.b, e }); adj.get(e.b).push({ nach: e.a, e }); }
    return { knoten: netz.knoten, adj };
  }
  function schritte(G, s) {
    const dist = new Map(G.knoten.map(id => [id, Infinity])), pred = new Map(), fest = new Set();
    dist.set(s, 0);
    const aus = [{ art: 'start', dist: new Map(dist), pred: new Map(), fest: new Set(), relax: [] }];
    for (;;) {
      let u = null;
      for (const id of G.knoten) if (!fest.has(id) && dist.get(id) < Infinity && (u === null || dist.get(id) < dist.get(u) || (dist.get(id) === dist.get(u) && id < u))) u = id;
      if (u === null) break;
      fest.add(u);
      const relax = [];
      for (const { nach, e } of G.adj.get(u)) {
        if (fest.has(nach)) continue;
        const alt = dist.get(nach), neu = dist.get(u) + e.t, besser = neu < alt;
        relax.push({ nach, e, alt, neu, besser });
        if (besser) { dist.set(nach, neu); pred.set(nach, { von: u, e }); }
      }
      aus.push({ art: 'fest', u, d: dist.get(u), dist: new Map(dist), pred: new Map(pred), fest: new Set(fest), relax });
    }
    return aus;
  }
  function kuerzeste(G, s) { const st = schritte(G, s); const l = st[st.length - 1]; return { dist: l.dist, pred: l.pred }; }
  function weg(pred, s, z) {
    const kanten = [], knoten = [z]; let k = z;
    while (k !== s) { const p = pred.get(k); if (!p) return null; kanten.unshift(p.e); knoten.unshift(p.von); k = p.von; }
    return { kanten, knoten };
  }

  // ---------------------------------------------------------------- Aufbau
  function aufbauen(R, d, spec, ctx) {
    const F = X.farben(), W = d.breite || 640, H = d.hoehe || 440;
    const kn = new Map(d.knoten.map(k => [k.id, Object.assign({}, k, { imKreis: innen(d.landkreis, k.x, k.y) })]));
    const roh = d.kanten.map(e => ({ a: e.a, b: e.b, klasse: e.klasse, t: e.t }));
    const mitte = (a, b) => [(kn.get(a).x + kn.get(b).x) / 2, (kn.get(a).y + kn.get(b).y) / 2];
    const uebergeordnet = k => !!(d.klassen[k] || {}).uebergeordnet;
    const rohOhneSaum = roh.filter(e => uebergeordnet(e.klasse) || innen(d.landkreis, ...mitte(e.a, e.b)));
    const netze = { mit: vereinfachen(kn, roh), ohne: vereinfachen(kn, rohOhneSaum) };
    const zentren = d.knoten.filter(k => k.zentrum).map(k => k.id);
    const paare = [];
    for (const a of zentren) for (const b of zentren) if (a !== b && (kn.get(a).imKreis || kn.get(b).imKreis)) paare.push([a, b]);
    const imKreisKante = e => innen(d.landkreis, ...mitte(e.a, e.b));
    const einheit = d.einheit || 'min';
    const S = { modus: MODI.some(m => m[0] === spec.modus) ? spec.modus : 'saum', variante: 'mit', start: d.start || zentren[0], ziel: d.ziel || zentren[zentren.length - 1],
      schritt: 0, lauf: null, takt: 900, gesperrt: null, vSchritt: 0, alle: null, alleLauf: null };

    // Verbindungsbedeutung einer Kante: Summe der Anstiege ueber die relevanten Paare / Zahl der relevanten Paare
    const basisCache = new Map();
    function basis(netz) {
      if (!basisCache.has(netz)) { const G = graph(netz); basisCache.set(netz, new Map(zentren.map(z => [z, kuerzeste(G, z)]))); }
      return basisCache.get(netz);
    }
    function bedeutung(netz, eid) {
      const B = basis(netz), G = graph(netz, eid), neu = new Map(zentren.map(z => [z, kuerzeste(G, z)]));
      let summe = 0; const betroffen = [];
      for (const [a, b] of paare) {
        const vor = B.get(a).dist.get(b), nach = neu.get(a).dist.get(b);
        const delta = Number.isFinite(nach) ? Math.max(0, nach - vor) : NaN;
        if (delta > 0) { summe += delta; betroffen.push({ a, b, vor, nach, delta }); }
        else if (Number.isNaN(delta)) betroffen.push({ a, b, vor, nach, delta, getrennt: true });
      }
      return { summe, wert: summe / paare.length, betroffen };
    }
    const bedeutungen = new Map();
    function alleBedeutungen(variante) {
      if (!bedeutungen.has(variante)) {
        const netz = netze[variante], m = new Map();
        for (const e of netz.kanten) if (imKreisKante(e)) m.set(e.id, bedeutung(netz, e.id).wert);
        bedeutungen.set(variante, m);
      }
      return bedeutungen.get(variante);
    }
    const kanteFinden = (netz, text) => { if (!text) return null; const [a, b] = String(text).split('-'); const e = netz.kanten.find(k => (k.a === a && k.b === b) || (k.a === b && k.b === a)); return e ? e.id : null; };

    // ------------------------------------------------------------ Leisten
    const spielKnoepfe = new Set();                          // Abspielknoepfe der zweiten Leiste, siehe spielKnopf()
    const laeuft = () => !!(S.lauf || S.alleLauf);
    const modi =X.gruppe(MODI, m => { stop(); S.modus = m; S.schritt = 0; S.vSchritt = 0; leisteZwei(); neu(); });
    R.leiste.appendChild(modi.el);
    modi.setzen(S.modus);
    const nameZentrum = id => `${id}${kn.get(id).imKreis ? '' : ' (Nachbarkreis)'}`;
    const optZ = zentren.map(z => [z, nameZentrum(z).replace(' (Nachbarkreis)', ', Nachbarkreis')]);
    function leisteZwei() {
      R.zweite.innerHTML = '';
      const knopf = X.knopf;
      if (S.modus === 'saum') {
        const g = X.gruppe([['mit', 'mit Saum', 'Netz wie in der Arbeit'], ['ohne', 'ohne Saum', 'Netz an der Kreisgrenze abgeschnitten']], v => { S.variante = v; neu(); });
        g.setzen(S.variante); R.zweite.appendChild(g.el);
      } else if (S.modus === 'vereinfachen') {
        R.zweite.appendChild(knopf('‹', 'Schritt zurück', () => { stop(); S.vSchritt = Math.max(0, S.vSchritt - 1); neu(); }));
        R.zweite.appendChild(spielKnopf('▶ Abspielen', 'Alle Schritte nacheinander, ein zweiter Klick hält an', () => abspielen(vereinfachSchritte().length, () => S.vSchritt, v => { S.vSchritt = v; })));
        R.zweite.appendChild(knopf('›', 'Nächster Schritt', () => { stop(); S.vSchritt = Math.min(vereinfachSchritte().length - 1, S.vSchritt + 1); neu(); }));
        R.zweite.appendChild(U.el('span', { class: 'sb-zaehler klein', 'data-zaehler': '' }));
      } else {
        const st = X.auswahl('Start', optZ, S.start, v => { stop(); S.start = v; if (S.ziel === v) S.ziel = zentren.find(z => z !== v); S.schritt = 0; leisteZwei(); neu(); });
        const zi = X.auswahl('Ziel', optZ.filter(o => o[0] !== S.start), S.ziel, v => { stop(); S.ziel = v; S.schritt = 0; neu(); });
        if (S.modus !== 'mittel') { R.zweite.appendChild(st.el); R.zweite.appendChild(zi.el); }
        if (S.modus === 'dijkstra') {
          R.zweite.appendChild(knopf('‹', 'Schritt zurück', () => { stop(); S.schritt = Math.max(0, S.schritt - 1); neu(); }));
          R.zweite.appendChild(spielKnopf('▶ Abspielen', 'Alle Schritte nacheinander, ein zweiter Klick hält an', () => abspielen(dSchritte().length, () => S.schritt, v => { S.schritt = v; })));
          R.zweite.appendChild(knopf('›', 'Nächster Schritt', () => { stop(); S.schritt = Math.min(dSchritte().length - 1, S.schritt + 1); neu(); }));
          R.zweite.appendChild(X.regler('Tempo', { min: 1, max: 5, wert: 6 - Math.round(S.takt / 450), aria: 'Tempo der Animation', format: v => ['sehr langsam', 'langsam', 'mittel', 'schnell', 'sehr schnell'][v - 1] }, v => { S.takt = (6 - v) * 450; }).el);
        }
        if (S.modus === 'mittel') {
          R.zweite.appendChild(spielKnopf('▶ Alle Kanten sperren', 'Jede Kante im Landkreis nacheinander sperren und ihre Verbindungsbedeutung berechnen, ein zweiter Klick hält an', alleSperren));
          R.zweite.appendChild(knopf('Zurücksetzen', 'Färbung entfernen', () => { stop(); S.alle = null; S.gesperrt = null; neu(); }));
          const kk = X.kartenKnopf(ctx, { preset: 'importance_grau', kante: 'max:importance_s' }, 'Echte Kanten in der Karte');
          if (kk) R.zweite.appendChild(kk);
        }
      }
    }
    leisteZwei();

    // ------------------------------------------------------------ Zeichnen
    const svg = X.s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sb-svg sbx-svg dijkstra-svg', role: 'img', 'aria-label': d.titel || 'Beispielnetz' });
    R.buehne.appendChild(svg);
    const pfadD = kette => 'M ' + kette.map(id => `${kn.get(id).x} ${kn.get(id).y}`).join(' L ');
    const polyD = 'M ' + d.landkreis.map(p => p.join(' ')).join(' L ') + ' Z';
    function kettenMitte(kette) {
      const p = kette.map(id => [kn.get(id).x, kn.get(id).y]);
      let L = 0; const seg = [];
      for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push(l); L += l; }
      let r = L / 2;
      for (let i = 1; i < p.length; i++) { if (r <= seg[i - 1]) { const t = r / seg[i - 1]; return [p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), p[i - 1][1] + t * (p[i][1] - p[i - 1][1])]; } r -= seg[i - 1]; }
      return p[0];
    }
    const rampe = WK.stil.rampe('importance');

    // z: { netz, geist:[kanten], kStil: Map(id -> {farbe, breite, strich, label, klasse}), nStil: Map(id -> {...}), jenseits, labelsT }
    function zeichnen(z) {
      svg.innerHTML = '';
      const saumBand = X.s('path', { d: polyD, fill: 'none', stroke: F.saum || '#53dfdd', 'stroke-opacity': z.saumAus ? 0.06 : 0.22, 'stroke-width': 2 * (d.saum_px || 40), 'stroke-linejoin': 'round' });
      svg.appendChild(saumBand);
      svg.appendChild(X.s('path', { d: polyD, fill: F.kreis || '#8a8f98', 'fill-opacity': 0.08, stroke: F.kreis || '#8a8f98', 'stroke-width': 1.5, 'stroke-dasharray': '7 5' }));
      svg.appendChild(X.s('text', { x: 70, y: 432, class: 'sbx-label' }, 'Landkreis'));
      svg.appendChild(X.s('text', { x: 470, y: 26, class: 'sbx-label', 'text-anchor': 'middle' }, 'Saum'));
      svg.appendChild(X.s('text', { x: 600, y: 60, class: 'sbx-label', 'text-anchor': 'middle' }, 'Nachbarkreis'));
      if (z.jenseits) for (const l of d.jenseits || []) svg.appendChild(X.s('path', { d: `M ${l[0].join(' ')} L ${l[1].join(' ')}`, stroke: F.kante || '#8a8f98', 'stroke-width': 1.6, 'stroke-dasharray': '3 4', opacity: 0.55, fill: 'none' }));
      for (const e of z.geist || []) svg.appendChild(X.s('path', { d: pfadD(e.kette || [e.a, e.b]), stroke: z.geistFarbe || F.gesperrt || '#d7191c', 'stroke-width': 2.4, 'stroke-dasharray': '4 4', fill: 'none', opacity: 0.75 }));
      const gK = X.s('g'), gL = X.s('g'), gN = X.s('g');
      svg.appendChild(gK); svg.appendChild(gL); svg.appendChild(gN);
      for (const e of z.netz.kanten) {
        const st = (z.kStil && z.kStil.get(e.id)) || {};
        const kl = d.klassen[e.klasse] || {};
        const g = X.s('g', { class: 'dj-kante' + (z.klickbar && z.klickbar(e) ? ' klickbar' : ''), 'data-kante': e.id });
        const ttl = X.s('title'); ttl.textContent = `${e.a}–${e.b} · ${kl.name || e.klasse} · ${e.t} ${einheit}`; g.appendChild(ttl);
        g.appendChild(X.s('path', { d: pfadD(e.kette), stroke: 'transparent', 'stroke-width': 16, fill: 'none' }));
        g.appendChild(X.s('path', { d: pfadD(e.kette), stroke: st.farbe || F.kante || '#8a8f98', 'stroke-width': st.breite || kl.breite || 2, 'stroke-dasharray': st.strich || null, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none', opacity: st.deckkraft === undefined ? 1 : st.deckkraft }));
        gK.appendChild(g);
        const lab = st.label !== undefined ? st.label : (z.zeiten ? `${e.t}` : null);
        if (lab !== null && lab !== '') {
          const [mx, my] = kettenMitte(e.kette);
          gL.appendChild(X.s('text', { x: mx, y: my + 4, class: 'dj-zeit' + (st.labelKlasse ? ' ' + st.labelKlasse : ''), 'text-anchor': 'middle' }, lab));
        }
        if (st.kreuz) { const [mx, my] = kettenMitte(e.kette); gL.appendChild(X.s('text', { x: mx, y: my + 7, class: 'dj-kreuz', 'text-anchor': 'middle', fill: F.gesperrt || '#d7191c' }, '✕')); }
      }
      for (const id of z.knoten || z.netz.knoten) {
        const k = kn.get(id), st = (z.nStil && z.nStil.get(id)) || {};
        const g = X.s('g', { class: 'dj-knoten' + (k.zentrum ? ' zentrum' : ''), 'data-knoten': id });
        const ttl = X.s('title'); ttl.textContent = k.zentrum ? `Gemeindezentrum ${nameZentrum(id)}` : `Knoten ${id}`; g.appendChild(ttl);
        const r = k.zentrum ? 11 : (st.r || 5);
        if (st.ring) g.appendChild(X.s('circle', { cx: k.x, cy: k.y, r: r + 5, fill: 'none', stroke: st.ring, 'stroke-width': 3 }));
        g.appendChild(X.s('circle', { cx: k.x, cy: k.y, r, fill: st.fuell || (k.zentrum ? 'var(--bg)' : (F.kante || '#8a8f98')), stroke: st.rand || (k.zentrum ? 'var(--fg)' : 'var(--bg)'), 'stroke-width': k.zentrum ? 2.2 : 1.5 }));
        if (k.zentrum) g.appendChild(X.s('text', { x: k.x, y: k.y + 4.5, 'text-anchor': 'middle', class: 'dj-zentrum' + (st.fuell ? ' auf-farbe' : '') }, id));
        else if (z.knotenNamen) g.appendChild(X.s('text', { x: k.x + 8, y: k.y - 7, class: 'dj-name' }, id));
        if (st.badge !== undefined) {
          const bx = k.x + (k.zentrum ? 14 : 9), by = k.y + (k.zentrum ? 18 : 15);
          g.appendChild(X.s('text', { x: bx, y: by, class: 'dj-badge' + (st.badgeKlasse ? ' ' + st.badgeKlasse : '') }, st.badge));
        }
        gN.appendChild(g);
      }
    }

    // Klicks auf Kanten und Knoten
    svg.addEventListener('click', ev => {
      const ke = ev.target.closest && ev.target.closest('[data-kante]'), kno = ev.target.closest && ev.target.closest('[data-knoten]');
      if (kno) { knotenKlick(kno.getAttribute('data-knoten')); return; }
      if (ke) kanteKlick(ke.getAttribute('data-kante'));
    });
    function knotenKlick(id) {
      if (!kn.get(id).zentrum || !['dijkstra', 'sperren'].includes(S.modus)) return;
      stop();
      if (id === S.start) return;
      if (S.wahlZiel) { S.ziel = id; S.wahlZiel = false; } else { S.start = id; if (S.ziel === id) S.ziel = zentren.find(z => z !== id); S.wahlZiel = true; }
      S.schritt = 0; leisteZwei(); neu();
    }
    function kanteKlick(eid) {
      const netz = netze[S.modus === 'saum' ? S.variante : 'mit'];
      const e = netz.kanten.find(k => k.id === eid); if (!e) return;
      if (S.modus === 'sperren' || S.modus === 'mittel') {
        if (!imKreisKante(e)) { S.hinweisAussen = eid; neu(); return; }
        stop(); S.hinweisAussen = null;
        S.gesperrt = S.gesperrt === eid ? null : eid; neu();
      } else if (S.modus === 'saum') { S.saumKante = S.saumKante === eid ? null : eid; neu(); }
    }

    // ------------------------------------------------------------ Animation
    // Abspielknoepfe: waehrend des Laufs "Pause", angehalten "Weiter" (setzt an derselben Stelle fort)
    function spielKnopf(text, titel, starten) {
      const b = X.knopf(text, titel, () => {
        if (laeuft()) { stop(); S.pause = true; knoepfeNeu(); }
        else starten();
      });
      b.dataset.ruhe = text; b.setAttribute('aria-pressed', 'false');
      spielKnoepfe.add(b);
      return b;
    }
    function knoepfeNeu() {
      const an = laeuft();
      for (const b of [...spielKnoepfe]) {
        if (!R.zweite.contains(b)) { spielKnoepfe.delete(b); continue; }
        b.textContent = an ? '❚❚ Pause' : (S.pause ? '▶ Weiter' : b.dataset.ruhe);
        b.classList.toggle('aktiv', an);
        b.setAttribute('aria-pressed', an ? 'true' : 'false');
      }
    }
    function stop() {
      if (S.lauf) { clearTimeout(S.lauf); S.lauf = null; }
      if (S.alleLauf) { clearTimeout(S.alleLauf); S.alleLauf = null; }
      S.pause = false;
      knoepfeNeu();
    }
    function abspielen(n, holen, setzen) {
      stop();
      if (holen() >= n - 1) setzen(0);
      const weiter = () => {
        if (!svg.isConnected) { stop(); return; }
        neu(); if (holen() >= n - 1) { S.lauf = null; knoepfeNeu(); return; }
        S.lauf = setTimeout(() => { setzen(holen() + 1); weiter(); }, S.takt);
      };
      weiter();
      knoepfeNeu();
    }
    function alleSperren() {
      const fortsetzen = S.pause && S.alle && S.alle.i < S.alle.liste.length;
      stop();
      const netz = netze.mit;
      if (!fortsetzen) S.alle = { werte: new Map(), i: 0, liste: netz.kanten.filter(imKreisKante) };
      const liste = S.alle.liste;
      const schritt = () => {
        if (!svg.isConnected) { stop(); return; }
        const e = liste[S.alle.i];
        if (!e) { S.gesperrt = null; S.alleLauf = null; neu(); knoepfeNeu(); return; }
        S.gesperrt = e.id; S.alle.werte.set(e.id, bedeutung(netz, e.id).wert); S.alle.i++;
        neu();
        S.alleLauf = setTimeout(schritt, 650);
      };
      schritt();
      knoepfeNeu();
    }

    // ------------------------------------------------------------ Modi
    const fmtW = v => X.zahl(v, 2);
    const wegText = w => w ? w.knoten.join('–') : 'kein Weg';
    function neu() {
      if (S.modus === 'saum') zeigeSaum();
      else if (S.modus === 'vereinfachen') zeigeVereinfachung();
      else if (S.modus === 'dijkstra') zeigeDijkstra();
      else if (S.modus === 'sperren') zeigeSperrung();
      else zeigeMittel();
    }
    function infoSetzen(...teile) { R.info.innerHTML = ''; for (const t of teile) if (t) R.info.appendChild(typeof t === 'string' ? U.el('p', { html: t }) : t); }

    function zeigeSaum() {
      const netz = netze[S.variante], werte = alleBedeutungen(S.variante), andere = alleBedeutungen(S.variante === 'mit' ? 'ohne' : 'mit');
      const max = Math.max(...alleBedeutungen('mit').values(), ...alleBedeutungen('ohne').values());
      const kStil = new Map();
      for (const e of netz.kanten) {
        if (!werte.has(e.id)) continue;
        const w = werte.get(e.id), w2 = andere.get(e.id);
        const anders = w2 === undefined || Math.abs(w2 - w) > 1e-9;
        kStil.set(e.id, { farbe: w > 0 ? rampe.farbe(0.2 + 0.8 * w / max) : (F.kante || '#8a8f98'), label: fmtW(w), labelKlasse: anders ? 'dj-anders' : '' });
      }
      const geist = S.variante === 'ohne' ? netze.mit.kanten.filter(e => !netz.kanten.some(k => k.id === e.id || (k.kette.includes(e.a) && k.kette.includes(e.b)))) : [];
      zeichnen({ netz, kStil, jenseits: true, geist, geistFarbe: F.kante, saumAus: S.variante === 'ohne' });
      const geaendert = [...werte.keys()].filter(id => andere.has(id) && Math.abs(andere.get(id) - werte.get(id)) > 1e-9);
      const liste = U.el('div', { class: 'hb-chips' }, U.el('span', { class: 'klein' }, S.variante === 'mit' ? 'Ohne Saum ändern sich:' : 'Gegenüber dem Netz mit Saum geändert:'));
      for (const id of geaendert) liste.appendChild(U.el('span', { class: 'dj-chip' }, `${id.replace('-', '–')} ${fmtW(S.variante === 'mit' ? werte.get(id) : andere.get(id))} → ${fmtW(S.variante === 'mit' ? andere.get(id) : werte.get(id))}`));
      const k = S.saumKante && werte.has(S.saumKante) ? `<strong>${S.saumKante.replace('-', '–')}</strong>: mit Saum ${fmtW(alleBedeutungen('mit').get(S.saumKante))}, ohne Saum ${fmtW(alleBedeutungen('ohne').get(S.saumKante) || 0)} ${einheit} je Paar.` : '';
      infoSetzen(S.variante === 'mit'
        ? 'Im Landkreis und im Saum sind alle Straßenklassen enthalten, jenseits des Saums nur Bundesstraßen und die Autobahn. Gestrichelt sind Straßen, die deshalb nicht zum Netz gehören. Die Zahlen auf den Kanten sind ihre Verbindungsbedeutung in Minuten je Paar.'
        : 'Ohne Saum endet das feine Netz an der Kreisgrenze. Die Kreisstraßen im Saum fehlen, die angeschnittene Landesstraße wird zur Sackgasse und fällt bei der Vereinfachung weg. Grenznahe Ausweichrouten über die Nachbargemeinden gehen verloren.',
        k, geaendert.length ? liste : null);
    }

    function vereinfachSchritte() {
      const n = netze.mit, aus = [{ titel: 'Ausgangsnetz', text: `Das Netz enthält ${new Set(roh.flatMap(e => [e.a, e.b])).size} Knoten und ${roh.length} Kanten, darunter Sackgassen und Knoten, an denen eine Straße nur ihre Richtung ändert.` }];
      let weg = new Set(), wegK = new Set();
      n.runden.forEach((r, i) => {
        aus.push({ titel: `Sackgassen, Runde ${i + 1}`, mark: r.knoten, markFarbe: F.gesperrt, weg: new Set(weg), wegK: new Set(wegK),
          text: `Knoten mit nur einer Kante sind Sackgassen (Grad 1): ${r.knoten.join(', ')}. Sie und ihre Kanten werden entfernt.${i > 0 ? ' Erst durch die vorige Runde ist ein Knoten zur Sackgasse geworden, deshalb läuft das Entfernen iterativ.' : ''}` });
        r.knoten.forEach(k => weg.add(k)); r.kanten.forEach(e => wegK.add(`${e.a}-${e.b}`));
      });
      aus.push({ titel: 'Kurvenknoten', mark: n.aufgeloest, markFarbe: F.aktuell, weg: new Set(weg), wegK: new Set(wegK),
        text: `Knoten mit genau zwei Kanten (Grad 2) sind keine Kreuzungen, die Straße ändert dort nur ihre Richtung: ${n.aufgeloest.join(', ')}. Sie werden aufgelöst und ihre beiden Kanten zu einer zusammengefasst. Die Reisezeiten addieren sich.` });
      aus.push({ titel: 'Vereinfachtes Netz', fertig: true,
        text: `Übrig bleiben ${n.knoten.length} Knoten und ${n.kanten.length} Kanten. Jede kürzeste Reisezeit ist dieselbe wie im Ausgangsnetz, die Rechnung braucht aber weniger Schritte. Auf diesem Netz läuft die Verbindungsbedeutung.` });
      return aus;
    }
    function zeigeVereinfachung() {
      const st = vereinfachSchritte(), i = Math.min(S.vSchritt, st.length - 1), sch = st[i];
      const zaehler = R.zweite.querySelector('[data-zaehler]'); if (zaehler) zaehler.textContent = `Schritt ${i + 1} von ${st.length}`;
      if (sch.fertig) {
        zeichnen({ netz: netze.mit, zeiten: true });
      } else {
        const voll = { kanten: roh.map(e => ({ a: e.a, b: e.b, klasse: e.klasse, t: e.t, id: `${e.a}-${e.b}`, kette: [e.a, e.b] })).filter(e => !(sch.wegK || new Set()).has(e.id)), knoten: null };
        voll.knoten = [...new Set(voll.kanten.flatMap(e => [e.a, e.b]))];
        const nStil = new Map(), kStil = new Map(), mark = new Set(sch.mark || []);
        for (const id of mark) nStil.set(id, { fuell: sch.markFarbe, ring: sch.markFarbe, r: 7 });
        for (const e of voll.kanten) if (sch.markFarbe === F.gesperrt && (mark.has(e.a) || mark.has(e.b))) kStil.set(e.id, { farbe: F.gesperrt, strich: '5 4' });
        zeichnen({ netz: voll, nStil, kStil, zeiten: true });
      }
      infoSetzen(`<strong>${sch.titel}.</strong> ${sch.text}`);
    }

    function dSchritte() {
      const key = `${S.start}`;
      if (!S.dCache || S.dCache.key !== key) S.dCache = { key, st: schritte(graph(netze.mit), S.start) };
      return S.dCache.st;
    }
    function zeigeDijkstra() {
      const st = dSchritte(), i = Math.min(S.schritt, st.length - 1), sch = st[i];
      const nStil = new Map(), kStil = new Map();
      for (const id of netze.mit.knoten) {
        const dd = sch.dist.get(id), fest = sch.fest.has(id);
        nStil.set(id, { badge: Number.isFinite(dd) ? String(dd) : '∞', badgeKlasse: fest ? 'fest' : (Number.isFinite(dd) ? 'offen' : 'leer'), fuell: fest ? F.fest : null, ring: id === sch.u ? F.aktuell : null });
      }
      for (const [, p] of sch.pred) kStil.set(p.e.id, { farbe: F.fest, breite: 4.5 });
      for (const r of sch.relax) kStil.set(r.e.id, { farbe: F.aktuell, breite: 5, label: `+${r.e.t}` });
      const fertig = i === st.length - 1, zielFest = sch.fest.has(S.ziel);
      if (zielFest) { const w = weg(sch.pred, S.start, S.ziel); if (w) for (const e of w.kanten) kStil.set(e.id, { farbe: F.weg, breite: 6.5, label: kStil.get(e.id) && kStil.get(e.id).label }); }
      zeichnen({ netz: netze.mit, nStil, kStil, zeiten: true, knotenNamen: true });
      let t;
      if (sch.art === 'start') t = `<strong>Start in ${S.start}.</strong> Der Startknoten erhält die Reisezeit 0, alle anderen gelten als unerreichbar, ∞. Dijkstra legt in jedem Schritt den offenen Knoten mit der kleinsten Reisezeit fest und prüft von dort aus seine Nachbarn.`;
      else {
        const rel = sch.relax.map(r => `${r.nach} ${r.besser ? `<strong>${r.neu}</strong> statt ${Number.isFinite(r.alt) ? r.alt : '∞'}` : `bleibt ${r.alt}, weil ${r.neu} länger wäre`}`).join(', ');
        t = `<strong>Schritt ${i} von ${st.length - 1}: ${sch.u} wird mit ${sch.d} ${einheit} festgelegt.</strong> Kein offener Knoten ist näher am Start, kürzer kann ${sch.u} also nicht mehr erreicht werden. ${rel ? 'Über ' + sch.u + ' geprüft: ' + rel + '.' : 'Alle Nachbarn sind schon festgelegt.'}`;
      }
      const offen = netze.mit.knoten.filter(id => !sch.fest.has(id) && Number.isFinite(sch.dist.get(id))).sort((a, b) => sch.dist.get(a) - sch.dist.get(b));
      const offenEl = offen.length ? `<span class="klein">Offen: ${offen.map(id => `${id} ${sch.dist.get(id)}`).join(' · ')}</span>` : '';
      let ziel = '';
      if (zielFest) { const w = weg(sch.pred, S.start, S.ziel); ziel = `Das Ziel ${S.ziel} ist festgelegt: <strong>${sch.dist.get(S.ziel)} ${einheit}</strong> über ${wegText(w)}.${fertig ? ' Damit kennt der Algorithmus die kürzesten Reisezeiten von ' + S.start + ' zu allen Knoten. Genau diese Tabelle braucht die Verbindungsbedeutung.' : ''}`; }
      infoSetzen(t, ziel, offenEl, i === 0 ? '<span class="klein">Ein Gemeindezentrum anklicken setzt den Start, ein zweiter Klick das Ziel.</span>' : '');
    }

    function zeigeSperrung() {
      const netz = netze.mit;
      if (S.gesperrt === null && !S.sperrGesetzt) {
        S.sperrGesetzt = true;
        S.gesperrt = kanteFinden(netz, d.sperrung);
        // Paar so waehlen, dass die Sperrung es trifft
        if (S.gesperrt) { const b = bedeutung(netz, S.gesperrt); if (!b.betroffen.some(p => p.a === S.start && p.b === S.ziel)) { const best = b.betroffen.filter(p => !p.getrennt).sort((x, y) => y.delta - x.delta)[0]; if (best) { S.start = best.a; S.ziel = best.b; leisteZwei(); } } }
      }
      const vor = kuerzeste(graph(netz), S.start), wv = weg(vor.pred, S.start, S.ziel);
      const kStil = new Map(), nStil = new Map();
      nStil.set(S.start, { ring: F.weg }); nStil.set(S.ziel, { ring: F.weg });
      for (const e of netz.kanten) if (imKreisKante(e)) kStil.set(e.id, { label: `${e.t}` });
      if (wv) for (const e of wv.kanten) kStil.set(e.id, { farbe: F.weg, breite: 6, strich: S.gesperrt ? '8 5' : null, label: `${e.t}` });
      let nachT = '';
      if (S.gesperrt) {
        const nach = kuerzeste(graph(netz, S.gesperrt), S.start), wn = weg(nach.pred, S.start, S.ziel);
        if (wn) for (const e of wn.kanten) kStil.set(e.id, { farbe: F.umweg, breite: 5, label: `${e.t}` });
        kStil.set(S.gesperrt, { farbe: F.gesperrt, breite: 4, strich: '3 4', kreuz: true, label: '' });
        const dv = vor.dist.get(S.ziel), dn = nach.dist.get(S.ziel);
        const aufWeg = wv && wv.kanten.some(e => e.id === S.gesperrt);
        nachT = !Number.isFinite(dn) ? `Mit der Sperrung gibt es keinen Weg mehr von ${S.start} nach ${S.ziel}.`
          : aufWeg ? `Mit Sperrung von ${S.gesperrt.replace('-', '–')}: <strong>${dn} ${einheit}</strong> über ${wegText(wn)}. <strong>Reisezeitanstieg: +${dn - dv} ${einheit}.</strong>`
            : `Die gesperrte Kante ${S.gesperrt.replace('-', '–')} liegt nicht auf dem kürzesten Weg. Die Reisezeit bleibt ${dv} ${einheit}, der Anstieg für dieses Paar ist null.`;
      }
      zeichnen({ netz, kStil, nStil, klickbar: imKreisKante });
      infoSetzen(`Ohne Sperrung: <strong>${vor.dist.get(S.ziel)} ${einheit}</strong> von ${S.start} nach ${S.ziel} über ${wegText(wv)}.`, nachT,
        S.hinweisAussen ? `<span class="klein">${S.hinweisAussen.replace('-', '–')} liegt außerhalb des Landkreises. Die Arbeit sperrt nur Kanten, deren Mitte im Landkreis liegt.</span>` : '<span class="klein">Eine Kante im Landkreis anklicken sperrt sie, ein zweiter Klick hebt die Sperrung auf. Gemeindezentren anklicken wählt Start und Ziel.</span>');
    }

    function zeigeMittel() {
      const netz = netze.mit, kStil = new Map(), nStil = new Map();
      const alle = S.alle ? S.alle.werte : null;
      const max = alle && alle.size ? Math.max(1e-9, ...alle.values()) : 1;
      for (const e of netz.kanten) {
        if (!imKreisKante(e)) continue;
        if (alle && alle.has(e.id)) { const w = alle.get(e.id); kStil.set(e.id, { farbe: w > 0 ? rampe.farbe(0.2 + 0.8 * w / max) : (F.kante || '#8a8f98'), breite: 2.5 + 4 * w / max, label: fmtW(w) }); }
      }
      let teile = [];
      if (S.gesperrt) {
        const b = bedeutung(netz, S.gesperrt);
        kStil.set(S.gesperrt, { farbe: F.gesperrt, breite: 4, strich: '3 4', kreuz: true, label: '' });
        const betroffeneZ = new Set(b.betroffen.flatMap(p => [p.a, p.b]));
        for (const z of betroffeneZ) nStil.set(z, { ring: F.umweg });
        const zeilen = b.betroffen.filter(p => !p.getrennt).map(p => `${p.a}→${p.b} +${p.delta}`);
        teile.push(`<strong>Sperrung ${S.gesperrt.replace('-', '–')}:</strong> ${b.betroffen.length ? `${b.betroffen.length} der ${paare.length} relevanten Paare werden langsamer` : 'kein relevantes Paar wird langsamer'}${zeilen.length ? ': ' + zeilen.join(', ') : ''}. Summe ${b.summe} ${einheit}, geteilt durch ${paare.length} Paare ergibt eine <strong>Verbindungsbedeutung von ${fmtW(b.wert)} ${einheit} je Paar</strong>, das sind ${X.zahl(b.wert * 60, 0)} s.`);
        if (b.betroffen.some(p => p.getrennt)) teile.push('<span class="klein">Mindestens ein Paar ist ohne diese Kante gar nicht mehr verbunden.</span>');
      }
      if (S.alle && !S.alleLauf && S.alle.werte.size) {
        const sort = [...S.alle.werte.entries()].sort((a, b) => b[1] - a[1]);
        const null_ = sort.filter(x => x[1] === 0).map(x => x[0].replace('-', '–'));
        teile.push(`<strong>Alle ${sort.length} Kanten im Landkreis gesperrt.</strong> Am wichtigsten ist ${sort[0][0].replace('-', '–')} mit ${fmtW(sort[0][1])} ${einheit} je Paar. ${null_.length ? `Bei ${null_.join(', ')} steigt keine Reisezeit, ihre Verbindungsbedeutung ist null. Solche Kanten zählen in der Arbeit nicht zu den aktiven Kanten.` : ''}`);
        teile.push(echteZahlen());
      }
      zeichnen({ netz, kStil, nStil, klickbar: imKreisKante });
      if (!teile.length) teile = [`${zentren.length} Gemeindezentren ergeben ${zentren.length} × ${zentren.length - 1} = ${zentren.length * (zentren.length - 1)} gerichtete Paare. Relevant sind ${paare.length}, denn bei ${zentren.length * (zentren.length - 1) - paare.length} Paaren liegen beide Endpunkte außerhalb des Landkreises. Eine Kante im Landkreis anklicken sperrt sie und mittelt den Anstieg über alle relevanten Paare.`];
      if (S.hinweisAussen) teile.push(`<span class="klein">${S.hinweisAussen.replace('-', '–')} liegt außerhalb des Landkreises und wird nicht gesperrt.</span>`);
      infoSetzen(...teile);
    }
    function echteZahlen() {
      const m = WK.daten.meta, v = m && WK.daten.variable('importance_s');
      if (!m || !v) return '';
      const p = m.pruefsummen || {};
      return `<span class="klein">Im Landkreis Osnabrück rechnet die Arbeit dasselbe für jede Kante im Landkreis über die Paare zwischen den Gemeindezentren. ${X.zahl(p.n_aktiv, 0)} von ${X.zahl(p.n_kanten, 0)} Kanten tragen eine Verbindungsbedeutung über null, der höchste Wert liegt bei ${X.zahl(v.max, 1)} s je Paar.</span>`;
    }

    neu();
  }
})();
