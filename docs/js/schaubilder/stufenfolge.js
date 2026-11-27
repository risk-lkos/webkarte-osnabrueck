/* Schaubild "stufenfolge": vom Vulnerabilitaetsbegriff des IPCC AR4 ueber den SREX und die Risikotriade des AR5 zu
   den vier Determinanten nach Simpson et al. (2021). Die Formen wandern zwischen den Stufen: Die Exposition loest sich
   aus der Vulnerabilitaet, die Gefahr kommt hinzu, die Kreise werden zu Blaettern und die Reaktion waechst als vierte
   Determinante. Farben und Namen der Determinanten aus schaubilder/simpson.json wie in der Simpson-Bluete.
   Grundlage: Viner et al. 2020, S. 2 f., Simpson et al. 2021, S. 493 f. */
(() => {
  const X = WK.sbx, U = WK.util;
  const B = 640, H = 330, CX = 190, CY = 180, TX = 372;
  const BL = { r: 62, rx: 66, ry: 46 };
  const STUFEN = ['ar4', 'srex', 'ar5', 'luecken', 'simpson'];
  const KNOPF = { ar4: 'AR4 2007', srex: 'SREX 2012', ar5: 'AR5 2014', luecken: 'Lücken', simpson: 'Simpson 2021' };

  // Zielzustand je Form und Stufe: [x, y, Drehung, Halbachse laengs, Halbachse quer, Deckkraft]
  const blatt = w => { const a = w * Math.PI / 180; return [CX + Math.cos(a) * BL.r, CY + Math.sin(a) * BL.r, w, BL.rx, BL.ry, 1]; };
  const weg = (x, y, w) => [x, y, w || 0, 0.01, 0.01, 0];
  const dreier = (x, y, w, d) => [x, y, w, 72, 72, d === undefined ? 1 : d];
  const FORM = {
    gefahr: { ar4: weg(148, 150, -90), srex: dreier(148, 150, -90), ar5: dreier(148, 150, -90), luecken: dreier(148, 150, -90, 0.55), simpson: blatt(-90) },
    exposition: { ar4: [240, 165, 0, 38, 38, 1], srex: dreier(232, 150, 0), ar5: dreier(232, 150, 0), luecken: dreier(232, 150, 0, 0.55), simpson: blatt(0) },
    verwundbarkeit: { ar4: [190, 180, 90, 120, 120, 1], srex: dreier(190, 222, 90), ar5: dreier(190, 222, 90), luecken: dreier(190, 222, 90, 0.55), simpson: blatt(90) },
    reaktion: { ar4: weg(128, 180, 180), srex: weg(128, 180, 180), ar5: weg(128, 180, 180), luecken: weg(128, 180, 180), simpson: blatt(180) },
    sensitivitaet: { ar4: [140, 165, 0, 38, 38, 1] },
    anpassung: { ar4: [190, 238, 0, 38, 38, 1] },
  };
  const NAMEN = [
    { id: 'gefahr', text: 'Gefahr', pos: { srex: [120, 126], ar5: [120, 126], luecken: [120, 126], simpson: [190, 130] } },
    { id: 'exposition', text: 'Exposition', pos: { ar4: [240, 169], srex: [260, 126], ar5: [260, 126], luecken: [260, 126], simpson: [262, 184] }, klein: { ar4: true } },
    { id: 'verwundbarkeit', text: st => (st === 'ar4' ? 'Vulnerabilität' : 'Verwundbarkeit'), pos: { ar4: [190, 98], srex: [190, 256], ar5: [190, 256], luecken: [190, 256], simpson: [190, 240] } },
    { id: 'reaktion', text: 'Reaktion', pos: { simpson: [118, 184] } },
    { id: 'sensitivitaet', text: 'Sensitivität', pos: { ar4: [140, 169] }, klein: { ar4: true } },
    { id: 'anpassung', text: ['Anpassungs-', 'kapazität'], pos: { ar4: [190, 234] }, klein: { ar4: true } },
    { id: 'risiko', text: 'Risiko', pos: { srex: [190, 180], ar5: [190, 180], luecken: [190, 180], simpson: [190, 184] } },
  ];
  // Treiber im Blatt: [laengs, quer] vom Mittelpunkt aus, ausserhalb des Namens
  const TREIBER = [[86, -22], [104, 20], [120, -6]];
  const QUER = [['gefahr', 0, 'exposition', 0], ['exposition', 1, 'verwundbarkeit', 0], ['verwundbarkeit', 1, 'reaktion', 0], ['reaktion', 1, 'gefahr', 1]];
  const WINKEL = { gefahr: -90, exposition: 0, verwundbarkeit: 90, reaktion: 180 };

  const RECHTS = {
    ar4: { titel: 'IPCC AR4 · 2007', formel: 'V = f(E, S, A)', zeilen: ['Vulnerabilität ist die zentrale Kategorie.', 'Exposition, Sensitivität und', 'Anpassungskapazität sind ihre Teile.', 'Risiko kommt nur am Rande vor.'] },
    srex: { titel: 'IPCC SREX · 2012', formel: 'Klimarisiko = Katastrophenrisiko', zeilen: ['Risiko besteht aus Gefahr, Exposition', 'und Verwundbarkeit. Die Exposition', 'löst sich aus der Vulnerabilität,', 'die Gefahr kommt hinzu.'] },
    ar5: { titel: 'IPCC AR5 · 2014', formel: 'R = H × E × V', zeilen: ['Der AR5 übernimmt die Dreiteilung.', 'Neben dem Klimasystem treiben der', 'sozioökonomische Wandel sowie', 'Normen und Werte das Risiko.'] },
    luecken: { titel: 'Lücken der Risikotriade', formel: '', liste: [['1', 'statisches Produkt'], ['2', 'komplexe Risiken fast nur', 'bei der Gefahr'], ['3', 'Reaktion fehlt als Treiber'], ['4', 'Grenzen: sektoral, zeitlich,', 'räumlich, reaktionsbezogen']] },
    simpson: { titel: 'Simpson et al. · 2021', formel: 'vier Determinanten', zeilen: ['Gefahr, Exposition, Verwundbarkeit', 'und Reaktion sind gleichwertig.', 'In jeder wirken Treiber, etwa die', 'Temperatur oder das Einkommen.'] },
  };

  WK.schaubild.typ('stufenfolge', (spec, ctx) => {
    const R = X.rahmen('stufenfolge');
    X.laden('simpson', R, d => aufbauen(R, spec || {}, ctx, d));
    return R.wrap;
  });

  function aufbauen(R, spec, ctx, daten) {
    const F = X.farben(), rot = F.gesperrt || '#d7191c';
    // Canvas-Farbcode wie in simpson.json, Ersatz nur, falls das Farbschema keinen Abschnitt "schaubild" hat
    const STANDARD = { gefahr: '1', exposition: '2', verwundbarkeit: '6', reaktion: '5' };
    const ERSATZ = { 1: '#fb464c', 2: '#e9973f', 3: '#e0de71', 4: '#44cf6e', 5: '#53dfdd', 6: '#a882ff' };
    const farbe = id => {
      const det = (daten.determinanten || []).find(d => (d.name || '').toLowerCase() === id);
      const code = det && det.farbe ? String(det.farbe) : STANDARD[id];
      return (F.farben || {})[code] || ERSATZ[code] || code;
    };
    const S = { stufe: STUFEN.includes(spec.modus) ? spec.modus : 'ar4' };

    const gruppe = X.gruppe(STUFEN.map((id, i) => [id, KNOPF[id], `Stufe ${i + 1} von ${STUFEN.length}`]), id => setzen(id));
    const weiter = X.knopf('Weiter ›', 'Nächste Stufe', () => setzen(STUFEN[(STUFEN.indexOf(S.stufe) + 1) % STUFEN.length]));
    R.leiste.appendChild(gruppe.el);
    R.leiste.appendChild(U.el('span', { class: 'sb-luecke' }));
    R.leiste.appendChild(weiter);
    R.zweite.remove();

    const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg st-svg', role: 'img', 'aria-label': 'Stufenfolge vom Vulnerabilitätsbegriff des IPCC AR4 zu den vier Determinanten nach Simpson et al.' });
    R.buehne.appendChild(svg);
    const halo = { 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4 };

    // Formen: Einheitskreis, gedreht und gestreckt, Strichstaerke unabhaengig von der Streckung
    const formen = {};
    for (const id of ['verwundbarkeit', 'gefahr', 'exposition', 'reaktion', 'sensitivitaet', 'anpassung']) {
      const det = id in WINKEL, c = det ? farbe(id) : 'var(--fg2)';
      const g = X.s('g', { class: 'st-bew' });
      g.appendChild(X.s('circle', { r: 1, fill: det ? c : 'var(--fg)', 'fill-opacity': det ? 0.2 : 0.07, stroke: c, 'stroke-width': det ? 2.5 : 1.6, 'vector-effect': 'non-scaling-stroke' }));
      svg.appendChild(g);
      formen[id] = g;
    }
    // AR5: Treiber der Risikotriade
    const ar5 = X.s('g', { class: 'st-bew' });
    for (const [x, y, x2, y2, text] of [[112, 52, 134, 82, 'Klimasystem'], [262, 52, 240, 82, 'sozioökonomischer Wandel']]) {
      ar5.appendChild(X.s('line', { x1: x + (x2 - x) * 0.2, y1: y + 6, x2, y2, stroke: 'var(--fg2)', 'stroke-width': 1.5, 'marker-end': 'url(#st-spitze)' }));
      ar5.appendChild(X.s('text', { x, y, 'text-anchor': 'middle', class: 'st-klein' }, text));
    }
    zeilen(ar5, 190, 310, ['Verwundbarkeit umfasst Sensitivität', 'und fehlende Anpassungskapazität'], { 'text-anchor': 'middle', class: 'st-klein' });
    svg.appendChild(ar5);
    // Luecken: Rahmen der Bewertung, Platzhalter fuer die Reaktion, nummerierte Marken
    const lu = X.s('g', { class: 'st-bew' });
    lu.appendChild(X.s('rect', { x: 44, y: 68, width: 282, height: 236, rx: 8, fill: 'none', stroke: rot, 'stroke-width': 1.6, 'stroke-dasharray': '6 5' }));
    lu.appendChild(X.s('text', Object.assign({ x: 52, y: 320, class: 'st-klein', fill: rot }, halo), 'Grenze der Bewertung'));
    lu.appendChild(X.s('circle', { cx: 84, cy: 262, r: 24, fill: 'none', stroke: rot, 'stroke-width': 1.6, 'stroke-dasharray': '4 4' }));
    lu.appendChild(X.s('text', { x: 84, y: 269, 'text-anchor': 'middle', class: 'st-fragezeichen', fill: rot }, '?'));
    lu.appendChild(X.s('text', Object.assign({ x: 84, y: 299, 'text-anchor': 'middle', class: 'st-klein' }, halo), 'Reaktion'));
    for (const [n, x, y] of [['1', 190, 152], ['2', 100, 100], ['3', 104, 242], ['4', 326, 68]]) {
      lu.appendChild(X.s('circle', { cx: x, cy: y, r: 10, fill: rot, stroke: 'var(--bg)', 'stroke-width': 2 }));
      lu.appendChild(X.s('text', { x, y: y + 4.5, 'text-anchor': 'middle', class: 'st-marke' }, n));
    }
    svg.appendChild(lu);
    // Simpson: Treiber in den Blaettern, Wechselwirkungen innerhalb und zwischen den Determinanten, Mitte
    const sim = X.s('g', { class: 'st-bew' });
    const punkt = (id, k) => { const a = WINKEL[id] * Math.PI / 180, [l, q] = TREIBER[k]; return [CX + Math.cos(a) * l - Math.sin(a) * q, CY + Math.sin(a) * l + Math.cos(a) * q]; };
    for (const [a, i, b, j] of QUER) { const [x1, y1] = punkt(a, i), [x2, y2] = punkt(b, j); sim.appendChild(X.s('line', { x1, y1, x2, y2, stroke: 'var(--fg2)', 'stroke-width': 1.3, 'stroke-dasharray': '4 3' })); }
    for (const id of Object.keys(WINKEL)) {
      const c = farbe(id), p = TREIBER.map((_, k) => punkt(id, k));
      for (let k = 0; k + 1 < p.length; k++) sim.appendChild(X.s('line', { x1: p[k][0], y1: p[k][1], x2: p[k + 1][0], y2: p[k + 1][1], stroke: c, 'stroke-width': 1.8 }));
      for (const [x, y] of p) sim.appendChild(X.s('circle', { cx: x, cy: y, r: 4.5, fill: c, stroke: 'var(--bg)', 'stroke-width': 1.5 }));
    }
    sim.appendChild(X.s('circle', { cx: CX, cy: CY, r: 26, fill: 'var(--bg)', stroke: 'var(--fg2)', 'stroke-width': 2 }));
    svg.appendChild(sim);
    // Namen ueber allem
    const namen = {};
    for (const n of NAMEN) {
      const t = X.s('text', Object.assign({ 'text-anchor': 'middle', class: 'st-bew st-name' }, halo));
      svg.appendChild(t);
      namen[n.id] = t;
    }
    const defs = X.s('defs');
    const marker = X.s('marker', { id: 'st-spitze', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    marker.appendChild(X.s('path', { d: 'M0,0 L10,5 L0,10 z', fill: 'var(--fg2)' }));
    defs.appendChild(marker);
    svg.insertBefore(defs, svg.firstChild);
    const rechts = X.s('g');
    svg.appendChild(rechts);

    function zeilen(ziel, x, y, liste, attrs, abstand) {
      const t = X.s('text', Object.assign({ x, y }, attrs || {}));
      liste.forEach((z, i) => t.appendChild(X.s('tspan', { x, dy: i ? (abstand || 13) : 0 }, z)));
      ziel.appendChild(t);
      return t;
    }
    function setzen(id) {
      S.stufe = id;
      gruppe.setzen(id);
      weiter.textContent = id === STUFEN[STUFEN.length - 1] ? 'Von vorn ›' : 'Weiter ›';
      for (const [fid, g] of Object.entries(formen)) {
        const z = FORM[fid][id] || weg(190, 262);
        g.style.transform = `translate(${z[0]}px, ${z[1]}px) rotate(${z[2]}deg) scale(${z[3]}, ${z[4]})`;
        g.style.opacity = z[5];
      }
      ar5.style.opacity = id === 'ar5' ? 1 : 0;
      lu.style.opacity = id === 'luecken' ? 1 : 0;
      sim.style.opacity = id === 'simpson' ? 1 : 0;
      for (const n of NAMEN) {
        const t = namen[n.id], pos = n.pos[id];
        const text = typeof n.text === 'function' ? n.text(id) : n.text;
        t.textContent = '';
        if (Array.isArray(text)) text.forEach((z, i) => t.appendChild(X.s('tspan', { x: 0, dy: i ? 13 : 0 }, z)));
        else t.textContent = text;
        t.classList.toggle('st-name-klein', !!(n.klein && n.klein[id]));
        if (pos) t.style.transform = `translate(${pos[0]}px, ${pos[1] + 4}px)`;
        t.style.opacity = pos ? 1 : 0;
      }
      rechtsZeichnen(id);
      info(id);
    }
    function rechtsZeichnen(id) {
      rechts.innerHTML = '';
      const r = RECHTS[id], i = STUFEN.indexOf(id);
      rechts.appendChild(X.s('text', { x: TX, y: 40, class: 'st-titel' }, r.titel));
      rechts.appendChild(X.s('text', { x: TX, y: 58, class: 'st-klein' }, `Stufe ${i + 1} von ${STUFEN.length}`));
      if (r.formel) rechts.appendChild(X.s('text', { x: TX, y: 92, class: 'st-formel' }, r.formel));
      if (r.zeilen) zeilen(rechts, TX, r.formel ? 124 : 96, r.zeilen, { class: 'st-text' }, 17);
      if (r.liste) {
        let y = 92;
        for (const [n, ...text] of r.liste) {
          rechts.appendChild(X.s('circle', { cx: TX + 9, cy: y - 4, r: 9, fill: rot }));
          rechts.appendChild(X.s('text', { x: TX + 9, y: y + 0.5, 'text-anchor': 'middle', class: 'st-marke' }, n));
          zeilen(rechts, TX + 26, y, text, { class: 'st-text' }, 16);
          y += 16 * text.length + 14;
        }
      }
      if (id === 'simpson') {
        const y = 222;
        rechts.appendChild(X.s('line', { x1: TX, x2: TX + 26, y1: y - 4, y2: y - 4, stroke: farbe('gefahr'), 'stroke-width': 1.8 }));
        rechts.appendChild(X.s('circle', { cx: TX, cy: y - 4, r: 4, fill: farbe('gefahr') }));
        rechts.appendChild(X.s('circle', { cx: TX + 26, cy: y - 4, r: 4, fill: farbe('gefahr') }));
        rechts.appendChild(X.s('text', { x: TX + 36, y, class: 'st-klein' }, 'Treiber interagieren innerhalb'));
        rechts.appendChild(X.s('line', { x1: TX, x2: TX + 26, y1: y + 16, y2: y + 16, stroke: 'var(--fg2)', 'stroke-width': 1.3, 'stroke-dasharray': '4 3' }));
        rechts.appendChild(X.s('text', { x: TX + 36, y: y + 20, class: 'st-klein' }, 'und zwischen den Determinanten'));
      }
    }

    function kapitelLink(kid, folie, vorher, nachher) {
      const hb = ctx && ctx.handbuch, kap = hb && hb.daten && hb.daten.kapitel.find(k => k.id === kid);
      if (!kap) return null;
      const f = kap.folien[folie];
      return U.el('p', { class: 'klein' }, vorher, U.el('button', { type: 'button', class: 'rw-link', onclick: () => hb.zeigeKapitel(kid, folie) }, f ? f.titel : kap.titel), nachher);
    }
    function info(id) {
      R.info.innerHTML = '';
      const p = (...t) => R.info.appendChild(U.el('p', {}, ...t));
      const klein = t => R.info.appendChild(U.el('p', { class: 'klein' }, t));
      if (id === 'ar4') {
        p('In den IPCC-Berichten bis einschließlich des AR4 spielte Risiko nur eine Nebenrolle. Zentral war die Vulnerabilität, verstanden als Funktion der Exposition gegenüber Klimaänderungen, der Sensitivität eines Systems und seiner Anpassungskapazität.');
        p('Exposition und Anpassungskapazität waren damit Teile der Vulnerabilität selbst. Eine eigenständige Risikodimension war nicht vorgesehen.');
        klein('Nach Simpson et al. 2021, S. 494, und Viner et al. 2020, S. 2.');
      } else if (id === 'srex') {
        p('Der IPCC-Sonderbericht zu Extremereignissen setzte Klimarisiko mit Katastrophenrisiko gleich und zerlegte es in drei Komponenten: Gefahr, Exposition und Verwundbarkeit. Die Exposition steht damit neben der Verwundbarkeit und nicht mehr in ihr.');
        p('Schon der SREX betonte, dass sich Exposition und Verwundbarkeit verändern. Wer diese Dynamik abbildet, kann Anpassung und Risikomanagement besser gestalten.');
        klein('Nach Field et al. 2012 und Viner et al. 2020.');
      } else if (id === 'ar5') {
        p('Der AR5 übernahm die Dreiteilung und entwickelte sie weiter. Risiko hängt danach vom sich wandelnden Klimasystem ab, aber auch vom sozioökonomischen Wandel und von möglichen Veränderungen gesellschaftlicher Normen und Werte. Formal lässt sich das als Produkt R = H × E × V schreiben.');
        p('Die Verwundbarkeit umfasst nach dem IPCC-Glossar die Sensitivität oder Schadensanfälligkeit und das Fehlen von Bewältigungs- und Anpassungskapazität.');
        klein('Nach Viner et al. 2020.');
      } else if (id === 'luecken') {
        p('Die Risikotriade war ein Fortschritt gegenüber dem AR4. Nachfolgende Arbeiten sehen aber vier Lücken:');
        R.info.appendChild(U.el('ol', { class: 'st-liste' },
          U.el('li', {}, 'Das Produkt dreier Komponenten bildet die dynamische und emergente Natur von Risiken nur unzureichend ab. Die Gleichung stammt aus der Katastrophenrisikoforschung mit deutlich kürzeren Zeithorizonten als Klimarisikobewertungen über Jahrzehnte.'),
          U.el('li', {}, 'In drei IPCC-Sonderberichten werden komplexe Risikobegriffe fast nur auf die Gefahr angewendet. Das IPCC hat nur zwei Glossarbegriffe dafür, Compound Risk und Emergent Risk.'),
          U.el('li', {}, 'Wechselwirkungen zwischen Treibern der Verwundbarkeit oder der Exposition und die Rolle menschlicher Reaktionen als eigene Risikotreiber werden nicht systematisch berücksichtigt.'),
          U.el('li', {}, 'Bewertungen zerlegen Risiken entlang sektoraler, zeitlicher, räumlicher und reaktionsbezogener Grenzen. Wechselwirkungen über diese Grenzen hinweg gehen dabei verloren.')));
        klein('Nach Viner et al. 2020, S. 3, und Simpson et al. 2021.');
      } else {
        p('Simpson et al. setzen vier gleichwertige Determinanten an: Gefahr, Exposition, Verwundbarkeit und Reaktion. In jeder wirken einzelne Treiber, etwa die Temperatur in der Gefahr oder das Einkommen in der Verwundbarkeit. Treiber können innerhalb einer Determinante und über Determinanten hinweg interagieren.');
        p('Die Reaktion ist neu. Anpassung, Minderung und auch Untätigkeit sind nicht nur Folge einer Risikobewertung, sondern verändern das Risiko selbst. Simpson et al. ordnen Bewertungen in drei Kategorien wachsender Komplexität: ein Treiber je Determinante, mehrere interagierende Treiber und interagierende Risiken.');
        const l = kapitelLink('theorie-klimarisiken', 1, 'Die Blüte mit den Treibern der Arbeit und ihren Ergebnissen im Landkreis zeigt die Folie ', '.');
        if (l) R.info.appendChild(l);
        klein('Nach Simpson et al. 2021, S. 489 und 493 f. Lage der Treiber schematisch.');
      }
    }

    // Startzustand ohne Animation setzen, danach Uebergaenge einschalten
    svg.classList.add('st-ruhig');
    setzen(S.stufe);
    requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.remove('st-ruhig')));
  }
})();
