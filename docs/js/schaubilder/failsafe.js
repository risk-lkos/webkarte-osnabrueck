/* Schaubild "failsafe": Fail-Safe gegen Safe-to-Fail als schematische Kurven. Waagerecht die Staerke einer Stoerung,
   senkrecht die verbleibende Funktion des Netzes. Fail-Safe haelt im Bemessungsbereich die volle Funktion und bricht
   jenseits der Bemessung abrupt ein. Safe-to-Fail nimmt kleinere Einbussen in Kauf und verliert Funktion schrittweise.
   Der Umschalter verschiebt die Bemessungsgrenze, wenn sie auf stationaeren Klimadaten beruht und die Belastung
   gewachsen ist. Die Kurven sind keine Messwerte. */
(() => {
  const X = WK.sbx, U = WK.util;
  const B = 640, H = 320, L = 56, Rr = 20, O = 22, Un = 46;
  const PB = B - L - Rr, PH = H - O - Un;

  WK.schaubild.typ('failsafe', (spec, ctx) => {
    const R = X.rahmen('failsafe');
    aufbauen(R, spec || {}, ctx);
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    R.buehne.innerHTML = '';
    const F = X.farben();
    const S = { s: 0.5, veraltet: false };
    const grenze = () => (S.veraltet ? 0.34 : 0.62);
    // Fail-Safe: volle Funktion bis zur Bemessungsgrenze, danach steiler Einbruch
    const failsafe = s => { const b = grenze(); if (s <= b) return 1; return Math.max(0.06, 1 - (s - b) / 0.07 * 0.92) - Math.max(0, s - b - 0.07) * 0.02; };
    // Safe-to-Fail: kleine Einbussen frueh, aber kein Zusammenbruch
    const safefail = s => (s <= 0.12 ? 1 : 1 - 0.58 * Math.pow((s - 0.12) / 0.88, 1.15));
    const fx = s => L + s * PB, fy = f => O + (1 - f) * PH;
    const farbeFS = F.gesperrt || '#d7191c', farbeSF = F.fest || '#1b9e77';

    const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg fs-svg', role: 'img', 'aria-label': 'Verbleibende Funktion des Netzes in Abhängigkeit von der Stärke der Störung' });
    R.buehne.appendChild(svg);
    const g = X.s('g'); svg.appendChild(g);

    const leiste = X.regler('Stärke der Störung', { min: 0, max: 100, step: 1, wert: 50, format: v => v + ' %' }, v => { S.s = v / 100; zeichnen(); });
    const um = X.gruppe([['stationaer', 'Bemessung passt', 'Die Bemessung beruht auf Klimadaten, die noch zur heutigen Belastung passen'],
                         ['veraltet', 'Belastung gewachsen', 'Die Bemessung beruht auf stationären Klimadaten, die heutige Belastung liegt höher']],
      id => { S.veraltet = id === 'veraltet'; zeichnen(); });
    um.setzen('stationaer');
    R.leiste.appendChild(leiste.el);
    R.leiste.appendChild(U.el('span', { class: 'sb-luecke' }));
    R.leiste.appendChild(um.el);
    R.zweite.remove();

    function pfad(fn) {
      let d = '';
      for (let i = 0; i <= 200; i++) { const s = i / 200; d += (i ? 'L' : 'M') + fx(s).toFixed(1) + ',' + fy(fn(s)).toFixed(1); }
      return d;
    }
    function zeichnen() {
      g.innerHTML = '';
      // Achsen und Gitter
      for (const f of [0, 0.5, 1]) {
        g.appendChild(X.s('line', { x1: L, x2: L + PB, y1: fy(f), y2: fy(f), class: 'sbx-linie', 'stroke-width': f === 0 ? 1.2 : 0.5, 'stroke-dasharray': f === 0 ? null : '3 4', opacity: 0.7 }));
        g.appendChild(X.s('text', { x: L - 8, y: fy(f) + 4, 'text-anchor': 'end', class: 'sbx-achse' }, `${f * 100} %`));
      }
      g.appendChild(X.s('line', { x1: L, x2: L, y1: O, y2: O + PH, class: 'sbx-linie', 'stroke-width': 1.2 }));
      g.appendChild(X.s('text', { x: L + PB / 2, y: H - 8, 'text-anchor': 'middle', class: 'sbx-achse' }, 'Stärke der Störung →'));
      g.appendChild(X.s('text', { x: 14, y: O + PH / 2, 'text-anchor': 'middle', class: 'sbx-achse', transform: `rotate(-90 14 ${O + PH / 2})` }, 'verbleibende Funktion'));
      // Bemessungsbereich
      const b = grenze();
      g.appendChild(X.s('rect', { x: L, y: O, width: fx(b) - L, height: PH, fill: farbeFS, opacity: 0.06 }));
      g.appendChild(X.s('line', { x1: fx(b), x2: fx(b), y1: O, y2: O + PH, stroke: farbeFS, 'stroke-width': 1.2, 'stroke-dasharray': '5 4' }));
      g.appendChild(X.s('text', { x: fx(b) - 6, y: O + PH - 8, 'text-anchor': 'end', class: 'sbx-achse', 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4 }, S.veraltet ? 'Bemessung, heute schneller überschritten' : 'Bemessungsgrenze'));
      if (S.veraltet) {
        g.appendChild(X.s('line', { x1: fx(0.62), x2: fx(0.62), y1: O, y2: O + PH, class: 'sbx-linie', 'stroke-dasharray': '2 4', opacity: 0.6 }));
        g.appendChild(X.s('path', { d: `M${fx(0.6)},${O + 30} L${fx(0.37)},${O + 30}`, stroke: farbeFS, 'stroke-width': 1.5, 'marker-end': null }));
        g.appendChild(X.s('path', { d: `M${fx(0.37)},${O + 30} l7,-4 l0,8 z`, fill: farbeFS }));
      }
      // Kurven
      g.appendChild(X.s('path', { d: pfad(safefail), fill: 'none', stroke: farbeSF, 'stroke-width': 3.2 }));
      g.appendChild(X.s('path', { d: pfad(failsafe), fill: 'none', stroke: farbeFS, 'stroke-width': 3.2 }));
      g.appendChild(X.s('text', { x: fx(0.97), y: fy(safefail(0.97)) - 10, 'text-anchor': 'end', class: 'fs-name', fill: farbeSF }, 'Safe-to-Fail'));
      g.appendChild(X.s('text', { x: fx(0.97), y: fy(0.06) - 10, 'text-anchor': 'end', class: 'fs-name', fill: farbeFS }, 'Fail-Safe'));
      // aktuelle Stoerung
      const s = S.s, a = failsafe(s), c = safefail(s);
      g.appendChild(X.s('line', { x1: fx(s), x2: fx(s), y1: O, y2: O + PH, stroke: F.hervorhebung || '#d95f02', 'stroke-width': 2 }));
      for (const [f, farbe] of [[a, farbeFS], [c, farbeSF]]) g.appendChild(X.s('circle', { cx: fx(s), cy: fy(f), r: 6, fill: farbe, stroke: 'var(--bg)', 'stroke-width': 2 }));
      info(s, a, c, b);
    }
    function info(s, a, c, b) {
      R.info.innerHTML = '';
      const pz = v => X.zahl(Math.round(v * 100), 0) + ' %';
      let satz;
      if (s <= b && a > c + 0.01) satz = 'Die Störung liegt im Bemessungsbereich. Das Fail-Safe-System hält die volle Funktion, das Safe-to-Fail-System nimmt eine kleine Einbuße in Kauf.';
      else if (s <= b) satz = 'Eine kleine Störung: Beide Systeme behalten ihre Funktion.';
      else satz = 'Die Störung übersteigt die Bemessung. Das Fail-Safe-System bricht abrupt ein, das Safe-to-Fail-System verliert seine Funktion nur schrittweise.';
      R.info.appendChild(U.el('p', {}, U.el('strong', {}, `Fail-Safe ${pz(a)}, Safe-to-Fail ${pz(c)}. `), satz,
        S.veraltet ? ' Beruht die Bemessung auf stationären Klimadaten, wird sie bei wachsender Belastung früher überschritten. Für die I-80-Brücke über den Cedar River erwartet das Iowa DOT, dass ein bisher 60-jährliches Hochwasser im Lauf ihrer Lebensdauer zu einem 10-jährlichen wird (Markolf et al. 2019).' : ''));
      const hb = ctx && ctx.handbuch, kap = hb && hb.daten && hb.daten.kapitel.find(k => k.id === 'interviews');
      R.info.appendChild(U.el('div', { class: 'fs-zwei' },
        U.el('div', { style: { borderLeftColor: farbeFS } }, U.el('strong', {}, 'Fail-Safe'), U.el('p', {}, 'Störungen verhindern und die Wahrscheinlichkeit des Versagens senken. Robustheit durch Kontrolle, Verstärkung und Panzerung. Das Streben nach Konstanz kann die Resilienz langfristig untergraben.')),
        U.el('div', { style: { borderLeftColor: farbeSF } }, U.el('strong', {}, 'Safe-to-Fail'), U.el('p', {}, 'Störungen in Kauf nehmen und ihre Folgen begrenzen. Das System absorbiert, passt sich an und lernt. Neben Robustheit zählen Flexibilität und Agilität.'))));
      if (kap) R.info.appendChild(U.el('p', { class: 'klein' }, 'Schematische Kurven, keine Messwerte. Wie die befragten Akteure im Landkreis zwischen beiden Paradigmen stehen, zeigt das Kapitel ',
        U.el('button', { type: 'button', class: 'rw-link', onclick: () => hb.zeigeKapitel(kap.id, kap.folien.length - 1) }, kap.titel), '.'));
      else R.info.appendChild(U.el('p', { class: 'klein' }, 'Schematische Kurven, keine Messwerte.'));
    }
    zeichnen();
  }
})();
