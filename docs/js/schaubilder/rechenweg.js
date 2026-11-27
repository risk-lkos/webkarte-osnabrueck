/* Schaubild "rechenweg": wie der Verschneidungsindex einer Kante aus ihren gespeicherten Werten entsteht. Je Gefahr
   zwei Faktoren, Verbindungsbedeutung und Gefahrengroesse, die ueber ihren Perzentilrang innerhalb der Bezugsmenge in
   das Produkt eingehen. Danach Rang im Index, oberstes Dezil und das Belastungsprofil. Alle Raenge und Indexwerte
   stammen aus den Kartendaten, das Schaubild rechnet nur das Produkt nach und vergleicht es mit dem gespeicherten
   Wert. Hat eine Kante keinen Index, nennt es den Grund. Das Schaubild folgt der in der Karte gewaehlten Kante. */
(() => {
  const X = WK.sbx, U = WK.util;
  const G = {
    pluvial: { name: 'Starkregen', rolle: 'pluvial', index: 'vi_pct', imp: 'imp_pct_pluvial', haz: 'dv_pct', wert: 'dv_max', hoch: 'hoch_pluvial',
               preset: 'pluvial_index', kapitel: 'wasser', kapitelName: 'Wassergefahren', gefahr: 'Tiefe × Geschwindigkeit', hazVariable: 'dv_max' },
    fluvial: { name: 'Flusshochwasser', rolle: 'fluvial', index: 'vi_pct_fluvial', imp: 'imp_pct_nb', haz: 'haz_pct_nb', wert: 'h_num_fl', hoch: 'hoch_fluvial_bf',
               preset: 'fluvial_c', kapitel: 'wasser', kapitelName: 'Wassergefahren', gefahr: 'Gefährdungsstufe', hazVariable: 'h_klasse_fl' },
    hitze: { name: 'Hitze', rolle: 'heat', index: 'vi_pct_heat', imp: 'imp_pct', haz: 'heat_pct', wert: 'lst_p90_mean', hoch: 'hoch_heat',
             preset: 'heat_index', kapitel: 'hitze-methode', kapitelName: 'Hitze', gefahr: 'Komposittemperatur', hazVariable: 'lst_p90_mean' },
  };
  const REIHE = ['pluvial', 'fluvial', 'hitze'];
  const GRUPPE_ZU_GEFAHR = { pluvial: 'pluvial', fluvial: 'fluvial', heat: 'hitze' };
  const BEISPIELE = [
    ['max:mhn_bf', 'In allen drei Gefahren im obersten Dezil'],
    ['max:importance_s', 'Höchste Verbindungsbedeutung'],
    ['max:vi_pct_heat', 'Höchster thermischer Index'],
    ['max:vi_pct', 'Höchster Starkregen-Index'],
  ];
  const TOLERANZ = 5e-6;                       // Indexwerte und Raenge sind mit sechs Nachkommastellen gespeichert
  const zahl = (v, d) => U.formatZahl(v, d);
  const ist = v => typeof v === 'number' && !Number.isNaN(v);

  // Bezugsmenge je Gefahr: alle Kanten mit Indexwert; dazu Werte fuer die Verteilungen und die Dezilgrenze
  const cache = {};
  function menge(gid) {
    if (cache[gid]) return cache[gid];
    const g = G[gid], imp = [], haz = [], idx = [], roh = [], gleichImp = new Map(), gleichHaz = new Map();
    let nHoch = 0, minHoch = Infinity, nAktiv = 0;
    for (const fe of WK.daten.features) {
      const p = fe.properties;
      if (p.importance_s > 0) nAktiv++;
      const v = p[g.index]; if (!ist(v)) continue;
      imp.push(p.importance_s); haz.push(p[g.wert]); idx.push(v);
      gleichImp.set(p[g.imp], (gleichImp.get(p[g.imp]) || 0) + 1);
      gleichHaz.set(p[g.haz], (gleichHaz.get(p[g.haz]) || 0) + 1);
      if (gid === 'pluvial' && ist(p.vi_roh)) roh.push(p.vi_roh);
      if (p[g.hoch] === 1) { nHoch++; if (v < minHoch) minHoch = v; }
    }
    idx.sort((a, b) => b - a); roh.sort((a, b) => b - a);
    cache[gid] = { n: idx.length, imp, haz, idx, roh, gleichImp, gleichHaz, nHoch, minHoch, nAktiv };
    return cache[gid];
  }
  // Rang von oben (1 = hoechster Wert), Gleichstand bekommt den besten Platz wie in der Arbeit
  function platz(absteigend, v) { let lo = 0, hi = absteigend.length; while (lo < hi) { const m = (lo + hi) >> 1; if (absteigend[m] > v) lo = m + 1; else hi = m; } return lo + 1; }
  // aufsteigender Durchschnittsrang aus dem gespeicherten Perzentilrang: ganz- oder halbzahlig
  function rangAus(pct, n) { const r = pct * n, h = Math.round(r * 2) / 2; return Math.abs(r - h) < 0.02 ? h : r; }
  const rangText = r => zahl(r, Number.isInteger(r) ? 0 : 1);
  // gewuenschte Gefahr beim Oeffnen aus dem Kantenpanel (Gruppe der gerade gezeigten Variable)
  let wunsch = null;

  WK.schaubild.typ('rechenweg', (spec, ctx) => {
    const R = X.rahmen('rechenweg');
    X.mitDaten(R, () => aufbauen(R, spec || {}, ctx));
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    const hb = ctx && ctx.handbuch;
    const F = X.farben();
    // fest: die Gefahr kommt von der Folie oder einem Klick und bleibt, auch wenn die Kante dafuer keinen Index hat
    const S = { id: null, gid: spec.modus && G[spec.modus] ? spec.modus : (wunsch || 'pluvial'), fest: !!(spec.modus && G[spec.modus]) };
    wunsch = null;
    const start = spec.kante !== undefined && hb ? hb.kanteAus(spec.kante) : null;
    S.id = start !== null ? start : (WK.karte.auswahl !== null && WK.karte.auswahl !== undefined ? WK.karte.auswahl : null);

    const reiter = X.gruppe(REIHE.map(gid => [gid, G[gid].name, `Rechenweg für ${G[gid].name}`]), gid => { S.gid = gid; S.fest = true; zeichnen(); if (S.id !== null) X.karte(ctx, { preset: G[gid].preset, kante: S.id }); });
    R.leiste.appendChild(reiter.el);
    R.leiste.appendChild(U.el('span', { class: 'sb-luecke' }));
    const kk = X.kartenKnopf(ctx, () => ({ preset: G[S.gid].preset, kante: S.id }), 'Index in der Karte');
    if (kk) R.leiste.appendChild(kk);
    R.zweite.remove();

    const ab = WK.bus.on('auswahl', id => {
      if (!R.wrap.isConnected) { ab(); return; }
      if (id === null || id === undefined || id === S.id) return;
      S.id = id; if (!(spec.modus && G[spec.modus])) S.fest = false; zeichnen();
    });

    function zeichnen() {
      R.buehne.innerHTML = ''; R.info.innerHTML = '';
      if (S.id === null || !WK.daten.feature(S.id)) { ohneKante(); return; }
      const p = WK.daten.feature(S.id).properties;
      // Gefahr ohne Index fuer diese Kante: auf die erste vorhandene wechseln, ausser die Folie verlangt eine bestimmte
      if (!ist(p[G[S.gid].index]) && !S.fest) { const andere = REIHE.find(gid => ist(p[G[gid].index])); if (andere) S.gid = andere; }
      reiter.setzen(S.gid);
      for (const b of reiter.el.querySelectorAll('button')) b.classList.toggle('rw-ohne', !ist(p[G[b.dataset.id].index]));
      R.buehne.appendChild(kopf(p));
      if (ist(p[G[S.gid].index])) kette(p); else grund(p);
      R.buehne.appendChild(profil(p));
      info(p);
    }

    function kopf(p) {
      const rolle = WK.stil.rampe(G[S.gid].rolle).farbe(0.8);
      const ebene = (WK.config.baulastEbenen || []).find(e => e.id === p.baulast);
      return U.el('div', { class: 'rw-kopf', style: { borderLeftColor: rolle } },
        U.el('strong', {}, X.kanteName(S.id)),
        U.el('span', { class: 'klein' }, `Kante ${S.id}${ebene ? ' · ' + ebene.label : ''} · ${G[S.gid].name}`));
    }

    function ohneKante() {
      reiter.setzen(S.gid);
      const box = U.el('div', { class: 'rw-leer' },
        U.el('p', {}, 'Klicke links in der Karte auf eine Kante. Das Schaubild zeigt dann für jede Gefahr, wie ihr Index aus den gespeicherten Werten entsteht.'),
        U.el('p', { class: 'klein' }, 'Oder eine dieser Kanten wählen:'));
      const chips = U.el('div', { class: 'hb-chips' });
      for (const [k, text] of BEISPIELE) {
        const id = hb ? hb.kanteAus(k) : null; if (id === null) continue;
        chips.appendChild(U.el('button', { type: 'button', title: 'Kante in der Karte wählen', onclick: () => waehlen(id) }, `${text}: ${X.kanteName(id)}`));
      }
      box.appendChild(chips);
      R.buehne.appendChild(box);
    }
    function waehlen(id) { if (hb) X.karte(ctx, { kante: id }, true); else WK.karte.waehlen(id); S.id = id; zeichnen(); }

    // ------------------------------------------------------------------ Rechenkette
    function kette(p) {
      const g = G[S.gid], M = menge(S.gid), rolle = WK.stil.rampe(g.rolle).farbe(0.75);
      const pImp = p[g.imp], pHaz = p[g.haz], idx = p[g.index];
      const faktoren = U.el('div', { class: 'rw-faktoren' });
      faktoren.appendChild(faktor({
        titel: 'Verbindungsbedeutung', variable: 'importance_s', wert: WK.panel.wertText('importance_s', p.importance_s),
        sub: 'mittlerer Reisezeitanstieg je relevantem Quell-Ziel-Paar, wenn die Kante gesperrt ist',
        werte: M.imp, x: p.importance_s, pct: pImp, gleich: M.gleichImp.get(pImp) || 1, n: M.n, rolle,
      }));
      faktoren.appendChild(faktor(gefahrAngaben(p, g, M, pHaz, rolle)));
      R.buehne.appendChild(faktoren);

      const produkt = pImp * pHaz, ok = Math.abs(produkt - idx) <= TOLERANZ;
      const pl = WK.daten.rang(g.index, S.id);
      const hoch = p[g.hoch] === 1;
      const karte = U.el('div', { class: 'rw-karte rw-ergebnis', style: { borderLeftColor: rolle } },
        U.el('h5', {}, U.el('span', {}, `${(WK.daten.spalte(g.index) || {}).label || 'Index'}`), knopfKarte({ preset: g.preset, kante: S.id }, 'Index in der Karte zeigen')),
        U.el('div', { class: 'rw-formel' }, `${zahl(pImp, 4)} × ${zahl(pHaz, 4)} = `, U.el('strong', {}, zahl(produkt, 4))),
        U.el('div', { class: 'rw-schritt', style: { color: ok ? (F.fest || '#1b9e77') : (F.gesperrt || '#d7191c') } },
          ok ? `✓ gleich dem gespeicherten Index ${zahl(idx, 4)}` : `Abweichung vom gespeicherten Index ${zahl(idx, 6)}`),
        leiste(idx, rolle, { von: M.minHoch, text: 'oberstes Dezil' }),
        U.el('div', { class: 'rw-schritt' }, pl ? `Rang ${zahl(pl.rang, 0)} von ${zahl(pl.n, 0)}, von oben gezählt.` : '',
          ' ', hoch ? U.el('strong', {}, 'Oberstes Dezil.') : 'Nicht im obersten Dezil.',
          ` Es umfasst die ${zahl(M.nHoch, 0)} Kanten mit Werten ab ${zahl(M.minHoch, 3)}.`));
      R.buehne.appendChild(U.el('div', { class: 'rw-mal', 'aria-hidden': 'true' }, '× ergibt den Verschneidungsindex'));
      R.buehne.appendChild(karte);
      const extra = zusatz(p, g, M, pl);
      if (extra) R.buehne.appendChild(extra);
    }

    function gefahrAngaben(p, g, M, pHaz, rolle) {
      const basis = { werte: M.haz, x: p[g.wert], pct: pHaz, gleich: M.gleichHaz.get(pHaz) || 1, n: M.n, rolle, titel: g.gefahr, variable: g.hazVariable };
      if (S.gid === 'pluvial') return Object.assign(basis, {
        wert: WK.panel.wertText('dv_max', p.dv_max),
        sub: [ist(p.d_at) && ist(p.v_at) ? `Tiefe ${WK.panel.wertText('d_at', p.d_at)} und Geschwindigkeit ${WK.panel.wertText('v_at', p.v_at)} am selben Stützpunkt` : '',
              p.hazard_klasse ? `Gefährdungsstufe ${p.hazard_klasse}` : ''].filter(Boolean).join(', '),
      });
      if (S.gid === 'fluvial') return Object.assign(basis, {
        wert: p.h_klasse_fl || WK.panel.wertText('h_num_fl', p.h_num_fl),
        sub: ist(p.tiefe_repr_fl) ? `Tiefe bis ${WK.panel.wertText('tiefe_repr_fl', p.tiefe_repr_fl)} nach der Klassenobergrenze im HQextrem` : 'Stufe aus der Tiefenklasse im HQextrem',
        klassen: true,
      });
      return Object.assign(basis, {
        wert: WK.panel.wertText('lst_p90_mean', p.lst_p90_mean),
        sub: `mittlere Komposittemperatur im Puffer der Kante${p.beschattung ? ', Beschattung ' + p.beschattung : ''}`,
      });
    }

    // eine Faktorkarte: Rohwert in der Verteilung der Bezugsmenge, dann Rang und Perzentilrang
    function faktor(a) {
      const r = rangAus(a.pct, a.n);
      const k = U.el('div', { class: 'rw-karte' },
        U.el('h5', {}, U.el('span', {}, a.titel), knopfKarte({ variable: a.variable, kante: S.id }, `${a.titel} in der Karte zeigen`)),
        U.el('div', { class: 'rw-wert' }, a.wert),
        a.sub ? U.el('div', { class: 'rw-sub' }, a.sub) : null,
        histo(a.werte, a.x, a.rolle, a.klassen),
        U.el('div', { class: 'rw-schritt' }, `Rang ${rangText(r)} von ${zahl(a.n, 0)}, aufsteigend gezählt`),
        a.gleich > 1 ? U.el('div', { class: 'rw-sub' }, `${zahl(a.gleich, 0)} Kanten teilen sich diesen Wert und damit den mittleren Rang.`) : null,
        leiste(a.pct, a.rolle),
        U.el('div', { class: 'rw-schritt' }, `Perzentilrang ${rangText(r)} / ${zahl(a.n, 0)} = `, U.el('strong', {}, zahl(a.pct, 4))));
      return k;
    }
    function knopfKarte(angabe, titel) {
      if (!hb || (angabe.variable && !WK.daten.variable(angabe.variable)) || (angabe.preset && !WK.daten.preset(angabe.preset))) return null;
      return U.el('button', { type: 'button', class: 'rw-k', title: titel, onclick: () => X.karte(ctx, angabe, true) }, '◉');
    }

    // Verteilung der Rohwerte in der Bezugsmenge mit der Lage der Kante
    function histo(werte, x, farbe, klassen) {
      const B = 260, H = 54, O = 4, UNTEN = 14, NB = klassen ? 0 : 32;
      const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'rw-histo', role: 'img', 'aria-label': 'Verteilung der Werte in der Bezugsmenge' });
      let lo = Infinity, hi = -Infinity;
      for (const v of werte) if (ist(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
      if (!(hi >= lo)) return svg;
      let stufen;
      if (klassen) { stufen = []; for (let s = Math.round(lo); s <= Math.round(hi); s++) stufen.push(s); }
      const nb = klassen ? stufen.length : NB, zaehl = new Array(nb).fill(0);
      const fach = v => klassen ? stufen.indexOf(Math.round(v)) : Math.min(nb - 1, Math.floor((v - lo) / ((hi - lo) || 1) * nb));
      for (const v of werte) if (ist(v)) { const i = fach(v); if (i >= 0) zaehl[i]++; }
      const max = Math.max(...zaehl), bw = (B - 8) / nb, hoehe = H - O - UNTEN;
      zaehl.forEach((z, i) => {
        if (!z) return;
        const h = Math.max(1, z / max * hoehe);
        svg.appendChild(X.s('rect', { x: 4 + i * bw + (klassen ? bw * 0.15 : 0.5), y: O + hoehe - h, width: Math.max(1, klassen ? bw * 0.7 : bw - 1), height: h, fill: farbe, opacity: 0.75 }));
        if (klassen) svg.appendChild(X.s('text', { x: 4 + (i + 0.5) * bw, y: H - 2, 'text-anchor': 'middle', class: 'sbx-achse' }, `H${stufen[i]}`));
      });
      if (!klassen) {
        svg.appendChild(X.s('text', { x: 4, y: H - 2, class: 'sbx-achse' }, zahl(lo, 2)));
        svg.appendChild(X.s('text', { x: B - 4, y: H - 2, 'text-anchor': 'end', class: 'sbx-achse' }, zahl(hi, 2)));
      }
      if (ist(x)) {
        const xi = klassen ? 4 + (stufen.indexOf(Math.round(x)) + 0.5) * bw : 4 + (x - lo) / ((hi - lo) || 1) * (B - 8);
        const hf = F.hervorhebung || '#d95f02';
        svg.appendChild(X.s('line', { x1: xi, x2: xi, y1: O - 2, y2: O + hoehe, stroke: hf, 'stroke-width': 2.5 }));
        svg.appendChild(X.s('path', { d: `M${xi - 5},${O - 3} L${xi + 5},${O - 3} L${xi},${O + 4} Z`, fill: hf }));
      }
      return svg;
    }
    // Leiste von 0 bis 1 mit der Lage der Kante, wahlweise mit hervorgehobenem Bereich (oberstes Dezil)
    function leiste(v, farbe, zone) {
      const B = 260, H = 26, L = 4, Bn = B - 8, y = 6, h = 8, hf = F.hervorhebung || '#d95f02';
      const xv = t => L + Math.max(0, Math.min(1, t)) * Bn;
      const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'rw-leiste', role: 'img', 'aria-label': `Lage ${zahl(v, 3)} auf der Skala von 0 bis 1` });
      svg.appendChild(X.s('rect', { x: L, y, width: Bn, height: h, rx: 3, class: 'rw-spur' }));
      if (zone && ist(zone.von) && zone.von < 1) {
        svg.appendChild(X.s('rect', { x: xv(zone.von), y: y - 2, width: xv(1) - xv(zone.von), height: h + 4, rx: 2, fill: farbe, opacity: 0.28 }));
        svg.appendChild(X.s('text', { x: xv(1), y: H - 1, 'text-anchor': 'end', class: 'sbx-achse' }, zone.text));
      }
      svg.appendChild(X.s('rect', { x: L, y, width: Math.max(0, xv(v) - L), height: h, rx: 3, fill: farbe, opacity: 0.8 }));
      svg.appendChild(X.s('circle', { cx: xv(v), cy: y + h / 2, r: 5.5, fill: hf, stroke: 'var(--bg)', 'stroke-width': 1.5 }));
      svg.appendChild(X.s('text', { x: L, y: H - 1, class: 'sbx-achse' }, '0'));
      if (!zone) svg.appendChild(X.s('text', { x: B - 4, y: H - 1, 'text-anchor': 'end', class: 'sbx-achse' }, '1'));
      return svg;
    }

    // Zusatz je Gefahr: unnormierte Fassung, Index mit Querbauwerken, Bewertungsvarianten
    function zusatz(p, g, M, pl) {
      const box = U.el('div', { class: 'rw-extra' });
      if (S.gid === 'pluvial' && ist(p.vi_roh)) {
        const r = platz(M.roh, p.vi_roh);
        const diff = pl ? pl.rang - r : 0;
        box.appendChild(U.el('p', {}, U.el('strong', {}, 'Unnormierte Fassung. '),
          `Verbindungsbedeutung mal Gefahrengröße ergibt ${zahl(p.vi_roh, 3)}. Damit stünde die Kante auf Rang ${zahl(r, 0)}`,
          pl ? `, normiert steht sie auf Rang ${zahl(pl.rang, 0)}. ` : '. ',
          Math.abs(diff) >= 1 ? `Die Perzentilnormierung verschiebt sie um ${zahl(Math.abs(diff), 0)} Plätze nach ${diff > 0 ? 'unten' : 'oben'}.` : 'Die Perzentilnormierung lässt ihren Platz unverändert.'));
      }
      if (S.gid === 'fluvial' && ist(p.vi_pct_fluvial_voll)) {
        box.appendChild(U.el('p', {}, U.el('strong', {}, 'Mit Querbauwerken. '),
          `Rechnet man die Querungspunkte mit, ergibt sich für diese Kante ${zahl(p.vi_pct_fluvial_voll, 4)}. Der Index der Arbeit ist brückenfrei.`));
      }
      if (S.gid === 'hitze') {
        const varianten = [['vi_pct_heat_v2', 'Belag'], ['vi_pct_heat_v3', 'Beschattung'], ['vi_pct_heat_v4', 'Belag und Beschattung']].filter(([sp]) => ist(p[sp]));
        if (varianten.length) {
          const rn = ist(p.robust_n) ? p.robust_n : null;
          box.appendChild(U.el('p', {}, U.el('strong', {}, 'Bewertungsvarianten. '),
            varianten.map(([sp, t]) => `${t} ${zahl(p[sp], 4)}`).join(', ') + '. ',
            rn === null ? '' : `In ${['keiner der', 'einer der', 'zwei der', 'drei der', 'allen'][rn] || zahl(rn, 0) + ' der'} vier geprüften Varianten unter den Top 25.`,
            rn === 4 ? ' Die Kante gehört zum thermischen Robustheitskern.' : ''));
        }
      }
      return box.childNodes.length ? box : null;
    }

    // ------------------------------------------------------------------ kein Index: Grund nennen
    function grund(p) {
      const g = G[S.gid], M = menge(S.gid);
      const teile = [];
      if (!(p.importance_s > 0)) {
        teile.push(`Die Kante ist nicht aktiv. Ihre Sperrung verlängert keine Fahrt zwischen den Demand Nodes, ihre Verbindungsbedeutung ist null. Verschneidungsindizes gibt es nur für die ${zahl(M.nAktiv, 0)} aktiven Kanten.`);
      } else if (S.gid === 'pluvial') {
        if (p.hazard_klasse === 'querbauwerk') teile.push('Die Kante ist ein Querbauwerk. Querbauwerke sind bei beiden Wassergefahren ausgeschlossen, weil sich bei übereinanderliegenden Straßen nicht unterscheiden lässt, wo das Wasser tatsächlich steht.');
        else if (!(p.flut_anteil > 0)) teile.push(`Kein bewerteter Stützpunkt der Kante ist im Extremszenario überflutet. Sie gehört deshalb nicht zur Bezugsmenge der ${zahl(M.n, 0)} betroffenen aktiven Kanten.`);
        else teile.push('Für die Kante liegt keine Gefährdungsstufe vor.');
      } else if (S.gid === 'fluvial') {
        if (p.querungspunkt === 1) {
          teile.push(`Die Kante ist ein Querungspunkt${p.h_klasse_fl ? ' in Stufe ' + p.h_klasse_fl : ''}. Der fluviale Index der Arbeit ist brückenfrei gerechnet, Querungspunkte stehen außerhalb.`);
          if (ist(p.vi_pct_fluvial_voll)) teile.push(`Rechnet man sie mit, ergäbe sich für diese Kante ${zahl(p.vi_pct_fluvial_voll, 4)}.`);
          if (p.h_klasse_fl === 'H6') teile.push('Dass die Querungspunkte der höchsten Gefährdungsstufe aus dem Profil fallen, ist eine Lücke des Index und keine Entwarnung.');
        } else if (p.fluvial_status === 'nur Ausdehnung') {
          teile.push('Die Kante liegt nur in einer Fläche, die die Ausdehnung ohne Tiefe ausweist. Ohne Tiefenangabe ist keine Gefährdungsstufe bestimmbar, die Kante bleibt ein Prüffall.');
        } else if (p.betroffen_fl !== 1) {
          teile.push('Die Kante liegt nicht in der HQextrem-Fläche von Hase und Hunte.');
        } else teile.push('Für die Kante liegt kein fluvialer Index vor.');
      } else {
        teile.push(`Die Kante trägt keine Komposittemperatur und hat deshalb keinen thermischen Index. Ein Wert entsteht nur, wenn mindestens die Hälfte der Pufferfläche belegt ist und das schwächste beitragende Pixel auf mindestens 16 Terminen beruht.`);
      }
      const box = U.el('div', { class: 'rw-grund' }, U.el('h5', {}, { pluvial: 'Kein Starkregen-Index', fluvial: 'Kein fluvialer Index', hitze: 'Kein thermischer Index' }[S.gid]));
      for (const t of teile) box.appendChild(U.el('p', {}, t));
      const kk = knopfKarte({ preset: g.preset, kante: S.id }, 'Index dieser Gefahr in der Karte zeigen');
      if (kk) { kk.textContent = '◉ Index in der Karte'; box.appendChild(kk); }
      R.buehne.appendChild(box);
    }

    // ------------------------------------------------------------------ Belastungsprofil
    function profil(p) {
      const box = U.el('div', { class: 'rw-profil' });
      let k = 0;
      for (const gid of REIHE) {
        const g = G[gid], an = p[g.hoch] === 1; if (an) k++;
        const f = WK.stil.rampe(g.rolle).farbe(0.8);
        box.appendChild(U.el('button', { type: 'button', class: 'rw-chip' + (an ? ' an' : ''), style: an ? { borderColor: f, boxShadow: `inset 4px 0 0 ${f}` } : null,
          title: an ? `Im obersten Dezil des Index für ${g.name}` : `Nicht im obersten Dezil des Index für ${g.name}`, onclick: () => { S.gid = gid; S.fest = true; zeichnen(); } },
          `${an ? '✓' : '–'} ${g.name}`));
      }
      box.insertBefore(U.el('span', { class: 'klein' }, ['In keiner Gefahr im obersten Dezil:', 'In einer von drei Gefahren im obersten Dezil:', 'In zwei von drei Gefahren im obersten Dezil:', 'In allen drei Gefahren im obersten Dezil:'][k]), box.firstChild);
      const kk = knopfKarte({ preset: 'belastungsprofil', kante: S.id }, 'Belastungsprofil in der Karte zeigen');
      if (kk) { kk.textContent = '◉ Belastungsprofil'; box.appendChild(kk); }
      return box;
    }

    function info(p) {
      const g = G[S.gid], M = menge(S.gid);
      const kap = hb && hb.daten && hb.daten.kapitel.find(k => k.id === g.kapitel);
      R.info.appendChild(U.el('p', {}, ist(p[g.index])
        ? `Beide Faktoren werden innerhalb der Bezugsmenge von ${zahl(M.n, 0)} Kanten in Perzentilränge überführt, also Rang geteilt durch die Zahl der Kanten. Der Index ist ihr Produkt und bleibt klein, sobald einer der beiden Faktoren klein ist. Gleiche Werte teilen sich den mittleren Rang, deshalb kann ein Rang auf ,5 enden.`
        : `Der Index für ${g.name} wird nur über die Bezugsmenge von ${zahl(M.n, 0)} Kanten gebildet.`));
      if (kap) R.info.appendChild(U.el('p', { class: 'klein' }, 'Mehr dazu im Kapitel ', U.el('button', { type: 'button', class: 'rw-link', onclick: () => hb.zeigeKapitel(kap.id, 0) }, kap.titel), '.'));
    }

    zeichnen();
  }

  // Aus dem Kantenpanel: Handbuch mit dem Rechenweg oeffnen. Gefahr = Gruppe der gerade gezeigten Variable.
  function oeffnen(id) {
    const v = WK.karte.variable, sp = v ? WK.daten.spalte(v) : null;
    wunsch = sp ? (GRUPPE_ZU_GEFAHR[sp.gruppe] || null) : null;
    if (id !== null && id !== undefined && WK.karte.auswahl !== id) WK.karte.waehlen(id);
    if (WK.handbuch) WK.handbuch.oeffnen({ kapitel: 'rechenweg' });
  }
  WK.rechenweg = { oeffnen, GEFAHREN: G };
})();
