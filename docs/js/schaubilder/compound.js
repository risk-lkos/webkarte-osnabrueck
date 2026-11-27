/* Schaubild "compound": Compound-Event gegen Aggregation. 1.500 simulierte Jahre mit zwei Treibern, deren statistische
   Abhaengigkeit ein Regler einstellt. Gezaehlt wird, wie oft beide zugleich ueber ihrem 90. Perzentil liegen, im
   Vergleich zur Erwartung bei Unabhaengigkeit. Ein Umschalter zeigt nach Leonard et al. Jahre mit extremer Auswirkung,
   in denen keiner der beiden Treiber fuer sich extrem ist. Die Werte sind simuliert (fester Zufallsstrom), nicht
   gemessen. Die Texte folgen dem Theoriekapitel und der Abgrenzung des Belastungsprofils in der Arbeit. */
(() => {
  const X = WK.sbx, U = WK.util;
  const N = 1500, Q90 = 1.2816, B = 560, H = 430, L = 58, O = 18, G = 360, MAX = 3.4;
  const BEISPIELE = {
    allgemein: { a: 'Treiber A', b: 'Treiber B', rho: 0.6 },
    hitze: { a: 'Hitzewelle', b: 'Dürre', rho: 0.7 },
    aggregation: { a: 'Waldbrand', b: 'Erdbeben', rho: 0 },
  };

  // fester Zufallsstrom: zwei unabhaengige Standardnormalreihen
  function grundwerte() {
    let s = 20211;
    const zufall = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const z1 = new Float64Array(N), z2 = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const u1 = Math.max(1e-12, zufall()), u2 = zufall(), u3 = Math.max(1e-12, zufall()), u4 = zufall();
      z1[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      z2[i] = Math.sqrt(-2 * Math.log(u3)) * Math.cos(2 * Math.PI * u4);
    }
    return { z1, z2 };
  }
  let GRUND = null;

  WK.schaubild.typ('compound', (spec, ctx) => {
    const R = X.rahmen('compound');
    aufbauen(R, spec || {}, ctx);
    return R.wrap;
  });

  function aufbauen(R, spec, ctx) {
    R.buehne.innerHTML = '';
    if (!GRUND) GRUND = grundwerte();
    const F = X.farben(), hb = ctx && ctx.handbuch;
    const bsp0 = BEISPIELE[spec.modus] ? spec.modus : 'allgemein';
    const S = { bsp: bsp0, rho: BEISPIELE[bsp0].rho, leonard: false };
    const farbe = { beide: F.hervorhebung || '#d95f02', a: (F.farben || {})['5'] || '#53dfdd', b: (F.farben || {})['4'] || '#44cf6e', leo: (F.farben || {})['6'] || '#a882ff' };

    const lw = X.leinwand(B, H); lw.c.classList.add('cp-leinwand');
    R.buehne.appendChild(lw.c);
    const beispiele = X.gruppe([['allgemein', 'Allgemein', 'Zwei Treiber ohne Beispiel'], ['hitze', 'Hitzewelle und Dürre', 'Beispiel für ein Compound-Event nach Simpson et al.'], ['aggregation', 'Waldbrand und Erdbeben', 'Beispiel für eine Aggregation nach Simpson et al.']],
      id => { S.bsp = id; S.rho = BEISPIELE[id].rho; reg.setzen(Math.round(S.rho * 100)); zeichnen(); });
    beispiele.setzen(S.bsp);
    R.leiste.appendChild(beispiele.el);
    const reg = X.regler('Abhängigkeit', { min: 0, max: 95, step: 5, wert: Math.round(S.rho * 100), format: v => X.zahl(v / 100, 2) }, v => { S.rho = v / 100; zeichnen(); });
    const leo = U.el('label', { class: 'sbx-regler' }, U.el('input', { type: 'checkbox', onchange: e => { S.leonard = e.target.checked; zeichnen(); } }), ' extreme Auswirkung aus beiden');
    R.zweite.appendChild(reg.el); R.zweite.appendChild(leo);

    const px = v => L + (Math.max(-MAX, Math.min(MAX, v)) + MAX) / (2 * MAX) * G;
    const py = v => O + G - (Math.max(-MAX, Math.min(MAX, v)) + MAX) / (2 * MAX) * G;

    function werte() {
      const r = S.rho, k = Math.sqrt(1 - r * r), a = new Float64Array(N), b = new Float64Array(N);
      for (let i = 0; i < N; i++) { a[i] = GRUND.z1[i]; b[i] = r * GRUND.z1[i] + k * GRUND.z2[i]; }
      // extreme Auswirkung: oberstes Zehntel der Summe beider Treiber, wie bei den einzelnen Treibern
      return { a, b, schwelleSumme: Q90 * Math.sqrt(2 + 2 * r) };
    }
    function zeichnen() {
      const g = lw.g, T = X.textFarben(R.wrap), W = werte(), bsp = BEISPIELE[S.bsp];
      g.clearRect(0, 0, B, H); g.fillStyle = T.bg; g.fillRect(0, 0, B, H);
      // Quadrant beider Extreme
      g.fillStyle = farbe.beide; g.globalAlpha = 0.1; g.fillRect(px(Q90), O, px(MAX) - px(Q90), py(Q90) - O); g.globalAlpha = 1;
      // Linie gleicher Auswirkung nach Leonard
      if (S.leonard) {
        g.strokeStyle = farbe.leo; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath();
        const s = W.schwelleSumme, a1 = Math.max(-MAX, s - MAX), a2 = Math.min(MAX, s + MAX);
        g.moveTo(px(a1), py(s - a1)); g.lineTo(px(a2), py(s - a2)); g.stroke(); g.setLineDash([]);
      }
      // Schwellen
      g.strokeStyle = T.fg2; g.lineWidth = 1; g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(px(Q90), O); g.lineTo(px(Q90), O + G); g.moveTo(L, py(Q90)); g.lineTo(L + G, py(Q90)); g.stroke(); g.setLineDash([]);
      g.strokeStyle = T.fg2; g.strokeRect(L, O, G, G);
      // Punkte
      const z = { beide: 0, a: 0, b: 0, leo: 0 };
      for (let i = 0; i < N; i++) {
        const a = W.a[i], b = W.b[i], ea = a > Q90, eb = b > Q90, el = S.leonard && !ea && !eb && a + b > W.schwelleSumme;
        let f = T.fg2, al = 0.35, r = 2;
        if (ea && eb) { f = farbe.beide; al = 0.95; r = 3.2; z.beide++; }
        else if (el) { f = farbe.leo; al = 0.95; r = 3.2; z.leo++; }
        else if (ea) { f = farbe.a; al = 0.7; z.a++; }
        else if (eb) { f = farbe.b; al = 0.7; z.b++; }
        g.globalAlpha = al; g.fillStyle = f; g.beginPath(); g.arc(px(a), py(b), r, 0, 2 * Math.PI); g.fill();
      }
      g.globalAlpha = 1;
      // Beschriftung
      g.fillStyle = T.fg; g.font = `13px ${T.schrift}`; g.textAlign = 'center';
      g.fillText(`${bsp.a} →`, L + G / 2, O + G + 30);
      g.save(); g.translate(18, O + G / 2); g.rotate(-Math.PI / 2); g.fillText(`${bsp.b} →`, 0, 0); g.restore();
      g.fillStyle = T.fg2; g.font = `11.5px ${T.schrift}`;
      g.fillText('90. Perzentil', px(Q90), O + G + 14);
      g.textAlign = 'left'; g.fillText('90. Perzentil', L + 4, py(Q90) - 5);
      g.fillStyle = farbe.beide; g.font = `bold 12.5px ${T.schrift}`; g.textAlign = 'right';
      g.fillText('beide extrem', L + G - 6, O + 16);
      // Legende rechts
      const lx = L + G + 18; let ly = O + 10;
      g.textAlign = 'left'; g.font = `12px ${T.schrift}`;
      const zeile = (f, t) => { g.fillStyle = f; g.beginPath(); g.arc(lx + 5, ly - 4, 5, 0, 2 * Math.PI); g.fill(); g.fillStyle = T.fg; g.fillText(t, lx + 16, ly); ly += 20; };
      zeile(farbe.beide, 'beide über Schwelle');
      zeile(farbe.a, `nur ${bsp.a}`);
      zeile(farbe.b, `nur ${bsp.b}`);
      if (S.leonard) zeile(farbe.leo, 'Auswirkung extrem');
      zeile(T.fg2, 'übrige Jahre');
      info(z);
    }
    function info(z) {
      R.info.innerHTML = '';
      const erwartet = N * 0.01, faktor = z.beide / erwartet, bsp = BEISPIELE[S.bsp];
      const kopf = `${X.zahl(z.beide, 0)} von ${X.zahl(N, 0)} Jahren mit beiden Treibern über dem 90. Perzentil, bei Unabhängigkeit wären rund ${X.zahl(erwartet, 0)} zu erwarten.`;
      let satz;
      if (S.rho < 0.15) satz = `Die Treiber sind unabhängig. Treffen ${bsp.a} und ${bsp.b} zusammen, ist das eine Aggregation, also das zufällige Zusammentreffen unabhängiger Risiken mit unterschiedlichen Ursachen.`;
      else satz = `Die Treiber hängen statistisch zusammen, gemeinsame Extreme sind hier ${X.zahl(faktor, 1)}-mal so häufig wie bei Unabhängigkeit. Ein Compound-Event verlangt solche statistisch abhängigen Treiber. Wer die Abhängigkeit übersieht, unterschätzt die Wahrscheinlichkeit des gemeinsamen Extrems.`;
      R.info.appendChild(U.el('p', {}, U.el('strong', {}, kopf + ' '), satz));
      if (S.leonard) {
        const satzLeo = z.leo === 0 ? 'Bei dieser Abhängigkeit liegt kein Jahr unter beiden Schwellen und erzeugt trotzdem eine extreme Auswirkung'
          : z.leo === 1 ? 'Ein Jahr liegt unter beiden Schwellen und erzeugt trotzdem eine extreme Auswirkung'
          : `${X.zahl(z.leo, 0)} Jahre liegen unter beiden Schwellen und erzeugen trotzdem eine extreme Auswirkung`;
        R.info.appendChild(U.el('p', {}, `Nach Leonard et al. zählt die Extremität der Auswirkung, nicht die der einzelnen Variablen. ${satzLeo}. Extrem heißt hier das oberste Zehntel der Summe beider Treiber, jenseits der gestrichelten Linie.`));
      }
      const kap = hb && hb.daten && hb.daten.kapitel.find(k => k.id === 'zusammenfuehrung');
      R.info.appendChild(U.el('p', { class: 'klein' }, 'In der Arbeit: Das Belastungsprofil zählt, wo die obersten Dezile dreier Indizes auf derselben Kante zusammenfallen. Es ist eine Aggregation und kein Compound-Event.',
        kap ? ' Siehe ' : '', kap ? U.el('button', { type: 'button', class: 'rw-link', onclick: () => hb.zeigeKapitel(kap.id, 0) }, kap.titel) : null, kap ? '.' : '',
        ' Die Punkte sind simulierte Jahre, keine Messwerte.'));
    }
    zeichnen();
    X.beiThema(lw.c, zeichnen);
  }
})();
