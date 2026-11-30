/* Modus "Wechselwirkungen" der Simpson-Bluete: interaktive Fassung der Abbildung der Arbeit (Fassung C) mit den
   Positionen und Pfeilwegen aus simpson.json -> wechselwirkungen (Datenkoordinaten wie im Notebook, y nach oben).
   Innerhalb einer Determinante Compound bi oder uni in der Blattfarbe und Aggregation mit Pluszeichen, zwischen den
   Determinanten gestrichelt ohne Spitze nach Simpson et al. 2021, Abb. 3B. Pfeile, die auf eine Determinante als
   Ganzes wirken, enden wie im Notebook am ersten sichtbaren Punkt des Zielblatts. */
WK.simpsonWechsel = (() => {
  const NS = 'http://www.w3.org/2000/svg', U = WK.util;
  const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; };
  const B = 640;

  function bauen(d, ctx, info, farbe) {
    const W = d.wechselwirkungen, hb = ctx && ctx.handbuch;
    const [x0, x1] = W.bereich.x, [y0, y1] = W.bereich.y;
    const k = B / (x1 - x0), H = Math.round((y1 - y0) * k);
    const P = ([x, y]) => [(x - x0) * k, (y1 - y) * k];
    const rB = W.blase_radius * k;
    const detVon = new Map(), treiber = new Map();
    for (const det of d.determinanten) for (const t of det.treiber) { detVon.set(t.id, det); treiber.set(t.id, t); }
    const detById = new Map(d.determinanten.map(x => [x.id, x]));
    const name = id => { const t = treiber.get(id); return t ? `${id} ${t.name}` : id; };

    // Blattgeometrie wie blatt_zentrum, blatt_winkel und im_blatt im Notebook
    const geo = b => { const n = Math.hypot(b.richtung[0], b.richtung[1]); return { c: [W.mitte[0] + W.blatt_abstand * b.richtung[0] / n, W.mitte[1] + W.blatt_abstand * b.richtung[1] / n], w: Math.atan2(b.richtung[1], b.richtung[0]) }; };
    const imBlatt = (b, x, y) => { const g = geo(b), dx = x - g.c[0], dy = y - g.c[1]; const sa = dx * Math.cos(g.w) + dy * Math.sin(g.w), ta = -dx * Math.sin(g.w) + dy * Math.cos(g.w); return (sa / W.blatt_halbachsen[0]) ** 2 + (ta / W.blatt_halbachsen[1]) ** 2 < 1; };
    const sichtbar = (id, x, y) => {
      const i = W.blaetter.findIndex(b => b.id === id);
      if (i < 0 || !imBlatt(W.blaetter[i], x, y)) return false;
      for (let j = i + 1; j < W.blaetter.length; j++) if (imBlatt(W.blaetter[j], x, y)) return false;
      return Math.hypot(x - W.mitte[0], y - W.mitte[1]) > W.mitte_radius;
    };

    const svg = s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg sw-svg', role: 'img', 'aria-label': 'Wechselwirkungen der Treiber in den vier Determinanten' });
    const gBlatt = s('g'), gGruppe = s('g'), gLinie = s('g'), gTreiber = s('g'), gOben = s('g');
    [gBlatt, gGruppe, gLinie, gTreiber, gOben].forEach(g => svg.appendChild(g));
    const elemente = [];   // {el, treiber:[ids], det:[ids]} fuer Hervorhebung

    // Blaetter in der Zeichenreihenfolge der Abbildung
    for (const b of W.blaetter) {
      const det = detById.get(b.id); if (!det) continue;
      const g = geo(b), [cx, cy] = P(g.c), c = farbe(det.farbe);
      const el = s('g', { class: 'sw-blatt', tabindex: 0, role: 'button', 'aria-label': det.name });
      el.appendChild(s('ellipse', { cx, cy, rx: W.blatt_halbachsen[0] * k, ry: W.blatt_halbachsen[1] * k, transform: `rotate(${-g.w * 180 / Math.PI} ${cx} ${cy})`, fill: c, 'fill-opacity': 0.2, stroke: c, 'stroke-width': 2.5 }));
      el.addEventListener('click', ev => { ev.stopPropagation(); zeigeDet(det.id); });
      el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); zeigeDet(det.id); } });
      gBlatt.appendChild(el);
      elemente.push({ el, treiber: det.treiber.map(t => t.id), det: [det.id], blatt: true });
      const [nx, ny] = P(b.name_pos);
      gOben.appendChild(s('text', { x: nx, y: ny + 6, 'text-anchor': b.name_rechts ? 'end' : 'start', class: 'sbx-blatt-name' }, det.name));
    }
    // Mitte
    const [mx, my] = P(W.mitte);
    gOben.appendChild(s('circle', { cx: mx, cy: my, r: W.mitte_radius * k, fill: 'var(--bg)', stroke: 'var(--fg2)', 'stroke-width': 2 }));
    (W.mitte_text || ['Risiko']).forEach((z, i, a) => gOben.appendChild(s('text', { x: mx, y: my + 5 + (i - (a.length - 1) / 2) * 16, 'text-anchor': 'middle', class: 'sw-mitte' }, z)));

    // Gruppenflaechen
    const halb = rB + W.gruppe_rand * k;
    const gruppenPunkte = new Map();
    for (const gr of W.gruppen || []) {
      const pts = gr.treiber.filter(id => W.positionen[id]).map(id => P(W.positionen[id]));
      if (!pts.length) continue;
      gruppenPunkte.set(gr.name, pts);
      const c = farbe(detVon.get(gr.treiber[0]).farbe);
      const el = pts.length === 1
        ? s('circle', { cx: pts[0][0], cy: pts[0][1], r: halb, fill: c, 'fill-opacity': 0.22, class: 'sw-gruppe' })
        : s('path', { d: 'M' + pts.map(p => p.join(',')).join(' L'), stroke: c, 'stroke-opacity': 0.22, 'stroke-width': 2 * halb, 'stroke-linecap': 'round', fill: 'none', class: 'sw-gruppe' });
      el.appendChild(s('title', {}, gr.name));
      gGruppe.appendChild(el);
      elemente.push({ el, treiber: gr.treiber, det: [detVon.get(gr.treiber[0]).id] });
    }

    // Polylinie eines Pfeils in Datenkoordinaten
    function abtasten(pf) {
      if (pf.pfad) {
        const pts = []; let akt = null;
        for (const [cmd, p] of pf.pfad) {
          if (cmd === 'M') { akt = p[0]; pts.push(akt); }
          else if (cmd === 'L') { akt = p[0]; pts.push(akt); }
          else if (cmd === 'C') {
            const [a, b, c] = p, q0 = akt;
            for (let i = 1; i <= 40; i++) { const t = i / 40, u = 1 - t; pts.push([u * u * u * q0[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * c[0], u * u * u * q0[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * c[1]]); }
            akt = c;
          }
        }
        return pts;
      }
      const a = W.positionen[pf.von], b = pf.nach ? W.positionen[pf.nach] : pf.anker, pts = [];
      for (let i = 0; i <= 80; i++) pts.push([a[0] + (b[0] - a[0]) * i / 80, a[1] + (b[1] - a[1]) * i / 80]);
      return pts;
    }
    // Polylinie ausserhalb eines Kreises (am Anfang oder am Ende), Schnittpunkt linear interpoliert
    function kappen(pts, c, r, amAnfang) {
      const aussen = p => Math.hypot(p[0] - c[0], p[1] - c[1]) >= r;
      const liste = amAnfang ? pts : pts.slice().reverse();
      let i = 0; while (i < liste.length && !aussen(liste[i])) i++;
      if (i === 0 || i >= liste.length) return pts;
      const a = liste[i - 1], b = liste[i];
      let lo = 0, hi = 1;
      for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2, p = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]; if (aussen(p)) hi = m; else lo = m; }
      const rest = [[a[0] + (b[0] - a[0]) * hi, a[1] + (b[1] - a[1]) * hi], ...liste.slice(i)];
      return amAnfang ? rest : rest.reverse();
    }
    // endet ein gezeichneter Pfad vor der Blase, wird er entlang der Endrichtung bis an ihren Rand verlaengert
    function verlaengern(pts, c, r) {
      const e = pts[pts.length - 1], v = pts[pts.length - 2];
      if (Math.hypot(e[0] - c[0], e[1] - c[1]) <= r) return pts;
      const l = Math.hypot(e[0] - v[0], e[1] - v[1]); if (!l) return pts;
      const dx = (e[0] - v[0]) / l, dy = (e[1] - v[1]) / l, fx = e[0] - c[0], fy = e[1] - c[1];
      const b = fx * dx + fy * dy, q = fx * fx + fy * fy - r * r, disk = b * b - q;
      if (disk < 0) return pts;
      const t = -b - Math.sqrt(disk);
      return t > 0 ? pts.concat([[e[0] + dx * t, e[1] + dy * t]]) : pts;
    }
    const spitze = (ziel, pts, c) => {
      const e = pts[pts.length - 1]; let j = pts.length - 2;
      while (j > 0 && Math.hypot(e[0] - pts[j][0], e[1] - pts[j][1]) < 8) j--;
      const v = pts[j], l = Math.hypot(e[0] - v[0], e[1] - v[1]) || 1, ux = (e[0] - v[0]) / l, uy = (e[1] - v[1]) / l;
      const bx = e[0] - ux * 9, by = e[1] - uy * 9;
      ziel.appendChild(s('path', { d: `M${e[0]},${e[1]} L${bx - uy * 4.5},${by + ux * 4.5} L${bx + uy * 4.5},${by - ux * 4.5} Z`, fill: c }));
    };
    const rand = (W.blase_radius + 0.05);

    for (const pf of W.pfeile || []) {
      if (!W.positionen[pf.von]) continue;
      let pts = abtasten(pf);
      pts = kappen(pts, W.positionen[pf.von], rand, true);
      if (pf.nach && W.positionen[pf.nach]) {
        if (pf.pfad) pts = verlaengern(pts, W.positionen[pf.nach], rand);
        pts = kappen(pts, W.positionen[pf.nach], rand, false);
      } else if (pf.ziel) {
        const i = pts.findIndex((p, n) => n > 0 && sichtbar(pf.ziel, p[0], p[1]));
        if (i > 0) pts = pts.slice(0, i + 1);
      }
      const sp = pts.map(P);
      const zwischen = pf.art === 'zwischen';
      const c = zwischen ? 'var(--fg)' : farbe(detVon.get(pf.von).farbe);
      const g = s('g', { class: 'sw-pfeil', tabindex: 0, role: 'button', 'aria-label': satz(pf) });
      const dpfad = 'M' + sp.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' L');
      // Spitzen innerhalb der Determinante: Linie um die Spitze kuerzen, damit sie nicht uebersteht
      let linie = sp;
      if (!zwischen) {
        const kuerzen = q => { const e = q[q.length - 1], v = q[q.length - 2], l = Math.hypot(e[0] - v[0], e[1] - v[1]) || 1; return q.slice(0, -1).concat([[e[0] - (e[0] - v[0]) / l * 7, e[1] - (e[1] - v[1]) / l * 7]]); };
        linie = kuerzen(linie);
        if (pf.art === 'bi') linie = kuerzen(linie.slice().reverse()).reverse();
      }
      g.appendChild(s('path', { d: 'M' + linie.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' L'), fill: 'none', stroke: c, 'stroke-width': zwischen ? 1.7 : 2.2, 'stroke-dasharray': zwischen ? '7 5' : null, class: 'sw-strich' }));
      if (!zwischen) { spitze(g, sp, c); if (pf.art === 'bi') spitze(g, sp.slice().reverse(), c); }
      g.appendChild(s('path', { d: dpfad, fill: 'none', stroke: 'transparent', 'stroke-width': 14, class: 'sw-treffer' }));
      g.addEventListener('click', ev => { ev.stopPropagation(); zeigeVerbindung(pf); });
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); zeigeVerbindung(pf); } });
      gLinie.appendChild(g);
      elemente.push({ el: g, treiber: [pf.von, pf.nach].filter(Boolean), det: [detVon.get(pf.von).id, pf.ziel || (pf.nach && detVon.get(pf.nach).id)].filter(Boolean), pf });
    }

    // Pluszeichen mit Linien zu den Partnern (Gruppe oder Treiber)
    for (const pl of W.plus || []) {
      const [px, py] = P(pl.pos);
      const ids = [];
      const g = s('g', { class: 'sw-plus', tabindex: 0, role: 'button', 'aria-label': pl.satz || 'Aggregation' });
      let c = 'var(--fg)';
      for (const ziel of pl.verbindet) {
        let pts = gruppenPunkte.get(ziel), r = halb + 3;
        if (pts) ids.push(...(W.gruppen.find(x => x.name === ziel).treiber));
        else if (W.positionen[ziel]) { pts = [P(W.positionen[ziel])]; r = rB + 3; ids.push(ziel); }
        else continue;
        c = farbe(detVon.get(ids[ids.length - 1]).farbe);
        // naechster Punkt auf der Gruppenachse
        let best = null;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
          const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
          const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
          const q = [a[0] + dx * t, a[1] + dy * t], dist = Math.hypot(px - q[0], py - q[1]);
          if (!best || dist < best.dist) best = { q, dist };
        }
        if (best.dist <= r + 10) continue;
        const ux = (best.q[0] - px) / best.dist, uy = (best.q[1] - py) / best.dist;
        g.appendChild(s('line', { x1: px + ux * 11, y1: py + uy * 11, x2: best.q[0] - ux * r, y2: best.q[1] - uy * r, stroke: c, 'stroke-width': 1.6 }));
      }
      g.appendChild(s('circle', { cx: px, cy: py, r: 12, fill: 'transparent' }));
      g.appendChild(s('text', { x: px, y: py + 8, 'text-anchor': 'middle', class: 'sw-plus-zeichen', fill: c }, '+'));
      g.addEventListener('click', ev => { ev.stopPropagation(); zeigePlus(pl); });
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); zeigePlus(pl); } });
      gLinie.appendChild(g);
      elemente.push({ el: g, treiber: ids, det: [...new Set(ids.map(id => detVon.get(id).id))], pl });
    }

    // Treiber
    const treiberEl = new Map();
    for (const [id, p] of Object.entries(W.positionen)) {
      const det = detVon.get(id); if (!det) continue;
      const [x, y] = P(p), c = farbe(det.farbe), t = treiber.get(id);
      const g = s('g', { class: 'sbx-treiber' + (t.karte ? ' mit-karte' : ''), tabindex: 0, role: 'button', 'aria-label': name(id) });
      g.appendChild(s('circle', { cx: x, cy: y, r: rB, fill: 'var(--bg)', stroke: c, 'stroke-width': 2.4 }));
      g.appendChild(s('text', { x, y: y + 5, 'text-anchor': 'middle', class: 'sbx-treiber-id sw-kuerzel' }, id));
      if (t.karte) g.appendChild(s('text', { x: x + rB * 0.72, y: y - rB * 0.6, class: 'sb-symbol', 'text-anchor': 'middle' }, '◉'));
      g.addEventListener('click', ev => { ev.stopPropagation(); zeigeTreiber(id); });
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); zeigeTreiber(id); } });
      gTreiber.appendChild(g);
      treiberEl.set(id, g);
    }
    svg.addEventListener('click', () => zuruecksetzen());

    // Saetze
    function satz(pf) {
      if (pf.satz) return pf.satz;
      if (pf.art === 'uni') return `${name(pf.von)} bedingt ${name(pf.nach)}.`;
      return `${name(pf.von)} und ${name(pf.nach)} verstärken sich wechselseitig.`;
    }
    const ART = { bi: 'Compound, wechselseitig', uni: 'Compound, gerichtet', zwischen: 'Verbindung zwischen den Determinanten' };
    function hervorheben(fn, gewaehlt) {
      svg.classList.toggle('sb-fokus', !!fn);
      for (const e of elemente) e.el.classList.toggle('sb-teil', !!fn && fn(e));
      for (const [id, g] of treiberEl) { g.classList.toggle('sb-teil', !!fn && (id === gewaehlt || elemente.some(e => !e.blatt && fn(e) && e.treiber.includes(id)))); g.classList.toggle('sb-gewaehlt', id === gewaehlt); }
    }
    const kopf = () => { const k2 = U.el('div', { class: 'sb-info-kopf' }); k2.appendChild(U.el('button', { type: 'button', onclick: () => zuruecksetzen() }, '‹ Übersicht')); return k2; };
    function liste(eintraege) {
      if (!eintraege.length) return U.el('p', { class: 'klein' }, 'In der Abbildung der Arbeit hat dieser Treiber keine eigene Wechselwirkung.');
      return U.el('ul', { class: 'sw-liste' }, ...eintraege.map(([art, text]) => U.el('li', {}, U.el('span', { class: 'klein' }, art + ': '), text)));
    }
    function zeigeTreiber(id) {
      const t = treiber.get(id), det = detVon.get(id);
      hervorheben(e => e.treiber.includes(id), id);
      info.innerHTML = '';
      const k2 = kopf();
      if (t.karte && hb) k2.insertBefore(U.el('button', { type: 'button', class: 'aktiv', onclick: () => hb.karteZeigen(t.karte) }, '◉ Karte zu diesem Treiber'), k2.firstChild);
      info.appendChild(k2);
      info.appendChild(U.el('p', {}, U.el('strong', {}, `${id} · ${t.name}`), U.el('span', { class: 'klein' }, ` (${det.name})`)));
      if (t.text) info.appendChild(U.el('p', {}, t.text));
      const e = [];
      for (const pf of W.pfeile) if (pf.von === id || pf.nach === id) e.push([ART[pf.art], satz(pf)]);
      for (const pl of W.plus) { const el = elemente.find(x => x.pl === pl); if (el && el.treiber.includes(id)) e.push(['Aggregation', pl.satz]); }
      info.appendChild(liste(e));
      if (t.karte && hb && hb.karteFolgt) hb.karteZeigen(t.karte);
    }
    function zeigeVerbindung(pf) {
      hervorheben(e => e.pf === pf);
      info.innerHTML = '';
      info.appendChild(kopf());
      info.appendChild(U.el('p', {}, U.el('span', { class: 'klein' }, ART[pf.art] + ': '), satz(pf)));
      if (pf.art === 'zwischen') info.appendChild(U.el('p', { class: 'klein' }, 'Zwischen den Determinanten zeigt die Abbildung nur, dass eine Verbindung besteht. Richtung und Wirkung stehen im Wirkgefüge der Reaktion.'));
    }
    function zeigePlus(pl) {
      hervorheben(e => e.pl === pl);
      info.innerHTML = '';
      info.appendChild(kopf());
      info.appendChild(U.el('p', {}, U.el('span', { class: 'klein' }, 'Aggregation: '), pl.satz));
      if (pl.verbindet.some(v => gruppenPunkte.has(v))) info.appendChild(U.el('p', { class: 'klein' }, 'Das Belastungsprofil überlagert die drei Gefahren paarweise. Eine Kante liegt in allen drei obersten Dezilen.'));
    }
    function zeigeDet(detId) {
      const det = detById.get(detId);
      hervorheben(e => e.det.includes(detId));
      info.innerHTML = '';
      info.appendChild(kopf());
      info.appendChild(U.el('p', {}, U.el('strong', {}, det.name)));
      const e = [];
      for (const pf of W.pfeile) { const el = elemente.find(x => x.pf === pf); if (el && el.det.includes(detId)) e.push([ART[pf.art], satz(pf)]); }
      for (const pl of W.plus) { const el = elemente.find(x => x.pl === pl); if (el && el.det.includes(detId)) e.push(['Aggregation', pl.satz]); }
      info.appendChild(liste(e));
    }
    function legende() {
      const zeile = (svgInhalt, text) => U.el('span', { class: 'sw-leg' }, (() => { const l = s('svg', { viewBox: '0 0 34 14', width: 34, height: 14 }); svgInhalt(l); return l; })(), text);
      const c = farbe((d.determinanten[0] || {}).farbe);
      const pf = (l, beide) => { l.appendChild(s('line', { x1: beide ? 7 : 2, y1: 7, x2: 26, y2: 7, stroke: c, 'stroke-width': 2 })); l.appendChild(s('path', { d: 'M32,7 L24,3 L24,11 Z', fill: c })); if (beide) l.appendChild(s('path', { d: 'M2,7 L10,3 L10,11 Z', fill: c })); };
      return U.el('div', { class: 'sw-legende' },
        zeile(l => pf(l, true), 'Compound, wechselseitig'),
        zeile(l => pf(l, false), 'Compound, gerichtet'),
        zeile(l => l.appendChild(s('text', { x: 17, y: 13, 'text-anchor': 'middle', class: 'sw-plus-zeichen', fill: c, style: 'font-size:16px' }, '+')), 'Aggregation'),
        zeile(l => l.appendChild(s('line', { x1: 3, y1: 7, x2: 31, y2: 7, stroke: c, 'stroke-opacity': 0.3, 'stroke-width': 10, 'stroke-linecap': 'round' })), 'Gruppe einer Gefahr'),
        zeile(l => l.appendChild(s('line', { x1: 1, y1: 7, x2: 33, y2: 7, stroke: 'var(--fg)', 'stroke-width': 1.7, 'stroke-dasharray': '6 4' })), 'zwischen den Determinanten'));
    }
    function zuruecksetzen() {
      hervorheben(null, null);
      info.innerHTML = '';
      info.appendChild(U.el('p', { class: 'hinweis' }, W.hinweis || ''));
      info.appendChild(legende());
      info.appendChild(U.el('p', { class: 'klein' }, 'Wie die Abbildung zur Interaktion der Determinanten in den Ergebnissen der Arbeit. Beschattung B und materielle Anfälligkeit M stehen dort nicht. Interaktionstypen nach Simpson et al. 2021, S. 493 f.'));
    }
    return { svg, zuruecksetzen };
  }
  return { bauen };
})();
