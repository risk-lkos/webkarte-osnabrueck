/* Schaubild "risikomatrix": Risikomatrix nach Berdica (2002, S. 118 f.). Waagerecht die Wahrscheinlichkeit eines
   Vorfalls, senkrecht seine Konsequenz, je in fuenf Stufen. Die Diagonale von oben links nach unten rechts ist die
   Frontlinie. Modi: "matrix" ordnet Ereignisse ein, "strategien" zeigt Fail-Safe und Safe-Fail als Verschiebung,
   "konditional" laesst die Wahrscheinlichkeit weg und projiziert alles auf die Konsequenzachse. Die Lage der
   Ereignisse ist schematisch, Unfall unten rechts und Bruecke oben links folgen Berdica. */
(() => {
  const X = WK.sbx, U = WK.util;
  const B = 640, H = 348, MX = 76, MY = 34, Z = 54, M = 5 * Z, AX = MX + M + 62, LX = MX + M + 34;
  const px = p => MX + p * M, py = c => MY + (1 - c) * M;
  const FS = 0.3, SF = 0.35;   // schematische Faktoren: Fail-Safe senkt die Wahrscheinlichkeit, Safe-Fail die Konsequenz

  const EREIGNISSE = [
    { id: 'unfall', name: 'Kleiner Unfall', p: 0.9, c: 0.08, links: true },
    { id: 'bruecke', name: 'Brückeneinsturz', p: 0.08, c: 0.9 },
    { id: 'extrem', name: 'Extremwetter im Landkreis', kurz: 'Extremwetter', p: 0.275, von: 0.1, bis: 0.45, c: 0.68 },
    { id: 'anschlag', name: 'Anschlag', p: null, c: 0.8, nurKonditional: true },
  ];
  const TEXT = {
    unfall: 'Der alltägliche kleine Unfall passiert oft und hat geringe Folgen. Berdica ordnet ihn unten rechts ein.',
    bruecke: 'Ein Brückeneinsturz ist höchst unwahrscheinlich und hat schwere Folgen. Berdica ordnet ihn oben links ein.',
    extrem: 'Starkregen, Flusshochwasser und Hitze im Landkreis. Ihre Eintrittswahrscheinlichkeit ist schwer zu beziffern, deshalb steht hier ein Bereich statt eines Punkts. Ihre Konsequenzen können erheblich sein. Damit liegen sie auf der Diagonale, die die Arbeit interessiert. Eine Wahrscheinlichkeit aus historischen Daten setzt gleichbleibende Bedingungen voraus. Der Klimawandel verändert die Eintrittsmuster und schiebt den Bereich nach rechts.',
    anschlag: 'Für einen Anschlag lässt sich keine sinnvolle Wahrscheinlichkeit angeben. Berdica nennt ihn als Beispiel dafür, dass es nicht immer passt, über Wahrscheinlichkeiten zu sprechen. Umso wichtiger ist es, die Konsequenzen zu minimieren.',
  };
  const STRATEGIE = {
    bruecke: 'Beim Brückeneinsturz ist die Wahrscheinlichkeit schon sehr klein. Der Pfeil nach links bleibt kurz, den sichtbaren Unterschied macht die Senkung der Folgen.',
    unfall: 'Beim kleinen Unfall sind die Folgen schon gering. Hier wirkt vor allem die Senkung der Häufigkeit.',
    extrem: 'Beim Extremwetter wirken beide Wege. Fail-Safe heißt etwa, Durchlässe und Bauwerke für größere Ereignisse zu bemessen. Safe-Fail heißt, Ausweichrouten vorzuhalten, die die Folgen einer Sperrung auffangen.',
  };
  const ZONE = {
    front: 'Frontlinie: Auf der Diagonale von oben links nach unten rechts liegen die Fälle, um die es Berdica geht.',
    gering: 'Unterhalb der Diagonale, zur Ecke unten links hin: Ereignisse mit geringer Wahrscheinlichkeit und geringer Konsequenz sind kein Problem.',
    hoch: 'Oberhalb der Diagonale, zur Ecke oben rechts hin: Vorfälle mit hoher Wahrscheinlichkeit und hoher Konsequenz werden in der Regel sehr schnell behoben.',
  };
  function zone(p, c) {
    const i = Math.min(4, Math.floor(p * 5)), j = Math.min(4, Math.floor(c * 5)), s = i + j;
    return { i, j, art: s === 4 ? 'front' : s < 4 ? 'gering' : 'hoch' };
  }
  const ereignis = id => EREIGNISSE.find(e => e.id === id);

  WK.schaubild.typ('risikomatrix', (spec, ctx) => {
    const R = X.rahmen('risikomatrix');
    aufbauen(R, spec || {}, ctx);
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    R.buehne.innerHTML = '';
    const F = X.farben();
    const hf = F.hervorhebung || '#d95f02', rot = F.gesperrt || '#d7191c', gruen = F.fest || '#1b9e77',
      lila = (F.farben || {})['6'] || '#a882ff', gelb = F.aktuell || '#e6ab02';
    const modi = ['matrix', 'strategien', 'konditional'];
    const S = { modus: modi.includes(spec.modus) ? spec.modus : 'matrix', wahl: null, eigen: null, linien: false };
    if (S.modus === 'strategien') S.wahl = 'extrem';

    const modusGruppe = X.gruppe([
      ['matrix', 'Risikomatrix', 'Ereignisse nach Wahrscheinlichkeit und Konsequenz einordnen'],
      ['strategien', 'Fail-Safe und Safe-Fail', 'Zwei Wege, das Risiko eines Vorfalls zu senken'],
      ['konditional', 'Nur Konsequenzen', 'Konditionale Vulnerabilität: die Wahrscheinlichkeit weglassen']], id => modusSetzen(id));
    R.leiste.appendChild(modusGruppe.el);
    let wahlGruppe = null;

    const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg rm-svg', role: 'img', 'aria-label': 'Risikomatrix nach Berdica: Wahrscheinlichkeit gegen Konsequenz' });
    R.buehne.appendChild(svg);
    const g = X.s('g'); svg.appendChild(g);
    svg.addEventListener('click', ev => {
      const q = X.svgPunkt(svg, ev, B, H);
      if (q.x < MX || q.x > MX + M || q.y < MY || q.y > MY + M) return;
      // Rand frei halten, damit Namen und Pfeilbeschriftungen nicht in die Achsenbeschriftung laufen
      const klemmen = (v, a, b) => Math.max(a, Math.min(b, v));
      S.eigen = { p: klemmen((q.x - MX) / M, 0.02, 0.98), c: klemmen(1 - (q.y - MY) / M, 0.06, 0.97) };
      S.wahl = null;
      if (wahlGruppe) wahlGruppe.setzen(null);
      zeichnen();
    });

    function zweiteBauen() {
      R.zweite.innerHTML = '';
      const liste = EREIGNISSE.filter(e => !e.nurKonditional || S.modus === 'konditional');
      wahlGruppe = X.gruppe(liste.map(e => [e.id, e.kurz || e.name, TEXT[e.id]]), id => { S.wahl = id; S.eigen = null; zeichnen(); });
      R.zweite.appendChild(U.el('span', { class: 'rm-hinweis' }, 'Ereignis'));
      R.zweite.appendChild(wahlGruppe.el);
      wahlGruppe.setzen(S.wahl);
      if (S.modus === 'matrix') {
        const cb = U.el('input', { type: 'checkbox' });
        cb.checked = S.linien;
        cb.addEventListener('change', () => { S.linien = cb.checked; zeichnen(); });
        R.zweite.appendChild(U.el('label', { class: 'sbx-regler' }, cb, ' Linien gleichen Produkts'));
      }
      if (S.modus === 'konditional') {
        const k = X.kartenKnopf(ctx, { preset: 'importance_quintil' }, 'Verbindungsbedeutung');
        if (k) R.zweite.appendChild(k);
      }
    }
    function modusSetzen(id) {
      S.modus = id;
      if (id !== 'konditional' && S.wahl === 'anschlag') S.wahl = null;
      if (id === 'strategien' && !S.wahl && !S.eigen) S.wahl = 'extrem';
      modusGruppe.setzen(id);
      zweiteBauen();
      zeichnen();
    }

    // Hilfen fuer Pfeile und mehrzeilige Texte
    function pfeil(ziel, x1, y1, x2, y2, farbe, breite, strich) {
      const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy);
      if (l < 1) return;
      const ux = dx / l, uy = dy / l, k = Math.min(8, l * 0.6);
      ziel.appendChild(X.s('line', { x1, y1, x2: x2 - ux * k, y2: y2 - uy * k, stroke: farbe, 'stroke-width': breite || 2.5, 'stroke-dasharray': strich || null }));
      const bx = x2 - ux * k, by = y2 - uy * k, nx = -uy * k * 0.55, ny = ux * k * 0.55;
      ziel.appendChild(X.s('path', { d: `M${x2},${y2} L${bx + nx},${by + ny} L${bx - nx},${by - ny} Z`, fill: farbe }));
    }
    function zeilen(ziel, x, y, liste, attrs) {
      const t = X.s('text', Object.assign({ x, y }, attrs || {}));
      liste.forEach((z, i) => t.appendChild(X.s('tspan', { x, dy: i ? 15 : 0 }, z)));
      ziel.appendChild(t);
      return t;
    }
    const halo = { 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4 };

    function zeichnen() {
      g.innerHTML = '';
      const kond = S.modus === 'konditional', strat = S.modus === 'strategien';
      const mat = X.s('g', { opacity: kond ? 0.38 : 1 });
      g.appendChild(mat);
      // Zellen, schattiert nach dem Produkt der Stufen wie in Berdicas Abbildung von hell unten links nach dunkel oben rechts
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        const v = (i + 0.5) * (j + 0.5) / 25;
        mat.appendChild(X.s('rect', { x: MX + i * Z, y: MY + (4 - j) * Z, width: Z, height: Z, fill: 'var(--fg)', 'fill-opacity': (0.03 + 0.4 * v).toFixed(3), stroke: 'var(--bg)', 'stroke-width': 2 }));
      }
      // Diagonale von oben links nach unten rechts
      for (let i = 0; i < 5; i++) mat.appendChild(X.s('rect', { x: MX + i * Z + 2, y: MY + i * Z + 2, width: Z - 4, height: Z - 4, rx: 3, fill: hf, 'fill-opacity': 0.12, stroke: hf, 'stroke-width': 2.2 }));
      const fx = MX + 3.45 * Z + 9, fy = MY + 3.45 * Z - 9;
      mat.appendChild(X.s('text', Object.assign({ x: fx, y: fy, 'text-anchor': 'middle', class: 'rm-name', fill: hf, transform: `rotate(45 ${fx} ${fy})` }, halo), 'Frontlinie'));
      // Achsen
      mat.appendChild(X.s('text', { x: MX + M / 2, y: MY + M + 32, 'text-anchor': 'middle', class: 'sbx-achse' }, kond ? 'Wahrscheinlichkeit Pr(X), hier weggelassen' : 'Wahrscheinlichkeit Pr(X) →'));
      mat.appendChild(X.s('text', { x: MX, y: MY + M + 16, class: 'sbx-achse' }, 'gering'));
      mat.appendChild(X.s('text', { x: MX + M, y: MY + M + 16, 'text-anchor': 'end', class: 'sbx-achse' }, 'hoch'));
      g.appendChild(X.s('text', { x: MX - 8, y: MY + M, 'text-anchor': 'end', class: 'sbx-achse' }, 'gering'));
      g.appendChild(X.s('text', { x: MX - 8, y: MY + 10, 'text-anchor': 'end', class: 'sbx-achse' }, 'hoch'));
      const ym = MY + M / 2;
      g.appendChild(X.s('text', { x: 20, y: ym, 'text-anchor': 'middle', class: 'sbx-achse', transform: `rotate(-90 20 ${ym})` }, 'Konsequenz C(X) →'));
      // Linien gleichen Produkts Pr * C = k
      if (S.linien && S.modus === 'matrix') {
        for (const k of [0.072, 0.2, 0.4, 0.64]) {
          let d = '';
          for (let t = 0; t <= 60; t++) { const p = k + (1 - k) * t / 60; d += (t ? 'L' : 'M') + px(p).toFixed(1) + ',' + py(k / p).toFixed(1); }
          g.appendChild(X.s('path', { d, fill: 'none', stroke: 'var(--fg)', 'stroke-width': 1.3, 'stroke-dasharray': '4 4', opacity: 0.75 }));
        }
      }
      // Ereignisse
      const subjekt = S.eigen || (S.wahl && ereignis(S.wahl));
      for (const e of EREIGNISSE) {
        if (e.nurKonditional) continue;
        const ziel = kond ? mat : g, aus = strat && subjekt && subjekt !== e;
        ereignisZeichnen(ziel, e, S.wahl === e.id && !kond, aus ? 0.35 : 1, kond || aus);
      }
      if (S.eigen && !kond) eigenZeichnen(g, S.eigen);
      if (kond) konditionalZeichnen(mat);
      if (strat && subjekt) strategienZeichnen(subjekt);
      if (S.modus === 'matrix') legendeZeichnen();
      if (strat) formelZeichnen();
      info();
    }

    // ohneName: im Modus "konditional" stehen die Namen an der Konsequenzachse
    function ereignisZeichnen(ziel, e, gewaehlt, deckkraft, ohneName) {
      const gg = X.s('g', { opacity: deckkraft });
      ziel.appendChild(gg);
      const x = px(e.p), y = py(e.c);
      if (e.von !== undefined) {
        gg.appendChild(X.s('rect', { x: px(e.von), y: y - 6, width: px(e.bis) - px(e.von), height: 12, rx: 6, fill: lila, 'fill-opacity': 0.3, stroke: lila, 'stroke-width': 1.5 }));
        gg.appendChild(X.s('circle', { cx: x, cy: y, r: 6, fill: lila, stroke: 'var(--bg)', 'stroke-width': 2 }));
        if (!ohneName) gg.appendChild(X.s('text', Object.assign({ x: px(e.von), y: y - 12, class: 'rm-name' }, halo), e.name));
        if (S.modus === 'matrix') {
          pfeil(gg, px(e.bis) + 5, y, px(e.bis) + 36, y, lila, 1.6);
          gg.appendChild(X.s('text', Object.assign({ x: px(e.bis) + 40, y: y + 4, class: 'rm-klein' }, halo), 'Klimawandel'));
        }
      } else {
        gg.appendChild(X.s('circle', { cx: x, cy: y, r: 7, fill: 'var(--fg)', stroke: 'var(--bg)', 'stroke-width': 2 }));
        if (!ohneName) gg.appendChild(X.s('text', Object.assign({ x: e.links ? x - 12 : x + 12, y: y + 4, 'text-anchor': e.links ? 'end' : 'start', class: 'rm-name' }, halo), e.name));
      }
      if (gewaehlt) gg.appendChild(X.s('circle', { cx: x, cy: y, r: 12, fill: 'none', stroke: gelb, 'stroke-width': 2.5 }));
    }
    function eigenZeichnen(ziel, q, ohneName) {
      const x = px(q.p), y = py(q.c), links = q.p > 0.62;
      ziel.appendChild(X.s('circle', { cx: x, cy: y, r: 7, fill: gelb, stroke: 'var(--bg)', 'stroke-width': 2 }));
      if (!ohneName) ziel.appendChild(X.s('text', Object.assign({ x: links ? x - 12 : x + 12, y: y + 4, 'text-anchor': links ? 'end' : 'start', class: 'rm-name' }, halo), 'eigenes Ereignis'));
    }

    function strategienZeichnen(q) {
      const x0 = px(q.p), y0 = py(q.c), xF = px(q.p * FS), yS = py(q.c * SF);
      pfeil(g, x0, y0, xF, y0, rot, 2.6);
      pfeil(g, x0, y0, x0, yS, gruen, 2.6);
      g.appendChild(X.s('circle', { cx: xF, cy: y0, r: 6, fill: 'var(--bg)', stroke: rot, 'stroke-width': 2.2 }));
      g.appendChild(X.s('circle', { cx: x0, cy: yS, r: 6, fill: 'var(--bg)', stroke: gruen, 'stroke-width': 2.2 }));
      // Fail-Safe unter das Pfeilende, ueber dem Ereignis steht sein Name
      // unter das Pfeilende, im unteren Streifen darueber, am linken Rand rechtsbuendig ausser auf Hoehe von "hoch"
      const unten = MY + M - 2, yFS = y0 + 21 > MY + M - 24 ? y0 - 12 : y0 + 21;
      const amRand = xF < MX + 60, anAchse = yFS < MY + 28;
      const ankerFS = !amRand ? 'middle' : anAchse ? 'start' : 'end';
      g.appendChild(X.s('text', Object.assign({ x: ankerFS === 'end' ? xF + 8 : ankerFS === 'start' ? xF - 6 : xF, y: yFS, 'text-anchor': ankerFS, class: 'rm-name', fill: rot }, halo), 'Fail-Safe'));
      // Safe-Fail neben das Pfeilende, bei kurzem Pfeil darunter oder am unteren Rand darueber,
      // damit es nicht in den Namen des Ereignisses oder die Achsenbeschriftung laeuft
      const rechts = x0 > MX + M - 70, kurz = yS - y0 < 24;
      const ySF = !kurz ? yS + 4 : yS + 19 > unten + 8 ? y0 - 12 : yS + 19;
      g.appendChild(X.s('text', Object.assign({ x: rechts ? x0 - 11 : x0 + 11, y: ySF, 'text-anchor': rechts ? 'end' : 'start', class: 'rm-name', fill: gruen }, halo), 'Safe-Fail'));
    }
    function konditionalZeichnen(mat) {
      // Konsequenzachse rechts der Matrix
      g.appendChild(X.s('line', { x1: AX, x2: AX, y1: MY + M, y2: MY + 4, stroke: 'var(--fg)', 'stroke-width': 1.6 }));
      pfeil(g, AX, MY + 14, AX, MY - 2, 'var(--fg)', 1.6);
      g.appendChild(X.s('text', { x: AX, y: MY - 8, 'text-anchor': 'middle', class: 'rm-name' }, 'nur Konsequenz'));
      zeilen(g, AX, MY + M + 16, ['gegeben, das Ereignis', 'tritt ein'], { 'text-anchor': 'middle', class: 'rm-klein' });
      // Anschlag: keine Wahrscheinlichkeit angebbar, also eine Zeile ueber die ganze Breite
      const ya = py(0.8);
      g.appendChild(X.s('line', { x1: MX, x2: MX + M, y1: ya, y2: ya, stroke: 'var(--fg)', 'stroke-width': 1.6, 'stroke-dasharray': '6 4' }));
      g.appendChild(X.s('text', Object.assign({ x: MX + M - 6, y: ya - 7, 'text-anchor': 'end', class: 'rm-klein' }, halo), 'Anschlag: keine Wahrscheinlichkeit angebbar'));
      const punkte = EREIGNISSE.map(e => ({ e, x: e.p === null ? MX + M : px(e.bis !== undefined ? e.bis : e.p), c: e.c, name: e.kurz || e.name, farbe: e.von !== undefined ? lila : 'var(--fg)' }));
      if (S.eigen) punkte.push({ e: null, x: px(S.eigen.p), c: S.eigen.c, name: 'eigenes Ereignis', farbe: gelb });
      if (S.eigen) eigenZeichnen(mat, S.eigen, true);
      // Namen an der Achse mit mindestens 17 px Abstand und unter dem Achsentitel, die Punkte bleiben an ihrer Konsequenz
      const reihe = punkte.map(q => ({ q, y: py(q.c) })).sort((a, b) => a.y - b.y);
      reihe[0].y = Math.max(reihe[0].y, MY + 12);
      for (let i = 1; i < reihe.length; i++) if (reihe[i].y - reihe[i - 1].y < 17) reihe[i].y = reihe[i - 1].y + 17;
      for (const { q, y: yName } of reihe) {
        const y = py(q.c);
        pfeil(g, q.x + 9, y, AX - 9, y, 'var(--fg2)', 1.4, '3 3');
        g.appendChild(X.s('circle', { cx: AX, cy: y, r: 6, fill: q.farbe, stroke: 'var(--bg)', 'stroke-width': 2 }));
        g.appendChild(X.s('text', Object.assign({ x: AX + 12, y: yName + 4, class: 'rm-name' }, halo), q.name));
        if (q.e && S.wahl === q.e.id) g.appendChild(X.s('circle', { cx: AX, cy: y, r: 11, fill: 'none', stroke: gelb, 'stroke-width': 2.5 }));
      }
    }
    function legendeZeichnen() {
      const eintrag = (y, art, text) => {
        if (art === 'front') g.appendChild(X.s('rect', { x: LX, y, width: 18, height: 18, rx: 3, fill: hf, 'fill-opacity': 0.12, stroke: hf, 'stroke-width': 2.2 }));
        else if (art === 'linie') g.appendChild(X.s('line', { x1: LX, x2: LX + 18, y1: y + 9, y2: y + 9, stroke: 'var(--fg)', 'stroke-width': 1.3, 'stroke-dasharray': '4 4' }));
        else g.appendChild(X.s('rect', { x: LX, y, width: 18, height: 18, fill: 'var(--fg)', 'fill-opacity': art === 'hell' ? 0.05 : 0.36 }));
        zeilen(g, LX + 28, y + 13, text, { class: 'rm-legende' });
      };
      eintrag(MY + 4, 'front', ['Frontlinie: die Diagonale', 'von oben links nach unten rechts']);
      eintrag(MY + 56, 'hell', ['selten und harmlos:', 'kein Problem']);
      eintrag(MY + 108, 'dunkel', ['häufig und schwer:', 'wird schnell behoben']);
      if (S.linien) eintrag(MY + 160, 'linie', ['gleiches Produkt Pr · C']);
      zeilen(g, LX, MY + M - 14, ['Ein Klick in die Matrix setzt', 'ein eigenes Ereignis.'], { class: 'rm-klein' });
    }
    function formelZeichnen() {
      const t = X.s('text', { x: LX, y: MY + 14, class: 'rm-formel' });
      t.appendChild(X.s('tspan', {}, 'R(X) = '));
      t.appendChild(X.s('tspan', { fill: rot }, 'Pr(X)'));
      t.appendChild(X.s('tspan', {}, ' · '));
      t.appendChild(X.s('tspan', { fill: gruen }, 'C(X)'));
      g.appendChild(t);
      zeilen(g, LX, MY + 54, ['Fail-Safe'], { class: 'rm-name', fill: rot });
      zeilen(g, LX, MY + 71, ['senkt die Wahrscheinlichkeit,', 'dass etwa eine Brücke versagt'], { class: 'rm-legende' });
      zeilen(g, LX, MY + 124, ['Safe-Fail'], { class: 'rm-name', fill: gruen });
      zeilen(g, LX, MY + 141, ['senkt die Folgen, falls das', 'Versagen doch eintritt'], { class: 'rm-legende' });
      zeilen(g, LX, MY + 194, ['Redundanz und Resilienz', 'wirken über C(X)'], { class: 'rm-legende' });
      zeilen(g, LX, MY + M - 14, ['Pfeile schematisch, ein Klick in', 'die Matrix setzt ein eigenes Ereignis.'], { class: 'rm-klein' });
    }

    function kapitelLink(id, folie, vorher, nachher) {
      const hb = ctx && ctx.handbuch, kap = hb && hb.daten && hb.daten.kapitel.find(k => k.id === id);
      if (!kap) return null;
      const f = kap.folien[folie];
      return U.el('p', { class: 'klein' }, vorher, U.el('button', { type: 'button', class: 'rw-link', onclick: () => hb.zeigeKapitel(id, folie) }, f ? f.titel : kap.titel), nachher);
    }
    function info() {
      R.info.innerHTML = '';
      const p = (...teile) => R.info.appendChild(U.el('p', {}, ...teile));
      const klein = text => R.info.appendChild(U.el('p', { class: 'klein' }, text));
      const e = S.wahl && ereignis(S.wahl);
      if (S.modus === 'matrix') {
        p('Für Berdica setzt sich Risiko aus der Wahrscheinlichkeit eines Vorfalls und seinen Konsequenzen zusammen. Die Matrix ordnet jede Kombination ein. Die Wahrscheinlichkeit wächst nach rechts, die Konsequenz nach oben. Entscheidend ist die Diagonale von oben links nach unten rechts.');
        if (S.eigen) {
          const z = zone(S.eigen.p, S.eigen.c);
          p(U.el('strong', {}, `Eigenes Ereignis, Stufe ${z.i + 1} bei der Wahrscheinlichkeit und ${z.j + 1} bei der Konsequenz. `), ZONE[z.art], ` Das Produkt der Stufen beträgt ${(z.i + 1) * (z.j + 1)} von 25.`);
        } else if (e) p(U.el('strong', {}, e.name + '. '), TEXT[e.id]);
        else p('Ereignisse mit geringer Wahrscheinlichkeit und geringer Konsequenz sind kein Problem. Vorfälle mit hoher Wahrscheinlichkeit und hoher Konsequenz werden in der Regel sehr schnell behoben. Ein Klick in die Matrix setzt ein eigenes Ereignis.');
        if (S.linien) p('Auf einer gestrichelten Linie ist das Produkt Pr · C gleich. Auf der Diagonale reicht das Produkt der Stufen von 5 an den Enden bis 9 in der Mitte. Der kleine Unfall und der Brückeneinsturz liegen im Schema auf derselben Linie. Das Produkt allein unterscheidet sie also nicht.');
        klein('Matrix nach Berdica 2002, S. 118 f. Die Lage der Ereignisse ist schematisch, die Schattierung folgt dem Produkt der Stufen.');
      } else if (S.modus === 'strategien') {
        p('Für Berdica heißt Vulnerabilität senken, die Risiken der Vorfälle zu senken. Dafür gibt es zwei Wege. Fail-Safe senkt die Wahrscheinlichkeit, dass etwa eine Brücke versagt. Safe-Fail senkt die Folgen, falls das Versagen doch eintritt.');
        if (S.eigen) p(U.el('strong', {}, 'Eigenes Ereignis. '), 'Fail-Safe verschiebt es nach links, Safe-Fail nach unten.');
        else if (e && STRATEGIE[e.id]) p(U.el('strong', {}, e.name + '. '), STRATEGIE[e.id]);
        p('Die Netzkonzepte wirken über C(X). Redundanz fängt die Folgen einer Sperrung ab, ein resilientes Netz erholt sich schneller. Die Wahrscheinlichkeit Pr(X) ergibt sich dagegen aus der Gefährdungslage.');
        const l = kapitelLink('theorie-kritis', 3, 'Wie aus Safe-Fail das Leitbild Safe-to-Fail wurde, zeigt die Folie ', '.');
        if (l) R.info.appendChild(l);
        klein('Pfeile schematisch, keine Messwerte. Nach Berdica 2002, S. 119.');
      } else {
        p('Vulnerabilitätsstudien lassen die Eintrittswahrscheinlichkeit meist weg. Für sehr seltene Ereignisse lässt sie sich kaum belastbar schätzen. Erwartungswerte mit so kleinen Wahrscheinlichkeiten sagen dann wenig aus.');
        p('Die konditionale Vulnerabilität fragt nur nach den Folgen, gegeben dass das Ereignis eintritt. Jenelius und Kollegen nennen sie exposure. Die Matrix fällt damit auf die Konsequenzachse zusammen.');
        if (S.eigen) p(U.el('strong', {}, 'Eigenes Ereignis. '), `Es behält nur seine Konsequenz, Stufe ${zone(S.eigen.p, S.eigen.c).j + 1} von 5.`);
        else if (e && e.id === 'extrem') p(U.el('strong', {}, e.name + '. '), 'Aus dem unsicheren Bereich wird ein Punkt. Wie wahrscheinlich das Extremereignis ist, spielt keine Rolle mehr, es zählen nur seine Folgen.');
        else if (e) p(U.el('strong', {}, e.name + '. '), TEXT[e.id]);
        p('So rechnen auch die Indizes der Arbeit. Eine Eintrittswahrscheinlichkeit kommt in ihnen nicht vor. Sie verbinden die Gefahrengröße an der Kante mit ihrer Verbindungsbedeutung. Bei den Wassergefahren beziehen sie sich auf feste Szenarien, beim Starkregen auf das extreme Ereignis mit 100 mm in einer Stunde und beim Flusshochwasser auf das HQextrem.');
        const l = kapitelLink('wasser', 4, 'Wie die beiden Ränge zum Index werden, zeigt die Folie ', '.');
        if (l) R.info.appendChild(l);
        klein('Nach Faturechi und Miller-Hooks 2015, Jenelius et al. 2006 und Berdica 2002, S. 119.');
      }
    }

    modusGruppe.setzen(S.modus);
    zweiteBauen();
    zeichnen();
  }
})();
