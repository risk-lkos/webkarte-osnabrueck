/* Schaubild "balltal": Ball-und-Tal-Heuristik der Resilienz als kleine Simulation.
   Engineering Resilience: ein einziges Becken, gemessen wird die Rueckkehrzeit nach einer Stoerung.
   Ecological Resilience: zwei Becken (Attraktionsbereiche). Eine starke Stoerung hebt den Ball ueber die Schwelle,
   eine Dauerbelastung flacht das Ausgangsbecken ab, bis es am Kipppunkt verschwindet. Farben aus dem Abschnitt
   "schaubild" des Farbschemas. */
(() => {
  const U = WK.util, NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); return e; };
  const KRIT = 2 / (3 * Math.sqrt(3));             // Belastung, bei der das Ausgangsbecken verschwindet (Sattel-Knoten)

  WK.schaubild.typ('balltal', () => {
    const F = WK.stil.schaubild ? WK.stil.schaubild() : {};
    const ballFarbe = F.hervorhebung || '#d95f02', beckenFarbe = (F.farben || {})['5'] || '#53dfdd';
    const S = { modus: 'oekologisch', x: -1, v: 0, c: 0, lauf: null, t0: 0, ruhig: 0, zustand: 'start', maxX: -1 };
    const W = 640, H = 300, X0 = -2.1, X1 = 2.1;

    const V = x => S.modus === 'technisch' ? 0.55 * x * x : x ** 4 / 4 - x * x / 2 - S.c * x;
    const dV = x => S.modus === 'technisch' ? 1.1 * x : x ** 3 - x - S.c;
    const px = x => (x - X0) / (X1 - X0) * W;
    const yMin = () => S.modus === 'technisch' ? 0 : -0.75, yMax = () => S.modus === 'technisch' ? 2.4 : 1.6;
    const py = y => H - 30 - (y - yMin()) / (yMax() - yMin()) * (H - 70);

    const wrap = U.el('div', { class: 'sb sbx balltal' });
    const knopf = (t, titel, fn) => U.el('button', { type: 'button', title: titel, onclick: fn }, t);
    const bTech = knopf('Engineering Resilience', 'Ein Gleichgewicht, gemessen wird die Rückkehrzeit', () => modus('technisch'));
    const bOeko = knopf('Ecological Resilience', 'Mehrere Gleichgewichte, gemessen wird die Störung, die das System verkraftet', () => modus('oekologisch'));
    const stoer = U.el('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: 0.5, 'aria-label': 'Stärke der Störung' });
    const last = U.el('input', { type: 'range', min: 0, max: 1, step: 0.01, value: 0, 'aria-label': 'Dauerbelastung' });
    const lastZeile = U.el('label', { class: 'sbx-regler' }, 'Dauerbelastung ', last);
    const leiste = U.el('div', { class: 'sb-leiste' }, bTech, bOeko, U.el('span', { class: 'sb-luecke' }),
      U.el('label', { class: 'sbx-regler' }, 'Störung ', stoer), knopf('Anstoßen ›', 'Den Ball mit der eingestellten Stärke anstoßen', anstossen),
      knopf('Zurücksetzen', 'Ausgangszustand herstellen', zuruecksetzen));
    const zweite = U.el('div', { class: 'sb-leiste sbx-zweite' }, lastZeile);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sb-svg sbx-svg', role: 'img', 'aria-label': 'Ball-und-Tal-Heuristik' });
    const fuell = s('path', { fill: beckenFarbe, 'fill-opacity': 0.18 }), linie = s('path', { fill: 'none', class: 'sbx-linie', 'stroke-width': 3 });
    const ball = s('circle', { r: 13, fill: ballFarbe, stroke: '#fff', 'stroke-width': 2 });
    const marke = s('line', { class: 'sbx-schwelle', 'stroke-dasharray': '5 5', 'stroke-width': 1.5 });
    const label = (t) => { const e = s('text', { class: 'sbx-label', 'text-anchor': 'middle' }); e.textContent = t; return e; };
    const lA = label('Ausgangszustand'), lB = label('anderer Zustand'), lS = label('Schwelle');
    for (const e of [fuell, linie, marke, lA, lB, lS, ball]) svg.appendChild(e);
    const info = U.el('div', { class: 'sb-info' });
    wrap.appendChild(leiste); wrap.appendChild(zweite);
    wrap.appendChild(U.el('div', { class: 'sb-buehne sbx-buehne' }, svg));
    wrap.appendChild(info);
    last.addEventListener('input', () => { S.c = +last.value * 0.45; if (S.zustand !== 'kipp') laufen(); zeichnen(); text(); });

    function landschaft() {
      const pts = [];
      for (let i = 0; i <= 200; i++) { const x = X0 + (X1 - X0) * i / 200; pts.push([px(x), py(Math.min(V(x), yMax() + 0.3))]); }
      const d = 'M ' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L ');
      linie.setAttribute('d', d);
      fuell.setAttribute('d', d + ` L ${W} ${H} L 0 ${H} Z`);
    }
    function schwelle() {
      // lokales Maximum zwischen den Becken (nur oekologisch und solange es beide Becken gibt)
      if (S.modus !== 'oekologisch') return null;
      let best = null;
      for (let i = 1; i < 400; i++) { const x = -1.2 + 2.4 * i / 400; if (dV(x - 0.003) > 0 && dV(x + 0.003) < 0) { best = x; break; } }
      return best;
    }
    function zeichnen() {
      landschaft();
      const xs = schwelle();
      marke.style.display = xs === null ? 'none' : '';
      lS.style.display = xs === null ? 'none' : '';
      if (xs !== null) { marke.setAttribute('x1', px(xs)); marke.setAttribute('x2', px(xs)); marke.setAttribute('y1', py(V(xs)) - 4); marke.setAttribute('y2', H - 20); lS.setAttribute('x', px(xs)); lS.setAttribute('y', py(V(xs)) - 14); }
      const tech = S.modus === 'technisch';
      lA.setAttribute('x', px(tech ? 0 : -1)); lA.setAttribute('y', H - 8);
      lB.style.display = tech ? 'none' : ''; lB.setAttribute('x', px(1)); lB.setAttribute('y', H - 8);
      lastZeile.style.display = tech ? 'none' : '';
      ball.setAttribute('cx', px(S.x)); ball.setAttribute('cy', py(V(S.x)) - 13);
      bTech.classList.toggle('aktiv', tech); bOeko.classList.toggle('aktiv', !tech);
    }
    function text() {
      const tech = S.modus === 'technisch', nah = (a, b) => Math.abs(a - b) < 0.15;
      let t;
      if (tech) t = S.zustand === 'zurueck' ? `Der Ball ist nach ${U.formatZahl(S.dauer, 1)} s zurück im Gleichgewicht. Engineering Resilience misst genau diese Rückkehrzeit: Je schneller das System seinen einzigen Gleichgewichtszustand wieder erreicht, desto resilienter gilt es. Eine stärkere Störung verlängert die Rückkehr, ändert aber nichts am Ziel.`
        : 'Engineering Resilience kennt nur ein Gleichgewicht. Ein Anstoß lenkt das System aus, danach kehrt es zurück. Gemessen wird, wie schnell das geschieht.';
      else if (S.zustand === 'kipp') t = 'Die Dauerbelastung hat das Ausgangsbecken so weit abgeflacht, dass es verschwunden ist. Ohne jede weitere Störung rollt das System in den anderen Zustand. Das ist ein Kipppunkt: Die Belastung hat die Resilienz aufgezehrt, bevor ein Ereignis eintritt.';
      else if (S.zustand === 'gekippt' || (S.zustand === 'ruhe' && nah(S.x, posB()))) t = 'Die Störung hat den Ball über die Schwelle gehoben. Das System kehrt nicht zurück, es bleibt im anderen Zustand. Ecological Resilience misst, wie groß eine Störung sein darf, bevor das geschieht, also die Breite und Tiefe des Beckens.';
      else if (S.zustand === 'zurueck') t = 'Die Störung blieb unter der Schwelle, der Ball ist ins Ausgangsbecken zurückgekehrt. Mit der Dauerbelastung lässt sich zeigen, wie dieselbe Störung ein geschwächtes System über die Schwelle bringt.';
      else t = 'Ecological Resilience geht von mehreren möglichen Zuständen aus, hier zwei Becken. Resilient ist das System, solange Störungen es nicht über die Schwelle in das andere Becken heben. Die Dauerbelastung flacht das Ausgangsbecken ab.';
      info.innerHTML = ''; info.appendChild(U.el('p', {}, t));
      info.appendChild(U.el('p', { class: 'klein' }, 'Schematische Darstellung nach der Ball-und-Tal-Heuristik, siehe die Folie mit Belegen.'));
    }
    const posB = () => { let x = 1; for (let i = 0; i < 50; i++) x -= dV(x) / (3 * x * x - 1); return x; };
    function modus(m) { S.modus = m; zuruecksetzen(); }
    function zuruecksetzen() {
      stop(); S.c = S.modus === 'oekologisch' ? +last.value * 0.45 : 0;
      if (S.modus === 'oekologisch' && S.c >= KRIT) { last.value = 0; S.c = 0; }
      S.x = S.modus === 'technisch' ? 0 : -1; for (let i = 0; i < 40 && S.modus === 'oekologisch'; i++) S.x -= dV(S.x) / (3 * S.x * S.x - 1);
      S.v = 0; S.zustand = 'start'; zeichnen(); text();
    }
    function anstossen() { stop(); if (S.zustand !== 'start' && S.zustand !== 'zurueck') zuruecksetzen(); S.v = 0.6 + 3.0 * +stoer.value; S.zustand = 'laeuft'; laufen(); }
    function laufen() {
      if (S.lauf) return;
      const startX = S.x; S.t0 = performance.now(); S.ruhig = 0;
      const schritt = () => {
        // Daempfung so gewaehlt, dass der Ball in drei bis fuenf Sekunden zur Ruhe kommt und erst Stoerungen
        // ab etwa 0,9 die Schwelle ueberwinden (ohne Dauerbelastung)
        const dt = 1 / 60, g = S.modus === 'technisch' ? 6 : 5, d = S.modus === 'technisch' ? 2.6 : 1.8;
        for (let k = 0; k < 2; k++) { S.v += (-g * dV(S.x) - d * S.v) * dt / 2; S.x += S.v * dt / 2; }
        S.x = Math.max(X0 + 0.05, Math.min(X1 - 0.05, S.x));
        zeichnen();
        if (Math.abs(S.v) < 0.05 && Math.abs(dV(S.x)) < 0.05) S.ruhig++; else S.ruhig = 0;
        if (S.ruhig > 15) {
          stop();
          S.dauer = (performance.now() - S.t0) / 1000;
          if (S.modus === 'oekologisch' && S.c >= KRIT) S.zustand = 'kipp';
          else if (S.modus === 'oekologisch' && S.x > 0) S.zustand = startX < 0 && S.c < KRIT ? 'gekippt' : 'ruhe';
          else S.zustand = S.zustand === 'laeuft' ? 'zurueck' : 'ruhe';
          text();
        }
      };
      S.lauf = setInterval(() => { if (!wrap.isConnected) { stop(); return; } schritt(); }, 16);
    }
    function stop() { if (S.lauf) clearInterval(S.lauf); S.lauf = null; }
    zuruecksetzen();
    return wrap;
  });
})();
