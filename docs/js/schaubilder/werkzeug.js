/* Gemeinsame Werkzeuge der Erklaerer im Handbuch (Dijkstra, Perzentilrang, Verschneidungsindex, H-Schema, Komposit,
   Belastungsprofil): SVG-Elemente, Rahmen mit Leisten und Infofeld, Knopfgruppen, Regler, Leinwand mit Pixeldichte,
   Kartenansicht ueber das Handbuch. Farben kommen aus dem Abschnitt "schaubild" des Farbschemas. */
WK.sbx = (() => {
  const U = WK.util, NS = 'http://www.w3.org/2000/svg';

  function s(tag, attrs, text) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function farben() { return WK.stil.schaubild ? WK.stil.schaubild() : {}; }
  function zahl(v, d) { return U.formatZahl(v, d); }
  function knopf(text, titel, fn, cls) { return U.el('button', { type: 'button', title: titel || '', class: cls || '', onclick: fn }, text); }

  // Rahmen: obere Leiste, optionale zweite Leiste, Buehne, Infofeld
  function rahmen(cls) {
    const wrap = U.el('div', { class: 'sb sbx ' + (cls || '') });
    const leiste = U.el('div', { class: 'sb-leiste' });
    const zweite = U.el('div', { class: 'sb-leiste sbx-zweite' });
    const buehne = U.el('div', { class: 'sb-buehne sbx-buehne' });
    const info = U.el('div', { class: 'sb-info' });
    wrap.appendChild(leiste); wrap.appendChild(zweite); wrap.appendChild(buehne); wrap.appendChild(info);
    buehne.appendChild(U.el('p', { class: 'hinweis', style: { padding: '10px 12px' } }, 'Lade Schaubild …'));
    return { wrap, leiste, zweite, buehne, info };
  }
  function fehler(R, e) {
    R.buehne.innerHTML = '';
    R.buehne.appendChild(U.el('p', { class: 'hinweis', style: { padding: '10px 12px' } }, 'Schaubild nicht verfügbar: ' + (e && e.message ? e.message : e)));
  }
  // Datendatei des Schaubilds laden (data/handbuch/schaubilder/<name>.json)
  function laden(name, R, fn) {
    WK.schaubild.laden(name).then(d => { R.buehne.innerHTML = ''; fn(d); }).catch(e => { console.warn('Schaubild', name, e); fehler(R, e); });
  }
  // Kartendaten muessen geladen sein, bevor ein Erklaerer mit echten Kanten rechnet
  function mitDaten(R, fn) {
    const los = () => { R.buehne.innerHTML = ''; try { fn(); } catch (e) { console.warn('Schaubild', e); fehler(R, e); } };
    if (WK.daten.S.geladen) { los(); return; }
    const t = setInterval(() => { if (WK.daten.S.geladen) { clearInterval(t); los(); } }, 300);
  }

  // Knopfgruppe, von der genau einer aktiv ist
  function gruppe(eintraege, fn) {
    const el = U.el('span', { class: 'sbx-gruppe', role: 'group' });
    const knoepfe = new Map();
    for (const [id, text, titel] of eintraege) {
      const b = knopf(text, titel, () => { setzen(id); fn(id); });
      b.dataset.id = id; knoepfe.set(id, b); el.appendChild(b);
    }
    function setzen(id) { for (const [k, b] of knoepfe) { b.classList.toggle('aktiv', k === id); b.setAttribute('aria-pressed', k === id ? 'true' : 'false'); } }
    return { el, setzen };
  }
  function regler(text, opts, fn) {
    const inp = U.el('input', { type: 'range', min: opts.min, max: opts.max, step: opts.step || 1, value: opts.wert, 'aria-label': opts.aria || text });
    const anzeige = U.el('span', { class: 'sbx-wert' });
    const zeigen = () => { anzeige.textContent = opts.format ? opts.format(+inp.value) : inp.value; };
    inp.addEventListener('input', () => { zeigen(); fn(+inp.value); });
    zeigen();
    const el = U.el('label', { class: 'sbx-regler' }, text ? text + ' ' : '', inp, anzeige);
    return { el, inp, get wert() { return +inp.value; }, setzen(v) { inp.value = v; zeigen(); } };
  }
  function auswahl(text, optionen, wert, fn) {
    const sel = U.el('select', { 'aria-label': text }, ...optionen.map(([v, t]) => U.el('option', { value: v }, t)));
    sel.value = wert;
    sel.addEventListener('change', () => fn(sel.value));
    return { el: U.el('label', { class: 'sbx-regler' }, text + ' ', sel), sel };
  }

  // Leinwand mit Pixeldichte, Zeichenflaeche in CSS-Pixeln
  function leinwand(b, h) {
    const c = U.el('canvas', { class: 'sbx-leinwand', width: b, height: h, style: { width: '100%', height: 'auto', aspectRatio: `${b} / ${h}` } });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(b * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Klickposition in Zeichenkoordinaten
    const punkt = ev => { const r = c.getBoundingClientRect(); return { x: (ev.clientX - r.left) * b / r.width, y: (ev.clientY - r.top) * h / r.height }; };
    return { c, g, b, h, punkt };
  }
  // Farben und Schrift des aktuellen Designs fuer Zeichnungen auf der Leinwand (hell und dunkel)
  function textFarben(el) {
    const cs = getComputedStyle(el), v = n => cs.getPropertyValue(n).trim();
    return { fg: v('--fg') || '#222', fg2: v('--fg2') || '#666', bg: v('--bg') || '#fff', bg3: v('--bg3') || '#ddd', schrift: v('--schrift') || 'sans-serif' };
  }
  // Leinwaende neu zeichnen, wenn das Design zwischen hell und dunkel wechselt (SVG folgt den CSS-Variablen von selbst)
  const themaRueckrufe = new Set();
  let themaBeobachter = null;
  function beiThema(el, fn) {
    themaRueckrufe.add({ el, fn });
    if (themaBeobachter) return;
    themaBeobachter = new MutationObserver(() => {
      for (const r of [...themaRueckrufe]) {
        if (!r.el.isConnected) { themaRueckrufe.delete(r); continue; }
        try { r.fn(); } catch (e) { console.warn('Schaubild', e); }
      }
    });
    themaBeobachter.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  function svgPunkt(svg, ev, b, h) { const r = svg.getBoundingClientRect(); return { x: (ev.clientX - r.left) * b / r.width, y: (ev.clientY - r.top) * h / r.height }; }

  // Kartenansicht ueber das Handbuch: immer = auch wenn "Karte folgt" aus ist (Klick auf einen Kartenknopf)
  function karte(ctx, angabe, immer) {
    const hb = ctx && ctx.handbuch;
    if (!hb || !angabe) return;
    if (immer || hb.karteFolgt) hb.karteZeigen(angabe);
  }
  function kartenKnopf(ctx, angabe, text) {
    if (!(ctx && ctx.handbuch)) return null;
    return knopf('◉ ' + (text || 'Karte dazu'), 'Diese Ansicht in der Karte zeigen', () => karte(ctx, typeof angabe === 'function' ? angabe() : angabe, true), 'aktiv');
  }
  function kanteName(id) {
    const fe = WK.daten.feature(id); if (!fe) return `Kante ${id}`;
    const p = fe.properties;
    const teile = [p.ref, p.name].filter(Boolean);
    return (teile.length ? teile.join(' ') : `Kante ${id}`) + (p.gemeinde ? `, ${p.gemeinde}` : '');
  }
  // Rang je Wert innerhalb einer Menge: Durchschnittsrang geteilt durch n, wie pandas rank(pct=True)
  function perzentilRaenge(werte) {
    const n = werte.length, idx = werte.map((v, i) => i).sort((a, b) => werte[a] - werte[b]);
    const r = new Float64Array(n);
    for (let i = 0; i < n;) {
      let j = i; while (j + 1 < n && werte[idx[j + 1]] === werte[idx[i]]) j++;
      const mittel = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k]] = mittel / n;
      i = j + 1;
    }
    return r;
  }

  return { s, farben, zahl, knopf, rahmen, fehler, laden, mitDaten, gruppe, regler, auswahl, leinwand, textFarben, beiThema, svgPunkt, karte, kartenKnopf, kanteName, perzentilRaenge };
})();
