/* Schaubild "leistungskurve": Leistung eines Netzes ueber die Zeit vor, waehrend und nach einer Stoerung. An derselben
   Kurve lassen sich Robustheit (verbleibende Funktion), Vulnerabilitaet (Verlust), Zuverlaessigkeit (Schwelle der
   Nutzer), Resilienz (Absorption bis Erholung) und die Phasen des Disaster Life Cycle zeigen. Regler fuer die
   verbleibende Funktion und die Erholungsdauer, Umschalter fuer ein Folgeereignis. Schematisch, keine Messwerte.
   Die Texte folgen den Theoriekapiteln des Handbuchs. */
(() => {
  const X = WK.sbx, U = WK.util;
  const B = 640, H = 354, L = 52, Rr = 16, O = 40, Un = 54;
  const PB = B - L - Rr, PH = H - O - Un;
  const T0 = 0.3, FALL = 0.015, ABSORB = 0.12, SCHWELLE = 0.6, T_FOLGE = 0.58;
  const KONZEPTE = [
    ['robustheit', 'Robustheit'], ['vulnerabilitaet', 'Vulnerabilität'], ['zuverlaessigkeit', 'Zuverlässigkeit'],
    ['resilienz', 'Resilienz'], ['zyklus', 'Lebenszyklus'],
  ];
  const TEXT = {
    robustheit: ['Robustheit fragt, wie viel der Netzwerkfunktionalität nach einem Störungsereignis noch vorhanden ist. Sie misst ein Spektrum von 0 bis 100 Prozent. Zwischen Robustheit und Vulnerabilität besteht eine inverse Beziehung: Ein weniger vulnerables System ist robuster und umgekehrt.', 'theorie-rnp', 'robustheit'],
    vulnerabilitaet: ['Vulnerabilität fragt, wie anfällig ein System für Störungen ist und welche Schäden daraus resultieren. Zuverlässigkeit betrachtet die verbleibende Funktionalität, Vulnerabilität den potenziellen Verlust. Sie ist primär ein Pre-Disaster-Konzept und dient dazu, vor dem Ereignis zu erkennen, wo das System am anfälligsten ist. In der Arbeit misst die Verbindungsbedeutung diesen Verlust für die vollständige Sperrung einer einzelnen Kante.', 'theorie-rnp', 'vulnerabilitat'],
    zuverlaessigkeit: ['Zuverlässigkeit wird als Wahrscheinlichkeit gemessen, dass der Zustand des Netzwerks über einem vom Nutzer definierten Schwellenwert liegt, etwa einer noch akzeptablen Reisezeit. Robustheit misst ein Spektrum, Zuverlässigkeit prüft einen Schwellenwert.', 'theorie-rnp', 'zuverlassigkeit'],
    resilienz: ['Resilienz umfasst die Fähigkeit, Störungen mit möglichst geringen Leistungseinbußen zu absorbieren und innerhalb eines angemessenen Zeitrahmens zum normalen Betrieb zurückzukehren. Der Zeitraum beginnt mit dem Eintritt des Ereignisses und endet mit der Rückkehr in den stabilen Zustand. Resilienz umspannt damit den gesamten Bogen von der Absorption über die Bewältigung bis zur Erholung. Die Erholung erfasst die Arbeit nicht quantitativ, sie hängt von der Reaktion ab, die die Interviews erheben.', 'theorie-resilienz', 'resilienz-im-kontext-von-strassennetzen-rnp'],
    zyklus: ['Der Disaster Life Cycle hat vier Phasen. Minderung und Vorbereitung liegen vor dem Ereignis, Bewältigung und Erholung danach. Vulnerabilität ist primär ein Pre-Disaster-Konzept, Resilienz deckt den gesamten Zyklus ab.', 'theorie-resilienz', 'im-kontext-von-strassennetzen'],
  };

  WK.schaubild.typ('leistungskurve', (spec, ctx) => {
    const R = X.rahmen('leistungskurve');
    aufbauen(R, spec || {}, ctx);
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    R.buehne.innerHTML = '';
    const F = X.farben(), hb = ctx && ctx.handbuch;
    const S = { r: 0.35, dauer: 0.3, folge: false, fokus: TEXT[spec.modus] ? spec.modus : 'resilienz' };
    const hf = F.hervorhebung || '#d95f02', rot = F.gesperrt || '#d7191c', gruen = F.fest || '#1b9e77', gelb = F.aktuell || '#e6ab02';
    const fx = t => L + t * PB, fy = f => O + (1 - f) * PH;
    const glatt = u => u * u * (3 - 2 * u);

    // ein Ereignis ab Zeitpunkt t mit Ausgangsniveau a: Absturz auf a*r, Halten, Erholung auf 1
    function ereignis(t, a) {
      const tief = a * S.r, t1 = t + FALL + ABSORB, t2 = t1 + S.dauer;
      return { t, a, tief, t1, t2, wert: x => x < t ? null : x < t + FALL ? a + (tief - a) * (x - t) / FALL : x < t1 ? tief : x < t2 ? tief + (1 - tief) * glatt((x - t1) / S.dauer) : 1 };
    }
    function kurve() {
      const e1 = ereignis(T0, 1);
      let e2 = null;
      if (S.folge) { const a = e1.wert(T_FOLGE); e2 = ereignis(T_FOLGE, a === null ? 1 : a); }
      const f = x => { if (e2 && x >= e2.t) return e2.wert(x); const w = e1.wert(x); return w === null ? 1 : w; };
      return { e1, e2, f };
    }

    const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg lk-svg', role: 'img', 'aria-label': 'Leistung eines Netzes über die Zeit vor, während und nach einer Störung' });
    R.buehne.appendChild(svg);
    const g = X.s('g'); svg.appendChild(g);

    const gruppe = X.gruppe(KONZEPTE.map(([id, t]) => [id, t, `${t} an der Kurve zeigen`]), id => { S.fokus = id; zeichnen(); });
    gruppe.setzen(S.fokus);
    R.leiste.appendChild(gruppe.el);
    const regR = X.regler('verbleibende Funktion', { min: 0, max: 90, step: 5, wert: S.r * 100, format: v => v + ' %' }, v => { S.r = v / 100; zeichnen(); });
    const regD = X.regler('Erholungsdauer', { min: 10, max: 60, step: 5, wert: S.dauer * 100, format: v => v <= 20 ? 'kurz' : v >= 45 ? 'lang' : 'mittel' }, v => { S.dauer = v / 100; zeichnen(); });
    const folge = U.el('label', { class: 'sbx-regler' }, U.el('input', { type: 'checkbox', onchange: e => { S.folge = e.target.checked; zeichnen(); } }), ' Folgeereignis');
    R.zweite.appendChild(regR.el); R.zweite.appendChild(regD.el); R.zweite.appendChild(folge);

    function pfad(fn, von, bis) {
      let d = '';
      for (let i = 0; i <= 300; i++) { const t = von + (bis - von) * i / 300; d += (i ? 'L' : 'M') + fx(t).toFixed(1) + ',' + fy(fn(t)).toFixed(1); }
      return d;
    }
    function zeichnen() {
      g.innerHTML = '';
      const { e1, e2, f } = kurve();
      const ende = Math.min(1, (e2 ? e2.t2 : e1.t2));
      // Phasenbaender des Disaster Life Cycle
      const phasen = [[0, T0 * 0.5, 'Minderung'], [T0 * 0.5, T0, 'Vorbereitung'], [T0, e1.t1, 'Bewältigung'], [e1.t1, Math.min(1, e1.t2), 'Erholung']];
      phasen.forEach(([a, b, t], i) => {
        const z = S.fokus === 'zyklus';
        g.appendChild(X.s('rect', { x: fx(a), y: 6, width: Math.max(0, fx(b) - fx(a) - 2), height: 20, rx: 4, fill: i < 2 ? gruen : hf, opacity: z ? 0.32 : 0.12 }));
        g.appendChild(X.s('text', { x: (fx(a) + fx(b)) / 2, y: 20, 'text-anchor': 'middle', class: 'lk-phase' }, t));
      });
      // Achsen
      for (const v of [0, 0.5, 1]) {
        g.appendChild(X.s('line', { x1: L, x2: L + PB, y1: fy(v), y2: fy(v), class: 'sbx-linie', 'stroke-width': v === 0 ? 1.2 : 0.5, 'stroke-dasharray': v === 0 ? null : '3 4', opacity: 0.7 }));
        g.appendChild(X.s('text', { x: L - 8, y: fy(v) + 4, 'text-anchor': 'end', class: 'sbx-achse' }, `${v * 100} %`));
      }
      g.appendChild(X.s('line', { x1: L, x2: L, y1: O, y2: O + PH, class: 'sbx-linie', 'stroke-width': 1.2 }));
      g.appendChild(X.s('text', { x: L + PB / 2, y: H - 4, 'text-anchor': 'middle', class: 'sbx-achse' }, 'Zeit →'));
      g.appendChild(X.s('text', { x: 14, y: O + PH / 2, 'text-anchor': 'middle', class: 'sbx-achse', transform: `rotate(-90 14 ${O + PH / 2})` }, 'Leistung des Netzes'));
      // Verlustflaeche
      const flaeche = pfad(f, T0, ende) + `L${fx(ende)},${fy(1)}L${fx(T0)},${fy(1)}Z`;
      g.appendChild(X.s('path', { d: flaeche, fill: rot, opacity: S.fokus === 'resilienz' ? 0.22 : 0.08 }));
      // Ereignismarken
      for (const e of [e1, e2].filter(Boolean)) {
        g.appendChild(X.s('line', { x1: fx(e.t), x2: fx(e.t), y1: O, y2: O + PH, stroke: rot, 'stroke-width': 1.2, 'stroke-dasharray': '4 4' }));
        g.appendChild(X.s('text', { x: fx(e.t) + 4, y: O + PH - 6, class: 'sbx-achse' }, e === e1 ? 'Ereignis' : 'Folgeereignis'));
      }
      // Schwelle der Nutzer
      if (S.fokus === 'zuverlaessigkeit') {
        g.appendChild(X.s('line', { x1: L, x2: L + PB, y1: fy(SCHWELLE), y2: fy(SCHWELLE), stroke: gelb, 'stroke-width': 2, 'stroke-dasharray': '7 5' }));
        g.appendChild(X.s('text', { x: L + PB - 4, y: fy(SCHWELLE) - 6, 'text-anchor': 'end', class: 'lk-marke' }, 'Schwelle der Nutzer'));
        // Zeit unter der Schwelle markieren
        let a = null;
        for (let i = 0; i <= 400; i++) {
          const t = i / 400, unter = f(t) < SCHWELLE;
          if (unter && a === null) a = t;
          if ((!unter || i === 400) && a !== null) { g.appendChild(X.s('rect', { x: fx(a), y: O + PH + 4, width: fx(t) - fx(a), height: 6, fill: gelb })); a = null; }
        }
      }
      // Kurve
      g.appendChild(X.s('path', { d: pfad(f, 0, 1), fill: 'none', stroke: 'var(--fg)', 'stroke-width': 3 }));
      // Hervorhebungen je Konzept
      const xm = fx(e1.t + FALL + ABSORB / 2);
      if (S.fokus === 'robustheit') {
        pfeil(xm, fy(0), fy(e1.tief), gruen);
        g.appendChild(X.s('text', { x: xm + 8, y: (fy(0) + fy(e1.tief)) / 2 + 4, class: 'lk-marke', fill: gruen }, `verbleibende Funktion ${Math.round(e1.tief * 100)} %`));
      }
      if (S.fokus === 'vulnerabilitaet') {
        pfeil(xm, fy(1), fy(e1.tief), rot);
        g.appendChild(X.s('text', { x: xm + 8, y: (fy(1) + fy(e1.tief)) / 2 + 4, class: 'lk-marke', fill: rot }, `Verlust ${Math.round((1 - e1.tief) * 100)} %`));
      }
      if (S.fokus === 'resilienz') {
        const y = O + PH + 8;
        g.appendChild(X.s('path', { d: `M${fx(T0)},${y - 4}L${fx(T0)},${y}L${fx(Math.min(1, e1.t2))},${y}L${fx(Math.min(1, e1.t2))},${y - 4}`, fill: 'none', stroke: hf, 'stroke-width': 2 }));
        g.appendChild(X.s('text', { x: (fx(T0) + fx(Math.min(1, e1.t2))) / 2, y: y + 14, 'text-anchor': 'middle', class: 'lk-marke', fill: hf }, 'Absorption, Bewältigung, Erholung'));
      }
      info(e1, e2, f);
    }
    function pfeil(x, y1, y2, farbe) {
      g.appendChild(X.s('line', { x1: x, x2: x, y1, y2, stroke: farbe, 'stroke-width': 2.5 }));
      const r = y2 > y1 ? 1 : -1;
      g.appendChild(X.s('path', { d: `M${x - 6},${y2 - 9 * r}L${x + 6},${y2 - 9 * r}L${x},${y2}Z`, fill: farbe }));
    }
    function info(e1, e2, f) {
      R.info.innerHTML = '';
      const [text, kid, fid] = TEXT[S.fokus];
      const p = U.el('p', {}, text);
      if (S.fokus === 'zuverlaessigkeit') {
        let unter = 0; for (let i = 0; i < 400; i++) if (f(i / 400) < SCHWELLE) unter++;
        p.appendChild(document.createTextNode(` Im Schaubild liegt die Leistung während ${Math.round(unter / 4)} Prozent der gezeigten Zeit unter der Schwelle.`));
      }
      R.info.appendChild(p);
      if (e2) R.info.appendChild(U.el('p', {}, e2.a < 0.999
        ? `Das Folgeereignis trifft auf ein Netz, das sich noch nicht erholt hat, bei ${Math.round(e2.a * 100)} Prozent Leistung. Der neue Schaden beginnt auf diesem geschwächten Stand. Die Erholungszeit entscheidet, ob ein Folgeereignis auf ein noch geschwächtes System trifft.`
        : 'Das Folgeereignis trifft auf ein bereits erholtes Netz. Mit einer längeren Erholungsdauer träfe es auf ein noch geschwächtes System.'));
      const kap = hb && hb.daten && hb.daten.kapitel.find(k => k.id === kid);
      R.info.appendChild(U.el('p', { class: 'klein' }, 'Schematische Kurve, keine Messwerte.', kap ? ' Mehr dazu im Kapitel ' : '',
        kap ? U.el('button', { type: 'button', class: 'rw-link', onclick: () => hb.zeigeKapitel(kid, fid) }, kap.titel) : null, kap ? '.' : ''));
    }
    zeichnen();
  }
})();
