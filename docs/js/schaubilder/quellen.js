/* Schaubild "quellen": wie sich die Themen der Arbeit ueber gemeinsam zitierte Quellen ueberschneiden.
   Daten aus data/handbuch/schaubilder/quellen_themen.json (gebaut von quellen_themen_bau.py aus v10 und der
   Themenzuordnung). Vier Ansichten mit gemeinsamer Auswahl und gemeinsamen Filtern:
   netz    Themen auf einem Kreis, jede Quelle am Schwerpunkt ihrer Themen, Linien zu jedem Thema
   matrix  Themen x Themen, Zahl der gemeinsamen Quellen oder Jaccard-Index, Diagonale = Quellen je Thema
   upset   Balken je exakter Themenkombination mit Punktmatrix (UpSet)
   sehnen  Sehnendiagramm, Bandbreite = gemeinsame Quellen eines Themenpaares
   Die Quellen im Infofeld stehen als .citation, das Handbuch zeigt beim Ueberfahren die Vollangabe. */
(() => {
  const X = WK.sbx, U = WK.util;
  const MODI = [
    ['netz', 'Netz', 'Themen und Quellen als Netzwerk'],
    ['matrix', 'Matrix', 'Gemeinsame Quellen je Themenpaar'],
    ['upset', 'Schnittmengen', 'Quellen je exakter Themenkombination'],
    ['sehnen', 'Sehnen', 'Gemeinsame Quellen als Sehnendiagramm'],
  ];
  // Sequentielle Rampe (ein Farbton, hell nach dunkel) fuer die Matrix, je Design eigene Stufen
  const RAMPE = { hell: ['#e3eefc', '#104281'], dunkel: ['#1f3047', '#9ec5f4'] };

  WK.schaubild.typ('quellen', (spec, ctx) => {
    const R = X.rahmen('qt');
    X.laden('quellen_themen', R, d => aufbauen(R, d, spec || {}, ctx));
    return R.wrap;
  });

  const istDunkel = () => document.documentElement.getAttribute('data-theme') === 'dunkel';
  const literatur = () => (WK.handbuch && WK.handbuch.S && WK.handbuch.S.literatur) || {};
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  function zeilenTeilen(text, max) {
    if (text.length <= max) return [text];
    const w = text.split(' ');
    let best = null;
    for (let i = 1; i < w.length; i++) {
      const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), m = Math.max(a.length, b.length);
      if (!best || m < best.m) best = { a, b, m };
    }
    return best ? [best.a, best.b] : [text];
  }

  function aufbauen(R, D, spec, ctx) {
    const T = D.themen, TI = new Map(T.map(t => [t.id, t]));
    const G = new Map(D.gruppen.map(g => [g.id, g]));
    const Q = D.quellen;
    const farbe = id => { const g = G.get((TI.get(id) || {}).gruppe); return g ? (istDunkel() ? g.dunkel : g.hell) : '#8a8f98'; };
    const name = (id, kurz) => { const t = TI.get(id); return t ? (kurz ? t.kurz : t.name) : id; };
    // Bestand: zitierte Quellen der Arbeit und im Vault abgelegte, nicht zitierte Paper (status "ungenutzt")
    const ung = q => q.status === 'ungenutzt';
    const hatUngenutzt = Q.some(ung);
    const BESTAND = ['alle', 'zitiert', 'ungenutzt'];
    const S = { modus: MODI.some(m => m[0] === spec.modus) ? spec.modus : 'netz', auswahl: null, k: 1, teil: '', suche: '', jaccard: false, minKombi: 1, schmal: null,
                bestand: hatUngenutzt && BESTAND.includes(spec.bestand) ? spec.bestand : (hatUngenutzt ? 'alle' : 'zitiert') };
    const reihe = ordnen();
    const rang = new Map(reihe.map((t, i) => [t, i]));
    const pk = (a, b) => rang.get(a) < rang.get(b) ? a + '|' + b : b + '|' + a;
    const layoutCache = {};

    // Reihenfolge der Themen: Gruppen wie in der Zuordnung, innerhalb einer Gruppe gierig nach gemeinsamen Quellen
    function ordnen() {
      const geteilt = (a, b) => Q.reduce((n, q) => n + (q.themen[a] && q.themen[b] ? 1 : 0), 0);
      const aus = [];
      for (const g of D.gruppen) {
        const rest = T.filter(t => t.gruppe === g.id).map(t => t.id);
        if (!rest.length) continue;
        let akt = rest.reduce((a, b) => (TI.get(b).n > TI.get(a).n ? b : a));
        if (aus.length) { const letzt = aus[aus.length - 1]; akt = rest.reduce((a, b) => (geteilt(letzt, b) > geteilt(letzt, a) ? b : a)); }
        while (rest.length) {
          aus.push(akt); rest.splice(rest.indexOf(akt), 1);
          if (!rest.length) break;
          const l = akt; akt = rest.reduce((a, b) => (geteilt(l, b) > geteilt(l, a) || (geteilt(l, b) === geteilt(l, a) && TI.get(b).n > TI.get(a).n) ? b : a));
        }
      }
      for (const t of T) if (!aus.includes(t.id)) aus.push(t.id);
      return aus;
    }

    // --- Filter und Mengen -------------------------------------------------------------------------
    function wirksam(q) {
      if (!S.teil) return q.themen;
      const w = {};
      for (const [a, n] of Object.entries(q.abschnitte)) {
        const ab = D.abschnitte[a];
        if (!ab || ab.teil !== S.teil) continue;
        for (const t of ab.themen) w[t] = (w[t] || 0) + n;
      }
      return w;
    }
    function berechnen() {
      const such = S.suche.trim().toLowerCase();
      const liste = [];
      for (const q of Q) {
        if (S.bestand === 'zitiert' && ung(q)) continue;
        if (S.bestand === 'ungenutzt' && !ung(q)) continue;
        const w = wirksam(q), th = reihe.filter(t => w[t]);
        if (!th.length || th.length < S.k) continue;
        if (such && !(q.kurz.toLowerCase().includes(such) || q.key.toLowerCase().includes(such))) continue;
        liste.push({ q, th, w });
      }
      const proThema = new Map(reihe.map(t => [t, []]));
      const paar = new Map(), kombi = new Map();
      for (const e of liste) {
        for (const t of e.th) proThema.get(t).push(e);
        for (let i = 0; i < e.th.length; i++) for (let j = i + 1; j < e.th.length; j++) {
          const k = e.th[i] + '|' + e.th[j];
          if (!paar.has(k)) paar.set(k, []);
          paar.get(k).push(e);
        }
        const k = e.th.join('+');
        if (!kombi.has(k)) kombi.set(k, { ids: e.th, eintraege: [] });
        kombi.get(k).eintraege.push(e);
      }
      return { liste, proThema, paar, kombi };
    }
    function passt(e) {
      const a = S.auswahl;
      if (!a) return true;
      if (a.art === 'thema') return e.th.includes(a.id);
      if (a.art === 'paar') return e.th.includes(a.a) && e.th.includes(a.b);
      if (a.art === 'kombi') return e.th.join('+') === a.ids.join('+');
      if (a.art === 'quelle') return e.q.key === a.key;
      return true;
    }
    function gleich(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
    function waehlen(a) { S.auswahl = a && S.auswahl && gleich(a, S.auswahl) ? null : a; zeichnen(); }

    // --- Leisten -----------------------------------------------------------------------------------
    const modi = X.gruppe(MODI, id => { S.modus = id; zeichnen(); });
    modi.setzen(S.modus);
    const zaehler = U.el('span', { class: 'klein sb-zaehler' });
    const aufheben = X.knopf('Auswahl aufheben', 'Auswahl aufheben', () => waehlen(null));
    R.leiste.append(modi.el, U.el('span', { class: 'sb-luecke' }), zaehler, aufheben);
    const kRegler = X.regler('in mindestens', { min: 1, max: 4, wert: 1, aria: 'Quellen in mindestens so vielen Themen', format: v => v === 1 ? '1 Thema' : `${v} Themen` }, v => { S.k = v; zeichnen(); });
    const teilWahl = X.auswahl('Teil', [['', 'alle Teile'], ...D.teile.map(t => [t, t])], '', v => { S.teil = v; zeichnen(); });
    const such = U.el('input', { type: 'search', class: 'qt-suche', placeholder: 'Autor oder Schlüssel', 'aria-label': 'Quellen suchen' });
    such.addEventListener('input', U.debounce(() => { S.suche = such.value; zeichnen(); }, 200));
    const extra = U.el('span', { class: 'qt-extra' });
    if (hatUngenutzt) {
      const bestandWahl = X.auswahl('Quellen', [['alle', 'zitiert und ungenutzt'], ['zitiert', 'nur zitiert'], ['ungenutzt', 'nur ungenutzt (im Vault)']], S.bestand,
        v => { S.bestand = v; zeichnen(); });
      R.zweite.append(bestandWahl.el);
    }
    R.zweite.append(kRegler.el, teilWahl.el, such, extra);

    const flaeche = U.el('div', { class: 'qt-flaeche' });
    const legende = U.el('div', { class: 'qt-legende klein' });
    const tip = U.el('div', { class: 'qt-tip', role: 'tooltip' });
    tip.hidden = true;
    R.buehne.append(flaeche, legende, tip);

    // --- Hinweis beim Ueberfahren und Bedienung per Tastatur --------------------------------------
    function tipSetzen(x, y, html) {
      tip.innerHTML = html; tip.hidden = false;
      const r = R.buehne.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      let px = x - r.left + 14, py = y - r.top + 14;
      if (px + tw > r.width - 4) px = x - r.left - tw - 14;
      if (py + th > r.height - 4) py = y - r.top - th - 14;
      tip.style.left = Math.max(4, px) + 'px'; tip.style.top = Math.max(4, py) + 'px';
    }
    function tipZu() { tip.hidden = true; }
    function interaktiv(el, { tipp, klick, label, fokus = true }) {
      if (fokus) { el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); }
      if (label) el.setAttribute('aria-label', label);
      el.classList.add('qt-klick');
      el.addEventListener('mousemove', ev => tipSetzen(ev.clientX, ev.clientY, tipp()));
      el.addEventListener('mouseleave', tipZu);
      el.addEventListener('focus', () => { const b = el.getBoundingClientRect(); tipSetzen(b.left + b.width / 2, b.top + b.height / 2, tipp()); });
      el.addEventListener('blur', tipZu);
      el.addEventListener('click', ev => { ev.stopPropagation(); tipZu(); klick(); });
      el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); klick(); } });
    }
    const zahl = n => X.zahl(n, 0);
    const quellenWort = n => n === 1 ? '1 Quelle' : `${zahl(n)} Quellen`;
    // "12 Quellen, davon 3 nicht zitiert" (nur wenn ungenutzte gezeigt werden)
    const mitUngenutzt = liste => { const u = liste.filter(e => ung(e.q)).length; return quellenWort(liste.length) + (u && S.bestand === 'alle' ? `, davon ${zahl(u)} nicht zitiert` : ''); };
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    function svgNeu(b, h, label) {
      const svg = X.s('svg', { viewBox: `0 0 ${b} ${h}`, class: 'sbx-svg qt-svg', role: 'img', 'aria-label': label });
      svg.addEventListener('click', () => { if (S.auswahl) waehlen(null); });
      return svg;
    }
    function beschriftung(g, x, y, ang, zeilen, anzahl, lh, cls) {
      const c = Math.cos(ang), s = Math.sin(ang);
      const anker = c > 0.25 ? 'start' : c < -0.25 ? 'end' : 'middle';
      let y0;
      if (s < -0.55) y0 = y - (zeilen.length - 1) * lh - 2;
      else if (s > 0.55) y0 = y + lh * 0.75;
      else y0 = y - (zeilen.length - 1) * lh / 2 + lh * 0.33;
      const t = X.s('text', { x, y: y0, 'text-anchor': anker, class: 'qt-label' + (S.schmal ? ' qt-klein' : '') + (cls ? ' ' + cls : '') });
      zeilen.forEach((z, i) => {
        const sp = X.s('tspan', { x, dy: i ? lh : 0 }, z);
        t.appendChild(sp);
        if (i === zeilen.length - 1 && anzahl !== undefined) t.appendChild(X.s('tspan', { class: 'qt-zahl' }, ' ' + anzahl));
      });
      g.appendChild(t);
      return t;
    }
    function legendeChips() {
      return U.el('span', { class: 'qt-gruppen' }, ...D.gruppen.map(g => U.el('span', { class: 'qt-gruppe' },
        U.el('span', { class: 'qt-punkt', style: { background: istDunkel() ? g.dunkel : g.hell } }), g.name)));
    }

    // --- Netz --------------------------------------------------------------------------------------
    function layoutNetz(schmal) {
      const key = schmal ? 's' : 'b';
      if (layoutCache[key]) return layoutCache[key];
      const W = schmal ? 470 : 900, H = schmal ? 460 : 660, cx = W / 2, cy = H / 2, RK = schmal ? 126 : 232;
      const n = reihe.length, pos = new Map();
      reihe.forEach((t, i) => {
        const a = i / n * Math.PI * 2 - Math.PI / 2;
        pos.set(t, { x: cx + RK * Math.cos(a), y: cy + RK * Math.sin(a), a, r: (schmal ? 5 : 7) + Math.sqrt(TI.get(t).n_alle || TI.get(t).n) * (schmal ? 1.2 : 1.7) });
      });
      const f = schmal ? 0.62 : 1;
      const pts = Q.map(q => {
        const ids = Object.keys(q.themen).filter(t => pos.has(t));
        let sx = 0, sy = 0, sw = 0;
        for (const t of ids) { const w = Math.sqrt(q.themen[t]); sx += pos.get(t).x * w; sy += pos.get(t).y * w; sw += w; }
        let tx = sw ? sx / sw : cx, ty = sw ? sy / sw : cy;
        if (ids.length === 1) { tx = cx + (tx - cx) * 0.8; ty = cy + (ty - cy) * 0.8; }
        const h = hash(q.key), wink = h * Math.PI * 2, d = 3 + h * 9;
        return { key: q.key, tx, ty, x: tx + Math.cos(wink) * d, y: ty + Math.sin(wink) * d, r: Math.min(9, 2.6 + Math.sqrt(q.belege) * 1.1) * f };
      });
      const knoten = [...pos.values()];
      for (let it = 0; it < 280; it++) {
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          for (let j = i + 1; j < pts.length; j++) {
            const o = pts[j], dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 0.01, min = p.r + o.r + 1.4;
            if (d < min) { const m = (min - d) / 2 / d; p.x -= dx * m; p.y -= dy * m; o.x += dx * m; o.y += dy * m; }
          }
          for (const k of knoten) {
            const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy) || 0.01, min = p.r + k.r + 3;
            if (d < min) { const m = (min - d) / d; p.x += dx * m; p.y += dy * m; }
          }
          p.x += (p.tx - p.x) * 0.02; p.y += (p.ty - p.y) * 0.02;
        }
      }
      const qpos = new Map(pts.map(p => [p.key, p]));
      return (layoutCache[key] = { W, H, cx, cy, RK, pos, qpos });
    }
    function netz(Z) {
      const L = layoutNetz(S.schmal), sel = S.auswahl;
      const svg = svgNeu(L.W, L.H, 'Netzwerk der Themen und Quellen');
      const gl = X.s('g', { class: 'qt-links' }), gq = X.s('g'), gt = X.s('g');
      svg.append(gl, gq, gt);
      const themenAn = new Set();
      for (const e of Z.liste) if (sel && passt(e)) e.th.forEach(t => themenAn.add(t));
      if (sel && sel.art === 'thema') themenAn.add(sel.id);
      for (const e of Z.liste) {
        const p = L.qpos.get(e.q.key), an = sel && passt(e);
        for (const t of e.th) {
          const k = L.pos.get(t);
          const staerker = an && (!sel || sel.art !== 'thema' || t === sel.id);
          gl.appendChild(X.s('line', { x1: p.x, y1: p.y, x2: k.x, y2: k.y, stroke: farbe(t),
            'stroke-width': an ? (staerker ? 1.6 : 1.1) : 0.8, 'stroke-opacity': sel ? (an ? (staerker ? 0.85 : 0.45) : 0.04) : 0.2 }));
        }
      }
      for (const e of Z.liste) {
        const p = L.qpos.get(e.q.key), an = !sel || passt(e), mehr = e.th.length > 1, u = ung(e.q);
        const g = X.s('g', { class: 'qt-quelle', opacity: an ? 1 : 0.15 });
        const ton = mehr ? 'var(--fg)' : farbe(e.th[0]);
        g.appendChild(X.s('circle', { cx: p.x, cy: p.y, r: Math.max(p.r + 3, 7), fill: 'transparent' }));
        // nicht zitierte Paper als Ring (Fläche in Hintergrundfarbe), zitierte als gefüllter Punkt
        g.appendChild(X.s('circle', { cx: p.x, cy: p.y, r: u ? Math.max(p.r, 3.2) : p.r, fill: u ? 'var(--bg)' : ton, stroke: u ? ton : 'var(--bg)', 'stroke-width': u ? 1.6 : 1.5,
          class: sel && sel.art === 'quelle' && sel.key === e.q.key ? 'qt-gewaehlt' : '' }));
        interaktiv(g, { fokus: false, tipp: () => `<strong>${esc(e.q.kurz)}</strong><br>${e.th.map(t => esc(name(t))).join(', ')}<br><span class="klein">${u ? 'nicht zitiert, im Vault abgelegt' : `${zahl(e.q.belege)} Belegstellen`}</span>`,
          klick: () => waehlen({ art: 'quelle', key: e.q.key }) });
        gq.appendChild(g);
      }
      for (const t of reihe) {
        const k = L.pos.get(t), n = Z.proThema.get(t).length, an = !sel || themenAn.has(t);
        const g = X.s('g', { class: 'qt-thema' + (sel && sel.art === 'thema' && sel.id === t ? ' qt-gewaehlt' : ''), opacity: an ? 1 : 0.3 });
        g.appendChild(X.s('circle', { cx: k.x, cy: k.y, r: k.r, fill: farbe(t), stroke: 'var(--bg)', 'stroke-width': 2, class: 'qt-knoten' }));
        const lr = L.RK + k.r + 8;
        beschriftung(g, L.cx + lr * Math.cos(k.a), L.cy + lr * Math.sin(k.a), k.a, S.schmal ? [name(t, true)] : zeilenTeilen(name(t), 22), zahl(n), S.schmal ? 15 : 17);
        interaktiv(g, { label: `${name(t)}: ${quellenWort(n)}`, tipp: () => `<strong>${esc(name(t))}</strong><br>${mitUngenutzt(Z.proThema.get(t))}<br>${zahl(Z.proThema.get(t).filter(e => e.th.length > 1).length)} auch in anderen Themen`,
          klick: () => waehlen({ art: 'thema', id: t }) });
        gt.appendChild(g);
      }
      flaeche.appendChild(svg);
      legende.append(legendeChips(), U.el('span', { class: 'qt-gruppe' }, U.el('span', { class: 'qt-punkt', style: { background: 'var(--fg)' } }), 'Quelle in mehreren Themen'),
        S.bestand !== 'zitiert' ? U.el('span', { class: 'qt-gruppe' }, U.el('span', { class: 'qt-punkt qt-ring' }), 'nicht zitiert, im Vault abgelegt') : null,
        U.el('span', {}, 'Punktgröße: Zahl der Belegstellen'));
    }

    // --- Matrix ------------------------------------------------------------------------------------
    function matrix(Z) {
      const n = reihe.length, sel = S.auswahl, schmal = S.schmal;
      const L = schmal ? 138 : 300, Tm = schmal ? 108 : 132, c = schmal ? 28 : 42;
      const W = L + n * c + (schmal ? 44 : 70), H = Tm + n * c + 8;
      const svg = svgNeu(W, H, 'Überschneidungsmatrix der Themen');
      const wert = (a, b) => {
        if (a === b) return Z.proThema.get(a).length;
        const g = (Z.paar.get(pk(a, b)) || []).length;
        if (!S.jaccard) return g;
        const u = Z.proThema.get(a).length + Z.proThema.get(b).length - g;
        return u ? g / u : 0;
      };
      let max = 0;
      for (const a of reihe) for (const b of reihe) if (a !== b) max = Math.max(max, wert(a, b));
      const [r0, r1] = istDunkel() ? RAMPE.dunkel : RAMPE.hell;
      const ton = v => U.lerpHex ? U.lerpHex(r0, r1, Math.pow(v / (max || 1), 0.8)) : r1;
      const zeileAn = t => !sel || (sel.art === 'thema' && sel.id === t) || (sel.art === 'paar' && (sel.a === t || sel.b === t)) || (sel.art === 'kombi' && sel.ids.includes(t)) || sel.art === 'quelle';
      reihe.forEach((a, i) => {
        const y = Tm + i * c;
        const gl = X.s('g', { class: 'qt-zeile', opacity: zeileAn(a) ? 1 : 0.45 });
        gl.appendChild(X.s('rect', { x: L - 13, y: y + c / 2 - 4, width: 8, height: 8, rx: 2, fill: farbe(a) }));
        gl.appendChild(X.s('text', { x: L - 19, y: y + c / 2 + 4.5, 'text-anchor': 'end', class: 'qt-label' + (sel && sel.art === 'thema' && sel.id === a ? ' qt-fett' : '') }, name(a, schmal)));
        interaktiv(gl, { label: name(a), tipp: () => `<strong>${esc(name(a))}</strong><br>${quellenWort(Z.proThema.get(a).length)}`, klick: () => waehlen({ art: 'thema', id: a }) });
        svg.appendChild(gl);
        const x = L + i * c + c / 2;
        svg.appendChild(X.s('text', { x, y: Tm - 8, transform: `rotate(-45 ${x} ${Tm - 8})`, class: 'qt-label qt-spalte', opacity: zeileAn(a) ? 1 : 0.45 }, name(a, true)));
      });
      reihe.forEach((a, i) => reihe.forEach((b, j) => {
        const v = wert(a, b), diag = a === b, x = L + j * c, y = Tm + i * c;
        const an = !sel || (sel.art === 'thema' && (sel.id === a || sel.id === b)) || (sel.art === 'paar' && pk(a, b) === pk(sel.a, sel.b) && !diag)
          || (sel.art === 'kombi' && sel.ids.includes(a) && sel.ids.includes(b)) || sel.art === 'quelle';
        const gewaehlt = sel && sel.art === 'paar' && !diag && pk(a, b) === pk(sel.a, sel.b);
        const g = X.s('g', { opacity: an ? 1 : 0.3 });
        const fill = diag ? 'var(--bg2)' : (v > 0 ? ton(v) : 'var(--bg2)');
        g.appendChild(X.s('rect', { x: x + 1, y: y + 1, width: c - 2, height: c - 2, rx: 3, fill,
          stroke: gewaehlt ? 'var(--akzent)' : (diag ? farbe(a) : 'none'), 'stroke-width': gewaehlt ? 3 : (diag ? 1.5 : 0) }));
        if (v > 0) {
          const txt = S.jaccard && !diag ? X.zahl(v, 2) : zahl(v);
          g.appendChild(X.s('text', { x: x + c / 2, y: y + c / 2 + (schmal ? 3.5 : 4.5), 'text-anchor': 'middle', class: 'qt-zelle' + (diag ? ' qt-fett' : ''),
            fill: diag ? 'var(--fg)' : U.kontrastText(fill) }, txt));
        }
        const gem = (Z.paar.get(pk(a, b)) || []).length;
        interaktiv(g, { fokus: false,
          tipp: () => diag ? `<strong>${esc(name(a))}</strong><br>${mitUngenutzt(Z.proThema.get(a))}` :
            `<strong>${esc(name(a))}</strong> und <strong>${esc(name(b))}</strong><br>${gem === 1 ? '1 gemeinsame Quelle' : `${zahl(gem)} gemeinsame Quellen`}${(() => { const u = (Z.paar.get(pk(a, b)) || []).filter(e => ung(e.q)).length; return u && S.bestand === 'alle' ? `, davon ${zahl(u)} nicht zitiert` : ''; })()}<br><span class="klein">Jaccard ${X.zahl(wert2J(a, b, gem), 2)}</span>`,
          klick: () => waehlen(diag ? { art: 'thema', id: a } : (gem ? { art: 'paar', a: pk(a, b).split('|')[0], b: pk(a, b).split('|')[1] } : null)) });
        svg.appendChild(g);
      }));
      function wert2J(a, b, g) { const u = Z.proThema.get(a).length + Z.proThema.get(b).length - g; return u ? g / u : 0; }
      flaeche.appendChild(svg);
      const verlauf = U.el('span', { class: 'qt-verlauf', style: { background: `linear-gradient(90deg, ${r0}, ${r1})` } });
      legende.append(U.el('span', { class: 'qt-gruppe' }, '0', verlauf, S.jaccard ? X.zahl(max, 2) : zahl(max)),
        U.el('span', {}, S.jaccard ? 'Jaccard: gemeinsame Quellen geteilt durch die Quellen beider Themen zusammen' : 'Zahl der gemeinsamen Quellen'),
        U.el('span', {}, 'Diagonale: Quellen je Thema'));
    }

    // --- Schnittmengen (UpSet) ---------------------------------------------------------------------
    function upset(Z) {
      const sel = S.auswahl, schmal = S.schmal, n = reihe.length;
      const alle = [...Z.kombi.values()].sort((a, b) => b.eintraege.length - a.eintraege.length || b.ids.length - a.ids.length || rang.get(a.ids[0]) - rang.get(b.ids[0]));
      const groesser = alle.filter(k => k.eintraege.length >= S.minKombi);
      const grenze = schmal ? 16 : 36, kombis = groesser.slice(0, grenze);
      const L = schmal ? 122 : 366, rh = schmal ? 20 : 24, top = 22, hb = schmal ? 120 : 170;
      const maxW = schmal ? 520 : 900, cw = Math.max(9, Math.min(schmal ? 22 : 26, (maxW - L - 10) / Math.max(1, kombis.length)));
      const W = Math.max(schmal ? 360 : 520, L + kombis.length * cw + 10), y0 = top + hb + 10, H = y0 + n * rh + 8;
      const svg = svgNeu(W, H, 'Schnittmengen der Themen');
      const maxK = Math.max(1, ...kombis.map(k => k.eintraege.length));
      const maxT = Math.max(1, ...reihe.map(t => Z.proThema.get(t).length));
      reihe.forEach((t, i) => {
        const y = y0 + i * rh;
        if (i % 2 === 0) svg.appendChild(X.s('rect', { x: 0, y, width: W, height: rh, fill: 'var(--bg2)' }));
      });
      const kombiAn = k => !sel || (sel.art === 'thema' && k.ids.includes(sel.id)) || (sel.art === 'kombi' && sel.ids.join('+') === k.ids.join('+'))
        || (sel.art === 'paar' && k.ids.includes(sel.a) && k.ids.includes(sel.b)) || (sel.art === 'quelle' && k.eintraege.some(e => e.q.key === sel.key));
      reihe.forEach((t, i) => {
        const y = y0 + i * rh, nT = Z.proThema.get(t).length;
        const g = X.s('g', { opacity: !sel || sel.art !== 'thema' || sel.id === t ? 1 : 0.5 });
        if (!schmal) {
          const bw = nT / maxT * 58;
          g.appendChild(X.s('rect', { x: 92 - bw, y: y + 5, width: Math.max(bw, nT ? 2 : 0), height: rh - 10, rx: 2, fill: 'var(--fg2)', 'fill-opacity': 0.45 }));
          g.appendChild(X.s('text', { x: 92 - bw - 4, y: y + rh / 2 + 4, 'text-anchor': 'end', class: 'qt-zelle', fill: 'var(--fg2)' }, zahl(nT)));
        }
        const lx = schmal ? 4 : 102;
        g.appendChild(X.s('rect', { x: lx, y: y + rh / 2 - 4, width: 8, height: 8, rx: 2, fill: farbe(t) }));
        g.appendChild(X.s('text', { x: lx + 13, y: y + rh / 2 + 4.5, class: 'qt-label' + (sel && sel.art === 'thema' && sel.id === t ? ' qt-fett' : '') }, schmal ? `${name(t, true)} ${zahl(nT)}` : name(t)));
        interaktiv(g, { label: name(t), tipp: () => `<strong>${esc(name(t))}</strong><br>${mitUngenutzt(Z.proThema.get(t))}`, klick: () => waehlen({ art: 'thema', id: t }) });
        svg.appendChild(g);
      });
      kombis.forEach((k, j) => {
        const x = L + j * cw, cxm = x + cw / 2, m = k.eintraege.length, h = m / maxK * hb, an = kombiAn(k);
        const gewaehlt = sel && sel.art === 'kombi' && sel.ids.join('+') === k.ids.join('+');
        const g = X.s('g', { opacity: an ? 1 : 0.25 });
        g.appendChild(X.s('rect', { x, y: top - 18, width: cw, height: H - top + 18, fill: 'transparent' }));
        // gestapelt: unten zitierte Quellen (voll), oben nicht zitierte (blass)
        const mu = k.eintraege.filter(e => ung(e.q)).length, hu = mu / maxK * hb;
        g.appendChild(X.s('rect', { x: x + 2, y: top + hb - h, width: cw - 4, height: Math.max(h, 1), rx: 3, fill: gewaehlt ? 'var(--akzent)' : 'var(--fg2)', 'fill-opacity': mu === m ? 0.35 : 1 }));
        if (mu && mu < m) g.appendChild(X.s('rect', { x: x + 2, y: top + hb - h, width: cw - 4, height: Math.max(hu - 1, 1), rx: 3, fill: 'var(--bg)', 'fill-opacity': 0.65 }));
        if (cw >= 11) g.appendChild(X.s('text', { x: cxm, y: top + hb - h - 5, 'text-anchor': 'middle', class: 'qt-zelle' + (cw < 16 ? ' qt-eng' : ''), fill: 'var(--fg2)' }, zahl(m)));
        const rows = k.ids.map(t => rang.get(t));
        if (rows.length > 1) g.appendChild(X.s('line', { x1: cxm, x2: cxm, y1: y0 + Math.min(...rows) * rh + rh / 2, y2: y0 + Math.max(...rows) * rh + rh / 2, stroke: 'var(--fg)', 'stroke-width': 2 }));
        reihe.forEach((t, i) => {
          const drin = k.ids.includes(t);
          g.appendChild(X.s('circle', { cx: cxm, cy: y0 + i * rh + rh / 2, r: drin ? Math.min(5, cw / 2 - 1.5) : Math.min(3.2, cw / 2 - 2.5), fill: drin ? 'var(--fg)' : 'var(--bg3)' }));
        });
        interaktiv(g, { fokus: j < 40, label: `${k.ids.map(t => name(t)).join(' und ')}: ${quellenWort(m)}`,
          tipp: () => `${k.ids.map(t => `<strong>${esc(name(t))}</strong>`).join(' + ')}<br>${mitUngenutzt(k.eintraege)}, genau in ${k.ids.length === 1 ? 'diesem Thema' : 'diesen Themen'}`,
          klick: () => waehlen({ art: 'kombi', ids: k.ids }) });
        svg.appendChild(g);
      });
      if (!kombis.length) svg.appendChild(X.s('text', { x: L, y: top + hb / 2, class: 'qt-label' }, 'Keine Kombination bei diesem Filter'));
      flaeche.appendChild(svg);
      const rest = groesser.length - kombis.length;
      legende.append(U.el('span', {}, `${zahl(kombis.length)} von ${zahl(alle.length)} Kombinationen` + (rest > 0 ? `, ${zahl(rest)} kleinere ausgeblendet` : '')),
        U.el('span', {}, 'Jede Quelle zählt genau einmal, in der Spalte ihrer Themenkombination'),
        S.bestand === 'alle' ? U.el('span', {}, 'Balken: kräftig zitiert, blass nicht zitiert') : null);
    }

    // --- Sehnendiagramm ----------------------------------------------------------------------------
    function sehnen(Z) {
      const sel = S.auswahl, schmal = S.schmal, n = reihe.length;
      const W = schmal ? 460 : 900, H = schmal ? 420 : 700, cx = W / 2, cy = H / 2, Ri = schmal ? 104 : 222, Ro = Ri + (schmal ? 11 : 16);
      const M = (a, b) => a === b ? 0 : (Z.paar.get(pk(a, b)) || []).length;
      const tot = reihe.map(a => reihe.reduce((s, b) => s + M(a, b), 0));
      // Mindestbogen, damit kleine Themen Platz für ihre Beschriftung behalten (Bänder bleiben maßstäblich)
      const sum = tot.reduce((a, b) => a + b, 0) || 1, stub = sum * 0.03;
      const gap = 0.035, k = (Math.PI * 2 - n * gap) / tot.reduce((s, v) => s + Math.max(v, stub), 0);
      const bogen = [], sub = new Map();
      let a = -Math.PI / 2 + gap / 2;
      reihe.forEach((t, i) => {
        const a0 = a, a1 = a + Math.max(tot[i], stub) * k;
        bogen.push({ t, a0, a1, tot: tot[i] });
        let s = a0;
        for (let d = 1; d < n; d++) { const b = reihe[(i + d) % n], w = M(t, b) * k; sub.set(t + '>' + b, [s, s + w]); s += w; }
        a = a1 + gap;
      });
      const p = (ang, r) => `${(cx + r * Math.cos(ang)).toFixed(2)} ${(cy + r * Math.sin(ang)).toFixed(2)}`;
      const svg = svgNeu(W, H, 'Sehnendiagramm der Themen');
      const gb = X.s('g'), ga = X.s('g');
      svg.append(gb, ga);
      const themenSel = sel ? (sel.art === 'thema' ? [sel.id] : sel.art === 'paar' ? [sel.a, sel.b] : sel.art === 'kombi' ? sel.ids
        : sel.art === 'quelle' ? ((Z.liste.find(e => e.q.key === sel.key) || {}).th || []) : []) : [];
      const bandAn = (x, y) => !sel || (sel.art === 'thema' ? (x === sel.id || y === sel.id) : themenSel.includes(x) && themenSel.includes(y));
      const baender = [];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const x = reihe[i], y = reihe[j], m = M(x, y);
        if (!m) continue;
        const [s0, s1] = sub.get(x + '>' + y), [t0, t1] = sub.get(y + '>' + x);
        const d = `M ${p(s0, Ri)} A ${Ri} ${Ri} 0 ${s1 - s0 > Math.PI ? 1 : 0} 1 ${p(s1, Ri)} Q ${cx} ${cy} ${p(t0, Ri)} A ${Ri} ${Ri} 0 ${t1 - t0 > Math.PI ? 1 : 0} 1 ${p(t1, Ri)} Q ${cx} ${cy} ${p(s0, Ri)} Z`;
        const fx = tot[i] >= tot[j] ? x : y, an = bandAn(x, y);
        const gewaehlt = sel && sel.art === 'paar' && pk(x, y) === pk(sel.a, sel.b);
        const pfad = X.s('path', { d, fill: farbe(fx), 'fill-opacity': sel ? (an ? 0.8 : 0.06) : 0.5, stroke: gewaehlt ? 'var(--akzent)' : 'var(--bg)', 'stroke-width': gewaehlt ? 2 : 0.6, class: 'qt-band' });
        interaktiv(pfad, { fokus: false,
          tipp: () => `<strong>${esc(name(x))}</strong> und <strong>${esc(name(y))}</strong><br>${m === 1 ? '1 gemeinsame Quelle' : `${zahl(m)} gemeinsame Quellen`}${(() => { const u = (Z.paar.get(pk(x, y)) || []).filter(e => ung(e.q)).length; return u && S.bestand === 'alle' ? `, davon ${zahl(u)} nicht zitiert` : ''; })()}`,
          klick: () => waehlen({ art: 'paar', a: pk(x, y).split('|')[0], b: pk(x, y).split('|')[1] }) });
        pfad.addEventListener('mouseenter', () => { if (!sel) { svg.classList.add('qt-schwebt'); pfad.classList.add('qt-an'); } });
        pfad.addEventListener('mouseleave', () => { svg.classList.remove('qt-schwebt'); pfad.classList.remove('qt-an'); });
        baender.push(pfad);
      }
      baender.forEach(b => gb.appendChild(b));
      for (const b of bogen) {
        const t = b.t, an = !sel || themenSel.includes(t) || (sel.art === 'thema' && M(t, sel.id) > 0);
        const g = X.s('g', { opacity: an ? 1 : 0.3 });
        const d = `M ${p(b.a0, Ri + 2)} A ${Ri + 2} ${Ri + 2} 0 ${b.a1 - b.a0 > Math.PI ? 1 : 0} 1 ${p(b.a1, Ri + 2)} L ${p(b.a1, Ro)} A ${Ro} ${Ro} 0 ${b.a1 - b.a0 > Math.PI ? 1 : 0} 0 ${p(b.a0, Ro)} Z`;
        g.appendChild(X.s('path', { d, fill: farbe(t), stroke: sel && sel.art === 'thema' && sel.id === t ? 'var(--akzent)' : 'none', 'stroke-width': 2 }));
        const mid = (b.a0 + b.a1) / 2, lr = Ro + 9, nT = Z.proThema.get(t).length;
        beschriftung(g, cx + lr * Math.cos(mid), cy + lr * Math.sin(mid), mid, schmal ? [name(t, true)] : zeilenTeilen(name(t), 22), zahl(nT), schmal ? 15 : 17);
        interaktiv(g, { label: `${name(t)}: ${quellenWort(nT)}`,
          tipp: () => `<strong>${esc(name(t))}</strong><br>${mitUngenutzt(Z.proThema.get(t))}<br>Bogen: ${zahl(b.tot)} geteilte Zuordnungen`,
          klick: () => waehlen({ art: 'thema', id: t }) });
        ga.appendChild(g);
      }
      flaeche.appendChild(svg);
      legende.append(legendeChips(), U.el('span', {}, 'Bandbreite: gemeinsame Quellen eines Themenpaares. Eine Quelle in drei Themen zählt in drei Paaren.'));
    }

    // --- Infofeld ----------------------------------------------------------------------------------
    function chip(t, mitText) {
      return U.el('span', { class: 'qt-chip', title: name(t) }, U.el('span', { class: 'qt-punkt', style: { background: farbe(t) } }), mitText ? name(t) : null);
    }
    function liste(eintraege) {
      const sortiert = [...eintraege].sort((a, b) => ung(a.q) - ung(b.q) || b.th.length - a.th.length || b.q.belege - a.q.belege || a.q.kurz.localeCompare(b.q.kurz, 'de'));
      const ul = U.el('ul', { class: 'qt-liste' });
      for (const e of sortiert) {
        // Klick auf den Namen zeigt die Vollangabe (Beleg-Popup), Klick auf die übrige Zeile wählt die Quelle
        const li = U.el('li', {}, U.el('button', { type: 'button', class: 'qt-q', title: 'Diese Quelle auswählen', onclick: ev => { if (!(ev.target.closest && ev.target.closest('.citation'))) waehlen({ art: 'quelle', key: e.q.key }); } },
          U.el('span', { class: ung(e.q) ? 'citation qt-ungenutzt' : 'citation', 'data-cites': e.q.key, title: ung(e.q) ? `${e.q.kurz}: ${e.q.titel || ''}` : null }, e.q.kurz),
          U.el('span', { class: 'qt-chips' }, ...e.th.map(t => chip(t))),
          U.el('span', { class: 'klein' }, ung(e.q) ? 'nicht zitiert' : `${zahl(e.q.belege)}×`)));
        ul.appendChild(li);
      }
      return ul;
    }
    function info(Z) {
      R.info.innerHTML = '';
      const a = S.auswahl, add = (...k) => k.forEach(x => x && R.info.appendChild(x));
      if (!a) {
        const mehr = Z.liste.filter(e => e.th.length > 1), nu = Z.liste.filter(e => ung(e.q)).length;
        add(U.el('p', {}, 'Jeder Abschnitt der Arbeit ist einem oder mehreren Themen zugeordnet. Eine Quelle gehört zu jedem Thema, in dessen Abschnitten sie zitiert wird. Ein Klick auf ein Thema, ein Feld, eine Kombination oder eine Quelle zeigt die Quellen dazu.'),
          hatUngenutzt && S.bestand !== 'zitiert' ? U.el('p', {}, 'Nicht zitierte Paper (Ringe) liegen im Vault der Arbeit. Ihr Thema ergibt sich aus dem Ablageordner und, falls sie in einem früheren Stand belegt waren, aus dem Kapitel von damals.') : null,
          U.el('p', {}, U.el('strong', {}, `${quellenWort(Z.liste.length)}` + (nu ? ` (${zahl(Z.liste.length - nu)} zitiert, ${zahl(nu)} nicht zitiert)` : '') + `, ${zahl(mehr.length)} davon in mehreren Themen.`), ` Stand der Arbeit ${D.stand}.`));
        if (mehr.length) { add(U.el('p', { class: 'qt-unter' }, 'Quellen mit den meisten Themen')); add(liste(mehr.sort((x, y) => y.th.length - x.th.length || y.q.belege - x.q.belege).slice(0, 10))); }
        return;
      }
      const treffer = Z.liste.filter(passt);
      if (a.art === 'quelle') {
        const q = Q.find(x => x.key === a.key), e = Z.liste.find(x => x.q.key === a.key);
        if (!q) return;
        add(U.el('p', {}, U.el('strong', {}, q.kurz), ung(q) ? ` · ${q.typ} · nicht zitiert` : ` · ${q.typ} · ${zahl(q.belege)} Belegstellen`));
        const voll = literatur()[q.key];
        add(voll ? U.el('div', { class: 'hb-quelle', html: voll }) : U.el('div', { class: 'hb-quelle' }, `${q.kurz}: ${q.titel || q.key}`));
        if (ung(q)) {
          add(U.el('p', { class: 'qt-unter' }, 'Im Vault abgelegt in'));
          add(U.el('ul', { class: 'qt-abschnitte' }, ...(q.ablage || []).map(o => U.el('li', {}, o.replace(/\//g, ' › ')))));
          add(U.el('p', { class: 'klein' }, q.frueher ? 'War in einem früheren Stand der Arbeit belegt. Das Thema kommt aus dem Kapitel von damals und dem Ablageordner.' : 'Das Thema kommt aus dem Ablageordner.'));
          add(U.el('p', { class: 'qt-chips' }, ...((e && e.th) || Object.keys(q.themen)).map(t => U.el('button', { type: 'button', class: 'qt-chipknopf', onclick: () => waehlen({ art: 'thema', id: t }) }, chip(t, true)))));
          return;
        }
        for (const l of R.info.querySelectorAll('.hb-quelle a[href]')) { l.setAttribute('target', '_blank'); l.setAttribute('rel', 'noopener'); }
        add(U.el('p', { class: 'qt-chips' }, ...((e && e.th) || Object.keys(q.themen)).map(t => U.el('button', { type: 'button', class: 'qt-chipknopf', onclick: () => waehlen({ art: 'thema', id: t }) }, chip(t, true)))));
        add(U.el('p', { class: 'qt-unter' }, 'Zitiert in'));
        const ul = U.el('ul', { class: 'qt-abschnitte' });
        for (const [sid, n] of Object.entries(q.abschnitte)) {
          const ab = D.abschnitte[sid] || { titel: sid, teil: '', themen: [] };
          ul.appendChild(U.el('li', { class: S.teil && ab.teil !== S.teil ? 'qt-blass' : '' }, U.el('span', { class: 'klein' }, ab.teil + ' › '), ab.titel, ` (${n}×) `, ...ab.themen.map(t => chip(t))));
        }
        add(ul);
        return;
      }
      if (a.art === 'thema') {
        const alle = Z.proThema.get(a.id) || [], mehr = alle.filter(e => e.th.length > 1).length;
        add(U.el('p', {}, chip(a.id), ' ', U.el('strong', {}, name(a.id)), `: ${mitUngenutzt(alle)}. ${zahl(mehr)} auch in anderen Themen.`));
        const partner = reihe.filter(t => t !== a.id).map(t => [t, (Z.paar.get(pk(a.id, t)) || []).length]).filter(x => x[1]).sort((x, y) => y[1] - x[1]);
        if (partner.length) add(U.el('p', { class: 'qt-chips' }, U.el('span', { class: 'klein' }, 'Gemeinsam mit: '),
          ...partner.map(([t, m]) => U.el('button', { type: 'button', class: 'qt-chipknopf', title: `Gemeinsame Quellen mit ${name(t)}`, onclick: () => waehlen({ art: 'paar', a: pk(a.id, t).split('|')[0], b: pk(a.id, t).split('|')[1] }) }, chip(t, true), ` ${m}`))));
      } else if (a.art === 'paar') {
        const g = treffer.length, u = (Z.proThema.get(a.a) || []).length + (Z.proThema.get(a.b) || []).length - g;
        add(U.el('p', {}, chip(a.a), ' ', U.el('strong', {}, name(a.a)), ' und ', chip(a.b), ' ', U.el('strong', {}, name(a.b)),
          `: ${g === 1 ? '1 gemeinsame Quelle' : `${zahl(g)} gemeinsame Quellen`}${(() => { const nu = treffer.filter(e => ung(e.q)).length; return nu && S.bestand === 'alle' ? `, davon ${zahl(nu)} nicht zitiert` : ''; })()} (Jaccard ${X.zahl(u ? g / u : 0, 2)}).`));
      } else if (a.art === 'kombi') {
        add(U.el('p', {}, 'Genau ', ...a.ids.flatMap((t, i) => [i ? ' + ' : '', chip(t), ' ', U.el('strong', {}, name(t))]), `: ${mitUngenutzt(treffer)}.`));
      }
      if (!treffer.length) add(U.el('p', { class: 'hinweis' }, 'Bei diesem Filter keine Quellen.'));
      else add(liste(treffer));
    }

    // --- Zeichnen ----------------------------------------------------------------------------------
    function extraLeiste() {
      extra.innerHTML = '';
      if (S.modus === 'matrix') {
        const g = X.gruppe([['anzahl', 'Anzahl', 'Zahl der gemeinsamen Quellen'], ['jaccard', 'Jaccard', 'Anteil gemeinsamer Quellen an beiden Themen zusammen']], id => { S.jaccard = id === 'jaccard'; zeichnen(); });
        g.setzen(S.jaccard ? 'jaccard' : 'anzahl');
        extra.appendChild(g.el);
      } else if (S.modus === 'upset') {
        const r = X.regler('ab', { min: 1, max: 5, wert: S.minKombi, aria: 'Kleinste gezeigte Kombination', format: v => v === 1 ? '1 Quelle' : `${v} Quellen` }, v => { S.minKombi = v; zeichnen(); });
        extra.appendChild(r.el);
      }
    }
    function zeichnen() {
      const fokus = document.activeElement && R.wrap.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
      tipZu();
      const b = R.wrap.clientWidth;
      S.schmal = b > 0 && b < 600;
      const Z = berechnen();
      flaeche.innerHTML = ''; legende.innerHTML = '';
      ({ netz, matrix, upset, sehnen })[S.modus](Z);
      extraLeiste();
      const imBestand = Q.filter(q => S.bestand === 'alle' || (S.bestand === 'ungenutzt') === ung(q)).length;
      zaehler.textContent = `${quellenWort(Z.liste.length)} von ${zahl(imBestand)}`;
      aufheben.disabled = !S.auswahl;
      info(Z);
      if (fokus) { const el = [...flaeche.querySelectorAll('[aria-label]')].find(x => x.getAttribute('aria-label') === fokus); if (el) el.focus({ preventScroll: true }); }
    }
    let zuletztSchmal = null;
    if (window.ResizeObserver) {
      new ResizeObserver(U.debounce(() => {
        const s = R.wrap.clientWidth > 0 && R.wrap.clientWidth < 600;
        if (s !== zuletztSchmal) { zuletztSchmal = s; zeichnen(); }
      }, 150)).observe(R.wrap);
    }
    X.beiThema(R.wrap, zeichnen);
    zeichnen();
    zuletztSchmal = S.schmal;
  }
})();
