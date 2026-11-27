/* Schaubild "trichter": von allen Kanten des Analysebestands ueber die aktiven Kanten und die Bezugsmenge je Gefahr
   bis zum obersten Dezil und zum Belastungsprofil. Alle Zahlen zaehlt das Schaubild aus den Kartendaten, die
   Ausschluesse je Stufe stehen daneben. Ein Klick auf eine Stufe zeigt genau diese Kanten in der Karte. Die
   Balkenbreite ist logarithmisch, weil die Mengen von 72.238 bis zu einer einzigen Kante reichen. */
(() => {
  const X = WK.sbx, U = WK.util;

  WK.schaubild.typ('trichter', (spec, ctx) => {
    const R = X.rahmen('trichter');
    X.mitDaten(R, () => aufbauen(R, spec || {}, ctx));
    return R.wrap;
  });

  // Mengen aus den Kartendaten
  function zaehlen() {
    const z = { alle: 0, aktiv: 0, pl_qb: 0, pl_trocken: 0, pl_m: 0, pl_hoch: 0, fl_tiefe: 0, fl_quer: 0, fl_m: 0, fl_hoch: 0, fl_pruef: 0,
                ht_m: 0, ht_hoch: 0, ht_kern: 0, pr_eins: 0, pr_mehr: 0, pr_drei: 0 };
    for (const fe of WK.daten.features) {
      const p = fe.properties; z.alle++;
      if (p.fluvial_status === 'nur Ausdehnung') z.fl_pruef++;
      const k = (p.hoch_pluvial === 1) + (p.hoch_fluvial_bf === 1) + (p.hoch_heat === 1);
      if (k >= 1) z.pr_eins++; if (k >= 2) z.pr_mehr++; if (k === 3) z.pr_drei++;
      if (!(p.importance_s > 0)) continue;
      z.aktiv++;
      if (typeof p.vi_pct === 'number') z.pl_m++;
      else if (p.hazard_klasse === 'querbauwerk') z.pl_qb++;
      else z.pl_trocken++;
      if (p.hoch_pluvial === 1) z.pl_hoch++;
      if (p.fluvial_status === 'Tiefe HQextrem') { z.fl_tiefe++; if (typeof p.vi_pct_fluvial !== 'number') z.fl_quer++; }
      if (typeof p.vi_pct_fluvial === 'number') z.fl_m++;
      if (p.hoch_fluvial_bf === 1) z.fl_hoch++;
      if (typeof p.vi_pct_heat === 'number') z.ht_m++;
      if (p.hoch_heat === 1) z.ht_hoch++;
      if (p.robust_n === 4) z.ht_kern++;
    }
    return z;
  }

  function aufbauen(R, spec, ctx) {
    const z = zaehlen(), F = X.farben();
    const rolle = r => WK.stil.rampe(r).farbe(0.75);
    const grau = (F.farben || {})['6'] || '#8a8f98';
    const S = { gewaehlt: null };
    const breite = n => Math.max(2, Math.log10(n + 1) / Math.log10(z.alle + 1) * 100);
    const zahl = n => X.zahl(n, 0);

    // Stufen: text, n, farbe, Kartenangabe, Erklaerung, Ausschluesse
    const oben = [
      { id: 'alle', text: 'Analysebestand', n: z.alle, farbe: grau, karte: { leer: true, kontext: 'gesamt_dunkel', ansicht: 'landkreis' },
        info: 'Alle Kanten des Netzmodells, mit dem Landkreis und dem Ausweichraum der Nachbarkreise.' },
      { id: 'aktiv', text: 'aktive Kanten', n: z.aktiv, farbe: rolle('pluvial'), karte: { preset: 'importance_grau', ansicht: 'landkreis' }, minus: [[z.alle - z.aktiv, 'ohne Verbindungsbedeutung']],
        info: 'Nur Kanten, deren Sperrung mindestens eine Fahrt zwischen den Demand Nodes verlängert, tragen eine Verbindungsbedeutung über null. Sie sind der Ausgangspunkt aller drei Gefahren.' },
    ];
    const spalten = [
      { name: 'Starkregen', farbe: rolle('pluvial'), stufen: [
        { id: 'pl_m', text: 'überflutet und aktiv', n: z.pl_m, karte: { preset: 'pluvial_index', ansicht: 'landkreis' }, minus: [[z.pl_qb, 'Querbauwerke'], [z.pl_trocken, 'nicht überflutet oder ohne Stufe']],
          info: 'Die Bezugsmenge des Starkregens: aktive Kanten mit mindestens einem überfluteten Stützpunkt. Querbauwerke sind bei beiden Wassergefahren ausgeschlossen.' },
        { id: 'pl_hoch', text: 'oberstes Dezil', n: z.pl_hoch, karte: { variable: 'vi_pct', menge: { hoch_pluvial: 1 }, ansicht: 'landkreis' },
          info: 'Das Zehntel der Bezugsmenge mit den höchsten Werten des Starkregen-Verschneidungsindex.' },
      ] },
      { name: 'Flusshochwasser', farbe: (F.farben || {})['5'] || rolle('fluvial'), stufen: [
        { id: 'fl_tiefe', text: 'aktiv im HQextrem', n: z.fl_tiefe, karte: { preset: 'fluvial_b', ansicht: 'landkreis' }, minus: [[z.aktiv - z.fl_tiefe, 'nicht in der Tiefenfläche']],
          info: `Aktive Kanten in den Tiefenpolygonen von Hase und Hunte. Weitere ${zahl(z.fl_pruef)} Kanten des Netzes liegen nur in Flächen ohne Tiefenangabe und bleiben Prüffälle.` },
        { id: 'fl_m', text: 'ohne Querungspunkte', n: z.fl_m, karte: { preset: 'fluvial_c', ansicht: 'landkreis' }, minus: [[z.fl_quer, 'Querungspunkte']],
          info: 'Die Bezugsmenge des brückenfreien fluvialen Index. Querungspunkte stehen außerhalb, was eine Lücke des Index ist und keine Entwarnung.' },
        { id: 'fl_hoch', text: 'oberstes Dezil', n: z.fl_hoch, karte: { variable: 'vi_pct_fluvial', menge: { hoch_fluvial_bf: 1 }, ansicht: 'landkreis' },
          info: 'Die Spitzengruppe des fluvialen Index, fast ausschließlich im Hasetal bei Alfhausen.' },
      ] },
      { name: 'Hitze', farbe: rolle('heat'), stufen: [
        { id: 'ht_m', text: 'mit Komposittemperatur', n: z.ht_m, karte: { preset: 'heat_index', ansicht: 'landkreis' }, minus: [[z.aktiv - z.ht_m, 'ohne Temperaturwert']],
          info: 'Bei der Hitze ist jede Kante exponiert. Die Bezugsmenge ist das aktive Netz, soweit eine Kante einen Temperaturwert trägt.' },
        { id: 'ht_hoch', text: 'oberstes Dezil', n: z.ht_hoch, karte: { variable: 'vi_pct_heat', menge: { hoch_heat: 1 }, ansicht: 'landkreis' },
          info: 'Das Zehntel mit den höchsten Werten des thermischen Verschneidungsindex.' },
        { id: 'ht_kern', text: 'Robustheitskern', n: z.ht_kern, karte: { variable: 'vi_pct_heat', menge: { robust_n: 4 }, ansicht: 'landkreis' },
          info: 'Die Kanten, die in allen vier geprüften Bewertungsvarianten unter den Top 25 bleiben.' },
      ] },
    ];
    const unten = [
      { id: 'pr_eins', text: 'in mindestens einer Gefahr im obersten Dezil', n: z.pr_eins, farbe: (F.farben || {})['3'] || grau, karte: { preset: 'belastungsprofil', ansicht: 'landkreis' },
        info: 'Das Belastungsprofil prüft je Gefahr einzeln die Zugehörigkeit zum obersten Dezil. Es bildet kein Produkt der Indizes.' },
      { id: 'pr_mehr', text: 'mehrfach belastet', n: z.pr_mehr, farbe: F.hervorhebung || '#d95f02', karte: { preset: 'belastungsprofil', klassen: ['2', '3'], ansicht: 'landkreis' },
        info: 'Kanten, die bei zwei oder drei Gefahren zugleich im obersten Dezil liegen, die meisten davon bei Starkregen und Hitze.' },
      { id: 'pr_drei', text: 'dreifach belastet', n: z.pr_drei, farbe: F.gesperrt || '#d7191c', karte: { preset: 'belastungsprofil', klassen: ['3'], kante: 'max:mhn_bf' },
        info: 'Ein Abschnitt der Bramscher Straße, der B 68, in Alfhausen. Der Rundgang zum B-68-Korridor zeigt seinen Rechenweg.' },
    ];

    const zeilen = new Map();
    function zeile(st, farbe) {
      const balken = U.el('span', { class: 'tr-balken', style: { width: breite(st.n) + '%', background: farbe || st.farbe } });
      const b = U.el('button', { type: 'button', class: 'tr-stufe', title: 'Diese Kanten in der Karte zeigen', onclick: () => waehlen(st) },
        U.el('span', { class: 'tr-text' }, st.text),
        U.el('span', { class: 'tr-spur' }, balken),
        U.el('strong', { class: 'tr-n' }, zahl(st.n)));
      const box = U.el('div', { class: 'tr-zeile' }, b);
      for (const [n, t] of st.minus || []) if (n > 0) box.appendChild(U.el('div', { class: 'tr-minus' }, `− ${zahl(n)} ${t}`));
      zeilen.set(st.id, b);
      return box;
    }
    const pfeil = () => U.el('div', { class: 'tr-pfeil', 'aria-hidden': 'true' }, '↓');

    const buehne = U.el('div', { class: 'tr' });
    for (const [i, st] of oben.entries()) { if (i) buehne.appendChild(pfeil()); buehne.appendChild(zeile(st)); }
    buehne.appendChild(pfeil());
    const raster = U.el('div', { class: 'tr-spalten' });
    for (const sp of spalten) {
      const col = U.el('div', { class: 'tr-spalte', style: { borderTopColor: sp.farbe } }, U.el('div', { class: 'tr-kopf' }, sp.name));
      sp.stufen.forEach((st, i) => { if (i) col.appendChild(pfeil()); col.appendChild(zeile(st, sp.farbe)); });
      raster.appendChild(col);
    }
    buehne.appendChild(raster);
    buehne.appendChild(pfeil());
    unten.forEach((st, i) => { if (i) buehne.appendChild(pfeil()); buehne.appendChild(zeile(st)); });
    R.buehne.appendChild(buehne);
    R.buehne.appendChild(U.el('p', { class: 'klein tr-fuss' }, 'Balkenbreite logarithmisch. Alle Zahlen sind aus den Kartendaten gezählt.'));

    R.leiste.appendChild(U.el('span', { class: 'klein' }, `Von ${zahl(z.alle)} Kanten zum Belastungsprofil`));
    R.zweite.remove();

    function waehlen(st) {
      S.gewaehlt = st.id;
      for (const [id, b] of zeilen) b.classList.toggle('aktiv', id === st.id);
      info(st);
      X.karte(ctx, st.karte, true);
    }
    function info(st) {
      R.info.innerHTML = '';
      if (!st) {
        R.info.appendChild(U.el('p', {}, 'Jede Stufe filtert die Kanten weiter. Daneben steht, wie viele Kanten auf dieser Stufe herausfallen und warum. Ein Klick auf eine Stufe zeigt genau diese Kanten in der Karte.'));
        return;
      }
      R.info.appendChild(U.el('p', {}, U.el('strong', {}, `${zahl(st.n)} Kanten ${st.text}. `), st.info));
    }
    info(null);
  }
})();
