/* Schaubild "simpson": die vier Determinanten des Risikos als Bluete (nach Simpson et al. 2021) mit den Treibern der
   Arbeit. Inhalte aus data/handbuch/schaubilder/simpson.json (gepflegt im Vault), Farben ueber die Canvas-Farbcodes
   1 bis 6 aus dem Abschnitt "schaubild" des Farbschemas. Klick auf ein Blatt zeigt Determinante und Ergebnis, Klick
   auf einen Treiber seine Erklaerung und, wo vorhanden, die Kartenansicht. */
(() => {
  const U = WK.util, NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; };
  const W = 640, H = 560, CX = W / 2, CY = H / 2;

  WK.schaubild.typ('simpson', (spec, ctx) => {
    const wrap = U.el('div', { class: 'sb sbx simpson' });
    wrap.appendChild(U.el('p', { class: 'hinweis' }, 'Lade Schaubild …'));
    WK.schaubild.laden(spec.quelle || 'simpson').then(d => aufbauen(wrap, d, ctx, spec || {})).catch(e => { wrap.innerHTML = ''; wrap.appendChild(U.el('p', { class: 'hinweis' }, 'Schaubild nicht verfügbar: ' + (e && e.message ? e.message : e))); });
    return wrap;
  });

  function aufbauen(wrap, d, ctx, spec) {
    const F = WK.stil.schaubild ? WK.stil.schaubild() : {};
    const farbe = c => (F.farben || {})[c] || (U.istHex(c) ? c : F.rand || '#8a8f98');
    const hb = ctx && ctx.handbuch;
    const S = { det: null, treiber: null };
    wrap.innerHTML = '';
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sb-svg sbx-svg', role: 'img', 'aria-label': d.titel || 'Determinanten des Risikos' });
    const gLinien = s('g'), gBlaetter = s('g'), gTreiber = s('g');
    svg.appendChild(gLinien); svg.appendChild(gBlaetter); svg.appendChild(gTreiber);
    const n = d.determinanten.length, blattR = 140, el = new Map(), treiberEl = new Map();
    const winkel = i => (-90 + 360 * i / n) * Math.PI / 180;
    // gestrichelte Verbindungen zwischen den Blaettern (die Determinanten interagieren)
    const spitzen = d.determinanten.map((_, i) => [CX + Math.cos(winkel(i)) * 255, CY + Math.sin(winkel(i)) * 255]);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = spitzen[i], b = spitzen[j];
      const nachbar = (j - i === 1) || (i === 0 && j === n - 1);
      if (!nachbar) continue;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = [CX + (m[0] - CX) * 1.25, CY + (m[1] - CY) * 1.25];
      gLinien.appendChild(s('path', { d: `M ${a[0]} ${a[1]} Q ${k[0]} ${k[1]} ${b[0]} ${b[1]}`, fill: 'none', class: 'sbx-schwelle', 'stroke-dasharray': '6 6', 'stroke-width': 1.6 }));
    }
    d.determinanten.forEach((det, i) => {
      const w = winkel(i), c = farbe(det.farbe), grad = w * 180 / Math.PI;
      const mx = CX + Math.cos(w) * blattR, my = CY + Math.sin(w) * blattR;
      const g = s('g', { class: 'sbx-blatt', tabindex: 0, role: 'button', 'aria-label': det.name });
      g.appendChild(s('ellipse', { cx: mx, cy: my, rx: 128, ry: 98, transform: `rotate(${grad} ${mx} ${my})`, fill: c, 'fill-opacity': 0.2, stroke: c, 'stroke-width': 2.5 }));
      // Name auf halbem Weg zwischen Mittelkreis (r 46) und den Treibern (ab r 147): bei 72 lagen die waagerechten
      // Namen (Exposition, Reaktion) halb unter dem Kreis "Risiko", Verwundbarkeit stiess unten an ihn
      const tx = CX + Math.cos(w) * 100, ty = CY + Math.sin(w) * 100 + 6;
      g.appendChild(s('text', { x: tx, y: ty, 'text-anchor': 'middle', class: 'sbx-blatt-name' }, det.name));
      g.addEventListener('click', ev => { ev.stopPropagation(); waehlen(det.id, null); });
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); waehlen(det.id, null); } });
      gBlaetter.appendChild(g); el.set(det.id, g);
      // Treiber in ein oder zwei Reihen auf dem aeusseren Teil des Blatts
      // Faecher bleiben innerhalb von gut 30 Grad um die Blattachse, damit Nachbarblaetter Abstand halten;
      // mehr als fuenf Treiber stehen in zwei versetzten Reihen
      const m = det.treiber.length, reihen = m > 5 ? 2 : 1, spanne = m > 5 ? 32 : (m > 3 ? 30 : 25);
      det.treiber.forEach((t, j) => {
        const reihe = reihen === 2 ? j % 2 : 0;
        const anteil = m === 1 ? 0.5 : j / (m - 1);
        const ww = w + ((anteil - 0.5) * 2 * spanne) * Math.PI / 180;
        const r = reihen === 2 ? (reihe ? 222 : 168) : 192;
        const x = CX + Math.cos(ww) * r, y = CY + Math.sin(ww) * r;
        const tg = s('g', { class: 'sbx-treiber' + (t.karte ? ' mit-karte' : ''), tabindex: 0, role: 'button', 'aria-label': `${t.id} ${t.name}` });
        tg.appendChild(s('circle', { cx: x, cy: y, r: 21, fill: 'var(--bg)', stroke: c, 'stroke-width': 2.2 }));
        tg.appendChild(s('text', { x, y: y + 4.5, 'text-anchor': 'middle', class: 'sbx-treiber-id' }, t.id));
        if (t.karte) tg.appendChild(s('text', { x: x + 15, y: y - 13, class: 'sb-symbol', 'text-anchor': 'middle' }, '◉'));
        tg.addEventListener('click', ev => { ev.stopPropagation(); waehlen(det.id, t.id); });
        tg.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); waehlen(det.id, t.id); } });
        gTreiber.appendChild(tg); treiberEl.set(det.id + '|' + t.id, tg);
      });
    });
    const mitte = s('g', { class: 'sbx-mitte' });
    mitte.appendChild(s('circle', { cx: CX, cy: CY, r: 46, fill: 'var(--bg)', stroke: F.rand || '#8a8f98', 'stroke-width': 2 }));
    mitte.appendChild(s('text', { x: CX, y: CY + 6, 'text-anchor': 'middle', class: 'sbx-blatt-name' }, d.mitte || 'Risiko'));
    svg.appendChild(mitte);
    svg.addEventListener('click', () => waehlen(null, null));

    const info = U.el('div', { class: 'sb-info' });
    const buehneBluete = U.el('div', { class: 'sb-buehne sbx-buehne simpson-buehne' }, svg);
    // Zweiter Modus: Wechselwirkungen wie in der Abbildung der Arbeit (simpson_wechsel.js)
    let wechsel = null, buehneWechsel = null, modus = null;
    if (d.wechselwirkungen && WK.simpsonWechsel && WK.sbx) {
      const gruppe = WK.sbx.gruppe([['bluete', 'Blüte', 'Die vier Determinanten mit den Treibern der Arbeit'],
                                    ['wechsel', 'Wechselwirkungen', 'Wie die Treiber innerhalb und zwischen den Determinanten interagieren']], id => modus(id));
      wrap.appendChild(U.el('div', { class: 'sb-leiste' }, gruppe.el));
      modus = id => {
        gruppe.setzen(id);
        if (id === 'wechsel' && !wechsel) {
          wechsel = WK.simpsonWechsel.bauen(d, ctx, info, farbe);
          buehneWechsel = U.el('div', { class: 'sb-buehne sbx-buehne simpson-buehne' }, wechsel.svg);
          buehneBluete.after(buehneWechsel);
        }
        buehneBluete.hidden = id === 'wechsel';
        if (buehneWechsel) buehneWechsel.hidden = id !== 'wechsel';
        if (id === 'wechsel') wechsel.zuruecksetzen(); else waehlen(null, null);
      };
    }
    wrap.appendChild(buehneBluete);
    wrap.appendChild(info);

    function waehlen(detId, treiberId) {
      S.det = detId; S.treiber = treiberId;
      svg.classList.toggle('sb-fokus', !!detId);
      for (const [id, g] of el) g.classList.toggle('sb-teil', id === detId);
      for (const [key, g] of treiberEl) { g.classList.toggle('sb-teil', key.startsWith(detId + '|')); g.classList.toggle('sb-gewaehlt', key === detId + '|' + treiberId); }
      info.innerHTML = '';
      if (!detId) { info.appendChild(U.el('p', { class: 'hinweis' }, d.hinweis || '')); if (d.quelle) info.appendChild(U.el('p', { class: 'klein' }, d.quelle)); return; }
      const det = d.determinanten.find(x => x.id === detId);
      const t = treiberId ? det.treiber.find(x => x.id === treiberId) : null;
      if (t) {
        const kopf = U.el('div', { class: 'sb-info-kopf' });
        if (t.karte && hb) kopf.appendChild(U.el('button', { type: 'button', class: 'aktiv', onclick: () => hb.karteZeigen(t.karte) }, '◉ Karte zu diesem Treiber'));
        kopf.appendChild(U.el('button', { type: 'button', title: 'Zurück zur Determinante', onclick: () => waehlen(detId, null) }, `‹ ${det.name}`));
        info.appendChild(kopf);
        info.appendChild(U.el('p', {}, U.el('strong', {}, `${t.id} · ${t.name}`)));
        info.appendChild(U.el('p', {}, t.text || ''));
        if (t.karte && hb && hb.karteFolgt) hb.karteZeigen(t.karte);
        return;
      }
      info.appendChild(U.el('p', {}, U.el('strong', {}, det.name)));
      info.appendChild(U.el('p', {}, det.text || ''));
      if (det.ergebnis) info.appendChild(U.el('p', {}, U.el('em', {}, 'Im Landkreis Osnabrück: '), det.ergebnis));
      const liste = U.el('div', { class: 'hb-chips' }, U.el('span', { class: 'klein' }, 'Treiber:'));
      for (const tt of det.treiber) liste.appendChild(U.el('button', { type: 'button', title: tt.text || '', onclick: () => waehlen(detId, tt.id) }, `${tt.id} ${tt.name}${tt.karte ? ' ◉' : ''}`));
      info.appendChild(liste);
    }
    if (modus) modus(spec.modus === 'wechsel' ? 'wechsel' : 'bluete');
    else waehlen(null, null);
  }
})();
