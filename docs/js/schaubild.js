/* Schaubilder im Handbuch. Typ "canvas": ein Obsidian-Canvas (gebaut nach data/handbuch/schaubilder/<name>.json)
   als SVG mit Gruppen, Knoten und Verbindungen. Ein Klick auf einen Knoten zeigt Text und Erklaerung, hebt die
   Kette davor und danach hervor und stellt die Kartenansicht des Schritts ein. "Abspielen" geht die Schritte
   nacheinander durch. Farben kommen aus dem Abschnitt "schaubild" des Farbschemas. Weitere Typen (Animationen,
   Erklaerer) melden sich ueber WK.schaubild.typ(name, fabrik) an. */
WK.schaubild = (() => {
  const U = WK.util;
  const NS = 'http://www.w3.org/2000/svg', XH = 'http://www.w3.org/1999/xhtml';
  const cache = new Map();
  const typen = {};
  const TAKT_MS = 6500;

  function laden(name) {
    if (!cache.has(name)) cache.set(name, WK.daten.ladeJson(`./data/handbuch/schaubilder/${name}.json`).catch(e => { cache.delete(name); throw e; }));
    return cache.get(name);
  }
  function s(tag, attrs, ...kinder) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v);
    for (const k of kinder) if (k) e.appendChild(k);
    return e;
  }
  function typ(name, fabrik) { typen[name] = fabrik; }

  // spec: { typ: 'canvas', quelle } | { typ: <angemeldeter Typ>, ... }; ctx: { handbuch, kapitel, folie }
  function erzeugen(spec, ctx) {
    const t = (spec && spec.typ) || 'canvas';
    if (t !== 'canvas') {
      if (typen[t]) return typen[t](spec, ctx);
      return U.el('p', { class: 'hinweis' }, `Schaubild „${t}“ ist noch nicht verfügbar.`);
    }
    const wrap = U.el('div', { class: 'sb', 'data-quelle': spec.quelle });
    wrap.appendChild(U.el('p', { class: 'hinweis' }, 'Lade Schaubild …'));
    laden(spec.quelle).then(d => aufbauen(wrap, d, spec, ctx)).catch(e => { wrap.innerHTML = ''; wrap.appendChild(U.el('p', { class: 'hinweis' }, 'Schaubild nicht verfügbar: ' + (e && e.message ? e.message : e))); });
    return wrap;
  }

  // --- Geometrie ---------------------------------------------------------------------------------
  function anker(k, seite) {
    switch (seite) {
      case 'top': return { x: k.x + k.b / 2, y: k.y, nx: 0, ny: -1 };
      case 'bottom': return { x: k.x + k.b / 2, y: k.y + k.h, nx: 0, ny: 1 };
      case 'left': return { x: k.x, y: k.y + k.h / 2, nx: -1, ny: 0 };
      default: return { x: k.x + k.b, y: k.y + k.h / 2, nx: 1, ny: 0 };
    }
  }
  function seiteZu(a, b) {
    const dx = (b.x + b.b / 2) - (a.x + a.b / 2), dy = (b.y + b.h / 2) - (a.y + a.h / 2);
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
  }
  function pfad(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), c = Math.max(40, Math.min(220, d * 0.4));
    return `M ${a.x} ${a.y} C ${a.x + a.nx * c} ${a.y + a.ny * c}, ${b.x + b.nx * c} ${b.y + b.ny * c}, ${b.x} ${b.y}`;
  }
  const enthaelt = (g, k) => k.x >= g.x - 1 && k.y >= g.y - 1 && k.x + k.b <= g.x + g.b + 1 && k.y + k.h <= g.y + g.h + 1;

  // --- Aufbau ------------------------------------------------------------------------------------
  function aufbauen(wrap, d, spec, ctx) {
    const F = WK.stil.schaubild ? WK.stil.schaubild() : {};
    const farben = F.farben || {}, rand = F.rand || '#8a8f98', kanteFarbe = F.kante || rand, hervor = F.hervorhebung || '#d95f02';
    const farbe = f => (f ? (farben[f] || (U.istHex(f) ? f : rand)) : null);
    const byId = new Map(d.knoten.map(k => [k.id, k]));
    const gruppen = d.knoten.filter(k => k.typ === 'group');
    const gruppenVon = new Map(), mitglieder = new Map();
    for (const g of gruppen) mitglieder.set(g.id, []);
    for (const k of d.knoten) if (k.typ !== 'group') for (const g of gruppen) if (enthaelt(g, k)) { mitglieder.get(g.id).push(k.id); if (!gruppenVon.has(k.id)) gruppenVon.set(k.id, []); gruppenVon.get(k.id).push(g.id); }
    const S = { sel: null, spiel: null, schritt: -1, vb: null, ziehen: null, gross: false };

    wrap.innerHTML = '';
    const svg = s('svg', { class: 'sb-svg', role: 'img', 'aria-label': d.titel || 'Schaubild' });
    const defs = s('defs');
    const marker = new Map();
    const pfeil = c => {
      const key = c.replace('#', '');
      if (!marker.has(key)) {
        const m = s('marker', { id: `sb-pf-${d.name}-${key}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse', markerUnits: 'strokeWidth' }, s('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: c }));
        defs.appendChild(m); marker.set(key, m.id);
      }
      return `url(#${marker.get(key)})`;
    };
    svg.appendChild(defs);
    const gG = s('g', { class: 'sb-gruppen' }), gE = s('g', { class: 'sb-kanten' }), gN = s('g', { class: 'sb-knoten' });
    svg.appendChild(gG); svg.appendChild(gE); svg.appendChild(gN);
    const elemente = new Map(), kantenEl = [];

    for (const g of gruppen) {
      const c = farbe(g.farbe) || rand;
      const el = s('g', { class: 'sb-gruppe', 'data-id': g.id },
        s('rect', { x: g.x, y: g.y, width: g.b, height: g.h, rx: 14, fill: c, 'fill-opacity': F.gruppe_fuellung || 0.06, stroke: c, 'stroke-width': 2, 'stroke-opacity': 0.7 }));
      if (g.label) { const t = s('text', { x: g.x + 6, y: g.y - 12, class: 'sb-gruppe-label' }); t.textContent = g.label; el.appendChild(t); }
      gG.appendChild(el); elemente.set(g.id, el);
    }
    for (const e of d.kanten) {
      const a = byId.get(e.von), b = byId.get(e.nach);
      if (!a || !b) continue;
      const c = farbe(e.farbe) || kanteFarbe;
      const p = s('path', { d: pfad(anker(a, e.vonSeite || seiteZu(a, b)), anker(b, e.nachSeite || seiteZu(b, a))), fill: 'none', stroke: c, 'stroke-width': 3,
        'stroke-dasharray': e.gestrichelt ? '8 7' : null, 'marker-end': e.ende === 'none' ? null : pfeil(c), 'marker-start': e.anfang === 'arrow' ? pfeil(c) : null, class: 'sb-kante' });
      gE.appendChild(p); kantenEl.push({ e, p });
    }
    for (const k of d.knoten) {
      if (k.typ === 'group') continue;
      const c = farbe(k.farbe);
      const aktiv = !!(k.erkl || k.karte);
      const el = s('g', { class: 'sb-knoten-g' + (aktiv ? ' sb-aktiv' : ''), 'data-id': k.id, tabindex: aktiv ? 0 : null, role: aktiv ? 'button' : null, 'aria-label': aktiv ? (k.text || k.id).slice(0, 80) : null },
        s('rect', { x: k.x, y: k.y, width: k.b, height: k.h, rx: 9, class: 'sb-grund' }),
        s('rect', { x: k.x, y: k.y, width: k.b, height: k.h, rx: 9, fill: c || 'transparent', 'fill-opacity': c ? (F.fuellung || 0.14) : 0, stroke: c || rand, 'stroke-width': 2.5, class: 'sb-rahmen' }));
      const fo = s('foreignObject', { x: k.x, y: k.y, width: k.b, height: k.h });
      const div = document.createElementNS(XH, 'div');
      div.setAttribute('class', 'sb-inhalt'); div.innerHTML = k.html || '';
      fo.appendChild(div); el.appendChild(fo);
      if (k.karte) { const t = s('text', { x: k.x + k.b - 12, y: k.y + 24, class: 'sb-symbol', 'text-anchor': 'end' }); t.textContent = '◉'; el.appendChild(t); }
      gN.appendChild(el); elemente.set(k.id, el);
    }

    // Werkzeugleiste und Erklaerfeld
    const knopf = (text, titel, fn, cls) => U.el('button', { type: 'button', class: cls || null, title: titel, 'aria-label': titel, onclick: fn }, text);
    const spielKnopf = knopf('▶ Abspielen', 'Alle Schritte nacheinander zeigen', () => (S.spiel ? stop() : spielen()), 'sb-spiel');
    const zaehler = U.el('span', { class: 'klein sb-zaehler' });
    const leiste = U.el('div', { class: 'sb-leiste' },
      spielKnopf, knopf('‹', 'Vorheriger Schritt', () => { stop(); schritt(-1); }), knopf('›', 'Nächster Schritt', () => { stop(); schritt(1); }), zaehler,
      U.el('span', { class: 'sb-luecke' }),
      knopf('−', 'Verkleinern', () => zoom(1.3)), knopf('+', 'Vergrößern (auch Strg und Mausrad)', () => zoom(1 / 1.3)), knopf('⤢', 'Ganzes Schaubild zeigen', () => passend()),
      knopf('⛶', 'Schaubild im ganzen Handbuch zeigen', () => gross(), 'sb-gross-knopf'));
    const buehne = U.el('div', { class: 'sb-buehne' }, svg);
    const info = U.el('div', { class: 'sb-info' }, U.el('p', { class: 'hinweis' }, 'Ein Schritt im Schaubild anklicken oder „▶ Abspielen“ wählen. ◉ markiert Schritte mit eigener Kartenansicht.'));
    wrap.appendChild(leiste); wrap.appendChild(buehne); wrap.appendChild(info);

    // --- Ansicht: viewBox, Zoom, Verschieben -------------------------------------------------------
    const [x0, y0, x1, y1] = d.rahmen, pad = 30;
    const voll = { x: x0 - pad, y: y0 - pad, w: (x1 - x0) + 2 * pad, h: (y1 - y0) + 2 * pad };
    const setVB = vb => { S.vb = vb; svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); };
    function passend() { setVB(Object.assign({}, voll)); hoeheSetzen(); }
    function hoeheSetzen() { if (!S.gross) buehne.style.height = ''; }
    buehne.style.aspectRatio = `${voll.w} / ${voll.h}`;
    function zoom(f, um) {
      const vb = S.vb, cx = um ? um.x : vb.x + vb.w / 2, cy = um ? um.y : vb.y + vb.h / 2;
      const w = Math.max(voll.w / 12, Math.min(voll.w * 1.5, vb.w * f)), h = w * vb.h / vb.w;
      setVB({ x: cx - (cx - vb.x) * (w / vb.w), y: cy - (cy - vb.y) * (h / vb.h), w, h });
    }
    const svgPunkt = ev => { const r = svg.getBoundingClientRect(), vb = S.vb; const sk = Math.max(vb.w / r.width, vb.h / r.height); const ox = (r.width * sk - vb.w) / 2, oy = (r.height * sk - vb.h) / 2; return { x: vb.x - ox + (ev.clientX - r.left) * sk, y: vb.y - oy + (ev.clientY - r.top) * sk, sk }; };
    svg.addEventListener('wheel', ev => { if (!(ev.ctrlKey || ev.metaKey || S.gross)) return; ev.preventDefault(); zoom(ev.deltaY > 0 ? 1.15 : 1 / 1.15, svgPunkt(ev)); }, { passive: false });
    svg.addEventListener('pointerdown', ev => { if (ev.button !== 0) return; S.ziehen = { x: ev.clientX, y: ev.clientY, vb: Object.assign({}, S.vb), bewegt: false, id: ev.pointerId }; });
    svg.addEventListener('pointermove', ev => {
      const z = S.ziehen; if (!z) return;
      const dx = ev.clientX - z.x, dy = ev.clientY - z.y;
      if (!z.bewegt && Math.hypot(dx, dy) < 5) return;
      if (!z.bewegt) { z.bewegt = true; try { svg.setPointerCapture(z.id); } catch (e) { /* leer */ } svg.classList.add('sb-zieht'); }
      const sk = svgPunkt(ev).sk;
      setVB({ x: z.vb.x - dx * sk, y: z.vb.y - dy * sk, w: z.vb.w, h: z.vb.h });
    });
    const loslassen = () => { if (S.ziehen && S.ziehen.bewegt) { S.ohneKlick = true; setTimeout(() => { S.ohneKlick = false; }, 50); } S.ziehen = null; svg.classList.remove('sb-zieht'); };
    svg.addEventListener('pointerup', loslassen); svg.addEventListener('pointercancel', loslassen);
    svg.addEventListener('dblclick', ev => { ev.preventDefault(); zoom(1 / 1.6, svgPunkt(ev)); });
    function gross() {
      S.gross = !S.gross; wrap.classList.toggle('sb-gross', S.gross);
      wrap.querySelector('.sb-gross-knopf').textContent = S.gross ? '✕' : '⛶';
      wrap.querySelector('.sb-gross-knopf').title = S.gross ? 'Zurück in die Folie' : 'Schaubild im ganzen Handbuch zeigen';
      if (S.sel) zentrieren(byId.get(S.sel));
    }
    function zentrieren(k) {
      if (!k || !S.vb) return;
      const vb = S.vb; if (k.x >= vb.x && k.y >= vb.y && k.x + k.b <= vb.x + vb.w && k.y + k.h <= vb.y + vb.h) return;
      setVB({ x: k.x + k.b / 2 - vb.w / 2, y: k.y + k.h / 2 - vb.h / 2, w: vb.w, h: vb.h });
    }
    passend();

    // --- Auswahl und Kette -------------------------------------------------------------------------
    function folge(start, rueckwaerts) {
      const besucht = new Set([start]), q = [start];
      while (q.length) {
        const id = q.shift(), quellen = new Set([id, ...(gruppenVon.get(id) || [])]);
        for (const { e } of kantenEl) {
          const von = rueckwaerts ? e.nach : e.von, nach = rueckwaerts ? e.von : e.nach;
          if (!quellen.has(von)) continue;
          for (const z of [nach, ...(mitglieder.get(nach) || [])]) if (!besucht.has(z)) { besucht.add(z); q.push(z); }
        }
      }
      return besucht;
    }
    function waehlen(id, opts) {
      opts = opts || {};
      S.sel = id;
      const k = id ? byId.get(id) : null;
      if (!k) { svg.classList.remove('sb-fokus'); for (const el of elemente.values()) el.classList.remove('sb-teil', 'sb-gewaehlt'); for (const { p } of kantenEl) p.classList.remove('sb-teil'); infoLeer(); return; }
      const teil = new Set([...folge(id, false), ...folge(id, true)]);
      for (const g of gruppenVon.get(id) || []) teil.add(g);
      const drin = x => teil.has(x) || (gruppenVon.get(x) || []).some(g => teil.has(g));
      svg.classList.add('sb-fokus');
      for (const [eid, el] of elemente) { el.classList.toggle('sb-teil', teil.has(eid) || (byId.get(eid).typ === 'group' && (mitglieder.get(eid) || []).some(m => teil.has(m)))); el.classList.toggle('sb-gewaehlt', eid === id); }
      for (const { e, p } of kantenEl) p.classList.toggle('sb-teil', drin(e.von) && drin(e.nach));
      const r = elemente.get(id).querySelector('.sb-rahmen'); if (r) r.style.stroke = hervor;
      for (const [eid, el] of elemente) if (eid !== id) { const rr = el.querySelector('.sb-rahmen'); if (rr) rr.style.stroke = ''; }
      infoZeigen(k);
      zentrieren(k);
      const i = d.abspielen.indexOf(id); if (i >= 0) S.schritt = i;
      zaehlerNeu();
      if (k.karte && ctx && ctx.handbuch && ctx.handbuch.karteFolgt && !opts.ohneKarte) ctx.handbuch.karteZeigen(k.karte);
    }
    function infoLeer() { info.innerHTML = ''; info.appendChild(U.el('p', { class: 'hinweis' }, 'Ein Schritt im Schaubild anklicken oder „▶ Abspielen“ wählen. ◉ markiert Schritte mit eigener Kartenansicht.')); }
    function infoZeigen(k) {
      info.innerHTML = '';
      const kopf = U.el('div', { class: 'sb-info-kopf' });
      if (k.karte && ctx && ctx.handbuch) kopf.appendChild(U.el('button', { type: 'button', class: 'aktiv', title: 'Kartenansicht dieses Schritts einstellen', onclick: () => ctx.handbuch.karteZeigen(k.karte) }, '◉ Karte zu diesem Schritt'));
      kopf.appendChild(U.el('button', { type: 'button', title: 'Auswahl aufheben', onclick: () => { stop(); waehlen(null); } }, '✕'));
      info.appendChild(kopf);
      info.appendChild(U.el('div', { class: 'sb-knotentext', html: k.html || '' }));
      if (k.erkl) info.appendChild(U.el('div', { class: 'sb-erkl hb-text', html: k.erkl }));
      // Diagramm zum Schritt als Ausklappfeld, wird erst beim Oeffnen gebaut; offen bleibt es beim naechsten Schritt
      if (k.schaubild) {
        const det = U.el('details', { class: 'sb-diagramm' }, U.el('summary', {}, k.schaubild.titel || 'Diagramm zu diesem Schritt'));
        const bauen = () => { if (!det.dataset.gebaut) { det.dataset.gebaut = '1'; det.appendChild(erzeugen(k.schaubild, ctx)); } };
        det.addEventListener('toggle', () => { S.diagrammOffen = det.open; if (det.open) bauen(); });
        if (S.diagrammOffen) { det.open = true; bauen(); }
        info.appendChild(det);
      }
    }
    function zaehlerNeu() { zaehler.textContent = S.schritt >= 0 ? `Schritt ${S.schritt + 1} von ${d.abspielen.length}` : `${d.abspielen.length} Schritte`; }
    function schritt(dd) {
      const n = d.abspielen.length; if (!n) return;
      let i = S.schritt + dd; if (i < 0) i = 0; if (i > n - 1) i = n - 1;
      S.schritt = i; waehlen(d.abspielen[i]);
    }
    function spielen() {
      if (!d.abspielen.length) return;
      if (S.schritt >= d.abspielen.length - 1) S.schritt = -1;
      spielKnopf.textContent = '❚❚ Pause'; spielKnopf.classList.add('aktiv');
      schritt(1);
      S.spiel = setInterval(() => { if (!wrap.isConnected) { stop(); return; } if (S.schritt >= d.abspielen.length - 1) { stop(); return; } schritt(1); }, TAKT_MS);
    }
    function stop() { if (S.spiel) clearInterval(S.spiel); S.spiel = null; spielKnopf.textContent = '▶ Abspielen'; spielKnopf.classList.remove('aktiv'); }
    zaehlerNeu();

    svg.addEventListener('click', ev => {
      if (S.ohneKlick) return;
      const g = ev.target.closest && ev.target.closest('.sb-knoten-g');
      if (!g) { if (!S.spiel) waehlen(null); return; }
      const id = g.getAttribute('data-id'), k = byId.get(id);
      if (!k || !(k.erkl || k.karte)) return;
      stop(); waehlen(id === S.sel ? null : id);
    });
    svg.addEventListener('keydown', ev => {
      const g = ev.target.closest && ev.target.closest('.sb-knoten-g');
      if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); stop(); waehlen(g.getAttribute('data-id')); }
    });
    wrap.sbApi = { waehlen, spielen, stop, passend, zoom, gross, get auswahl() { return S.sel; }, get schritt() { return S.schritt; }, daten: d };
  }

  return { erzeugen, laden, typ, get typen() { return Object.keys(typen); } };
})();
