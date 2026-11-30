/* Schaubild "rundgang": kleine Diagramme in den Ergebnisrundgaengen.
   achsen        Straßenzuege im obersten Dezil der Verbindungsbedeutung, live aus den Kartendaten
   versiegelung  Median der Versiegelung und der Komposittemperatur im Robustheitskern, im aktiven Netz und
                 an der fluvialen Spitze, live aus den Kartendaten
   gewaesser     Hase und Hunte nach Gefaehrdungsstufe aus schaubilder/rundgang.json, Summen gegen die Karte geprueft
   Ein Klick auf einen Balken stellt die passende Kartenansicht ein. */
(() => {
  const X = WK.sbx, U = WK.util;
  const B = 640;

  WK.schaubild.typ('rundgang', (spec, ctx) => {
    const R = X.rahmen('rundgang');
    X.laden('rundgang', R, d => X.mitDaten(R, () => aufbauen(R, spec || {}, ctx, d)));
    return R.wrap;
  });

  // helle Flaeche: Zahl darauf dunkel statt weiss (relative Leuchtdichte nach WCAG)
  const hell = hex => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); if (!m) return false;
    const [r, g, b] = [0, 2, 4].map(i => { const c = parseInt(m[1].slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4;
  };
  const median = a => { const b = a.filter(v => typeof v === 'number' && !Number.isNaN(v)).sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : null; };

  function aufbauen(R, spec, ctx, d) {
    const modus = ['achsen', 'versiegelung', 'gewaesser'].includes(spec.modus) ? spec.modus : 'achsen';
    R.zweite.remove();
    if (modus === 'achsen') achsen(R, ctx, d.achsen || {});
    else if (modus === 'versiegelung') versiegelung(R, ctx);
    else gewaesser(R, ctx, d.gewaesser || {});
  }

  // Straßenzuege im obersten Dezil der Verbindungsbedeutung
  function achsen(R, ctx, cfg) {
    R.leiste.remove();
    const F = X.farben(), hf = F.hervorhebung || '#d95f02';
    const aktiv = WK.daten.features.filter(f => f.properties.importance_s > 0);
    const rang = X.perzentilRaenge(aktiv.map(f => f.properties.importance_s));
    const zuege = new Map();
    aktiv.forEach((f, i) => {
      const ref = f.properties.ref; if (!ref) return;
      const z = zuege.get(ref) || { ref, dezil: 0, aktiv: 0, max: null };
      z.aktiv++;
      if (rang[i] >= 0.9) z.dezil++;
      if (!z.max || f.properties.importance_s > z.max.properties.importance_s) z.max = f;
      zuege.set(ref, z);
    });
    const dezilGesamt = rang.filter(r => r >= 0.9).length;
    const liste = [...zuege.values()].filter(z => z.dezil > 0).sort((a, b) => b.dezil - a.dezil || a.ref.localeCompare(b.ref)).slice(0, cfg.anzahl || 10);
    const hervor = new Set(cfg.hervorheben || []);
    const L = 66, Rr = 46, O = 12, Z = 25, H = O + liste.length * Z + 26, max = liste[0] ? liste[0].dezil : 1;
    const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg rg-svg', role: 'img', 'aria-label': 'Straßenzüge im obersten Dezil der Verbindungsbedeutung' });
    R.buehne.appendChild(svg);
    const breite = n => (B - L - Rr) * n / max;
    let gewaehlt = null;
    const zeilen = liste.map((z, i) => {
      const y = O + i * Z, g = X.s('g', { class: 'rg-balken', tabindex: 0, role: 'button', 'aria-label': `${z.ref}: ${z.dezil} Kanten` });
      g.appendChild(X.s('rect', { x: 0, y, width: B, height: Z, fill: 'transparent' }));
      g.appendChild(X.s('text', { x: L - 8, y: y + 17, 'text-anchor': 'end', class: 'rg-name' }, z.ref));
      g.appendChild(X.s('rect', { x: L, y: y + 4, width: breite(z.dezil), height: Z - 8, rx: 3, fill: hervor.has(z.ref) ? hf : 'var(--fg2)', 'fill-opacity': hervor.has(z.ref) ? 0.85 : 0.4, class: 'rg-flaeche' }));
      g.appendChild(X.s('text', { x: L + breite(z.dezil) + 6, y: y + 17, class: 'rg-zahl' }, X.zahl(z.dezil, 0)));
      g.addEventListener('click', () => waehlen(z, g));
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); waehlen(z, g); } });
      svg.appendChild(g);
      return g;
    });
    svg.appendChild(X.s('text', { x: L, y: H - 6, class: 'sbx-achse' }, 'Kanten im obersten Dezil der Verbindungsbedeutung →'));
    function waehlen(z, g) {
      gewaehlt = z;
      zeilen.forEach(e => e.classList.toggle('rg-aktiv', e === g));
      X.karte(ctx, { preset: 'importance_quintil', menge: { ref: z.ref }, kante: z.max.id }, true);
      info();
    }
    function info() {
      R.info.innerHTML = '';
      if (gewaehlt) {
        const z = gewaehlt;
        R.info.appendChild(U.el('p', {}, U.el('strong', {}, `${z.ref}: `), `${X.zahl(z.dezil, 0)} von ${X.zahl(z.aktiv, 0)} aktiven Kanten liegen im obersten Dezil. Den höchsten Wert trägt ${X.kanteName(z.max.id)} mit einer Verbindungsbedeutung von ${X.zahl(z.max.properties.importance_s, 2)}.`));
        R.info.appendChild(U.el('p', { class: 'klein' }, 'Die Karte zeigt den ganzen Straßenzug, gefärbt nach Quintilen der Verbindungsbedeutung, und wählt seine Kante mit dem höchsten Wert.'));
        return;
      }
      const hervorListe = liste.filter(z => hervor.has(z.ref));
      R.info.appendChild(U.el('p', {}, `Im obersten Dezil der Verbindungsbedeutung liegen ${X.zahl(dezilGesamt, 0)} Kanten. Farbig sind die ${hervorListe.length === 8 ? 'acht' : X.zahl(hervorListe.length, 0)} tragenden Achsen aus dem Text. Ein Klick auf einen Balken zeigt den Straßenzug in der Karte.`));
      const kleinsteHervor = Math.min(...hervorListe.map(z => z.dezil));
      const gleichauf = liste.filter(z => !hervor.has(z.ref) && z.dezil >= kleinsteHervor);
      if (gleichauf.length) R.info.appendChild(U.el('p', {}, `Gleichauf mit ${hervorListe.filter(z => z.dezil === kleinsteHervor).map(z => z.ref).join(' und ')} liegt ${gleichauf.map(z => z.ref).join(' und ')} mit ${X.zahl(kleinsteHervor, 0)} Kanten.`));
      if (cfg.quelle) R.info.appendChild(U.el('p', { class: 'klein' }, cfg.quelle));
    }
    info();
  }

  // Versiegelung und Komposittemperatur in drei Gruppen
  function versiegelung(R, ctx) {
    R.leiste.remove();
    const F = X.farben(), rot = (F.farben || {})['1'] || '#fb464c', tuerkis = (F.farben || {})['5'] || '#53dfdd';
    const P = WK.daten.features;
    const fluvial = P.filter(f => f.properties.vi_pct_fluvial > 0).sort((a, b) => b.properties.vi_pct_fluvial - a.properties.vi_pct_fluvial).slice(0, 7);
    const gruppen = [
      { id: 'kern', name: 'Robustheitskern', kanten: P.filter(f => f.properties.robust_n === 4), farbe: rot, karte: { variable: 'imd_mean', menge: { robust_n: 4 }, ebenen: ['hqextrem'], ansicht: 'landkreis' } },
      { id: 'aktiv', name: 'aktives Netz', kanten: P.filter(f => f.properties.importance_s > 0), farbe: 'var(--fg2)', karte: { variable: 'imd_mean', ansicht: 'landkreis' } },
      { id: 'flu', name: 'fluviale Spitze', kanten: fluvial, farbe: tuerkis, karte: { preset: 'fluvial_c', top: 7, ebenen: ['hqextrem'], ansicht: 'landkreis' } },
    ];
    for (const g of gruppen) {
      g.imd = median(g.kanten.map(f => f.properties.imd_mean));
      g.lst = median(g.kanten.map(f => f.properties.lst_p90_mean));
      g.hq = g.kanten.filter(f => f.properties.h_klasse_fl).length;
    }
    const basis = gruppen[1];
    const H = 210, L = 132, mitteX = 372, rechtsX = 392, Bv = mitteX - L - 30, Bt = B - rechtsX - 24;
    const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg rg-svg', role: 'img', 'aria-label': 'Versiegelung und Komposittemperatur im Vergleich' });
    R.buehne.appendChild(svg);
    svg.appendChild(X.s('text', { x: L, y: 18, class: 'rg-titel' }, 'Versiegelung im 50-m-Puffer, Median'));
    svg.appendChild(X.s('text', { x: rechtsX, y: 18, class: 'rg-titel' }, 'Komposittemperatur, Median'));
    // Temperaturskala: ganze Grad um die Werte
    const tmin = Math.floor(Math.min(...gruppen.map(g => g.lst)) - 1), tmax = Math.ceil(Math.max(...gruppen.map(g => g.lst)) + 1);
    const tx = t => rechtsX + (t - tmin) / (tmax - tmin) * Bt;
    const Y0 = 34, Z = 46;
    for (let t = tmin; t <= tmax; t++) {
      svg.appendChild(X.s('line', { x1: tx(t), x2: tx(t), y1: Y0, y2: Y0 + 3 * Z, class: 'sbx-linie', 'stroke-width': 0.5, opacity: 0.5 }));
      svg.appendChild(X.s('text', { x: tx(t), y: Y0 + 3 * Z + 14, 'text-anchor': 'middle', class: 'sbx-achse' }, `${t}`));
    }
    svg.appendChild(X.s('text', { x: rechtsX + Bt, y: Y0 + 3 * Z + 30, 'text-anchor': 'end', class: 'sbx-achse' }, '°C'));
    svg.appendChild(X.s('line', { x1: tx(basis.lst), x2: tx(basis.lst), y1: Y0 - 4, y2: Y0 + 3 * Z, stroke: 'var(--fg2)', 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }));
    for (let p = 0; p <= 100; p += 25) svg.appendChild(X.s('text', { x: L + Bv * p / 100, y: Y0 + 3 * Z + 14, 'text-anchor': 'middle', class: 'sbx-achse' }, `${p} %`));
    let gewaehlt = null;
    const zeilen = gruppen.map((g, i) => {
      const y = Y0 + i * Z, el = X.s('g', { class: 'rg-balken', tabindex: 0, role: 'button', 'aria-label': g.name });
      el.appendChild(X.s('rect', { x: 0, y, width: B, height: Z - 6, fill: 'transparent' }));
      el.appendChild(X.s('text', { x: L - 10, y: y + 17, 'text-anchor': 'end', class: 'rg-name' }, g.name));
      el.appendChild(X.s('text', { x: L - 10, y: y + 34, 'text-anchor': 'end', class: 'sbx-achse' }, `${X.zahl(g.kanten.length, 0)} Kanten`));
      el.appendChild(X.s('rect', { x: L, y: y + 8, width: Bv * g.imd / 100, height: 22, rx: 3, fill: g.farbe, 'fill-opacity': g.id === 'aktiv' ? 0.45 : 0.85, class: 'rg-flaeche' }));
      el.appendChild(X.s('text', { x: L + Bv * g.imd / 100 + 6, y: y + 24, class: 'rg-zahl' }, `${X.zahl(g.imd, 1)} %`));
      el.appendChild(X.s('circle', { cx: tx(g.lst), cy: y + 19, r: 8, fill: g.farbe, 'fill-opacity': g.id === 'aktiv' ? 0.6 : 1, stroke: 'var(--bg)', 'stroke-width': 2, class: 'rg-flaeche' }));
      const diff = g.lst - basis.lst;
      el.appendChild(X.s('text', { x: tx(g.lst) + (diff < 0 ? -13 : 13), y: y + 23, 'text-anchor': diff < 0 ? 'end' : 'start', class: 'rg-zahl' }, g.id === 'aktiv' ? `${X.zahl(g.lst, 1)} °C` : `${diff > 0 ? '+' : '−'}${X.zahl(Math.abs(diff), 1)} K`));
      el.addEventListener('click', () => waehlen(g, el));
      el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); waehlen(g, el); } });
      svg.appendChild(el);
      return el;
    });
    function waehlen(g, el) {
      gewaehlt = g;
      zeilen.forEach(e => e.classList.toggle('rg-aktiv', e === el));
      X.karte(ctx, g.karte, true);
      info();
    }
    function info() {
      R.info.innerHTML = '';
      const g = gewaehlt, d = g ? g.lst - basis.lst : 0;
      const kelvin = v => `${X.zahl(Math.abs(v), 1)} Kelvin ${v < 0 ? 'kühler' : 'wärmer'}`;
      if (!g) R.info.appendChild(U.el('p', {}, 'Der thermische Robustheitskern liegt in stark versiegeltem Umfeld, die Spitze des fluvialen Index in kaum versiegeltem. Die gestrichelte Linie markiert den Median aller aktiven Kanten. Ein Klick auf eine Gruppe zeigt sie in der Karte.'));
      else if (g.id === 'kern') R.info.appendChild(U.el('p', {}, U.el('strong', {}, 'Robustheitskern: '), `${X.zahl(g.kanten.length, 0)} Kanten, im Median zu ${X.zahl(g.imd, 0)} Prozent versiegelt und ${kelvin(d)} als der Median aller aktiven Kanten. ${g.hq ? X.zahl(g.hq, 0) + ' davon liegen' : 'Keine liegt'} in der HQextrem-Fläche.`));
      else if (g.id === 'aktiv') R.info.appendChild(U.el('p', {}, U.el('strong', {}, 'Aktives Netz: '), `${X.zahl(g.kanten.length, 0)} Kanten mit einer Verbindungsbedeutung über null, im Median zu ${X.zahl(g.imd, 0)} Prozent versiegelt bei ${X.zahl(g.lst, 1)} °C.`));
      else R.info.appendChild(U.el('p', {}, U.el('strong', {}, 'Fluviale Spitze: '), `die sieben Kanten mit dem höchsten fluvialen Index, im Median nur zu ${X.zahl(g.imd, 1)} Prozent versiegelt und ${kelvin(d)} als der Median aller aktiven Kanten.`));
      R.info.appendChild(U.el('p', { class: 'klein' }, 'Mediane aus den Kartendaten. Die Trennung betrifft nur die Spitzengruppen. Die fluvial betroffenen Kanten insgesamt sind im Mittel weder kühler noch stärker beschattet als Kanten derselben Straßenklasse außerhalb der Überflutungsfläche.'));
    }
    info();
  }

  // Hase und Hunte nach Gefaehrdungsstufe
  function gewaesser(R, ctx, cfg) {
    const stufen = cfg.stufen || ['H2', 'H3', 'H4', 'H5', 'H6'], reihen = cfg.reihen || [];
    const farben = WK.stil.kategorieFarben('h_klasse_fl', stufen);
    const S = { anteil: false, stufe: null };
    const um = X.gruppe([['absolut', 'Kanten', 'Anzahl der Kanten je Stufe'], ['anteil', 'Anteile', 'Anteil der Stufen je Gewässer']], id => { S.anteil = id === 'anteil'; zeichnen(); });
    um.setzen('absolut');
    R.leiste.appendChild(um.el);
    // Pruefung: Summen je Stufe gegen die Kartendaten
    const karte = {};
    for (const f of WK.daten.features) { const k = f.properties.h_klasse_fl; if (k) karte[k] = (karte[k] || 0) + 1; }
    const abweichung = stufen.filter((st, i) => reihen.reduce((s, r) => s + (r.werte[i] || 0), 0) !== (karte[st] || 0));
    const L = 70, Rr = 66, H = 150, BB = B - L - Rr;
    const svg = X.s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'sb-svg sbx-svg rg-svg', role: 'img', 'aria-label': 'Kanten an Hase und Hunte nach Gefährdungsstufe' });
    R.buehne.appendChild(svg);
    const g = X.s('g'); svg.appendChild(g);
    const segmente = [];
    function zeichnen() {
      g.innerHTML = ''; segmente.length = 0;
      const max = Math.max(...reihen.map(r => r.werte.reduce((a, b) => a + b, 0)));
      reihen.forEach((r, j) => {
        const y = 14 + j * 46, summe = r.werte.reduce((a, b) => a + b, 0), massstab = S.anteil ? BB / summe : BB / max;
        g.appendChild(X.s('text', { x: L - 10, y: y + 20, 'text-anchor': 'end', class: 'rg-name' }, r.name));
        let x = L;
        stufen.forEach((st, i) => {
          const n = r.werte[i] || 0; if (!n) return;
          const w = n * massstab;
          const seg = X.s('g', { class: 'rg-balken', tabindex: 0, role: 'button', 'aria-label': `${r.name} ${st}: ${n} Kanten` });
          seg.appendChild(X.s('rect', { x, y, width: w, height: 30, fill: farben[st] || 'var(--fg2)', stroke: 'var(--bg)', 'stroke-width': 1, class: 'rg-flaeche' + (S.stufe === st ? ' rg-gewaehlt' : '') }));
          if (w > 34) seg.appendChild(X.s('text', { x: x + w / 2, y: y + 20, 'text-anchor': 'middle', class: 'rg-segment' + (hell(farben[st]) ? ' rg-segment-dunkel' : '') }, S.anteil ? `${X.zahl(n / summe * 100, 0)} %` : X.zahl(n, 0)));
          seg.addEventListener('click', () => waehlen(st));
          seg.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); waehlen(st); } });
          g.appendChild(seg); segmente.push(seg);
          x += w;
        });
        g.appendChild(X.s('text', { x: x + 6, y: y + 20, class: 'rg-zahl' }, X.zahl(summe, 0)));
      });
      // Legende der Stufen
      let lx = L;
      stufen.forEach(st => {
        g.appendChild(X.s('rect', { x: lx, y: H - 26, width: 14, height: 14, fill: farben[st] || 'var(--fg2)' }));
        g.appendChild(X.s('text', { x: lx + 19, y: H - 14, class: 'sbx-achse' }, st));
        lx += 58;
      });
      info();
    }
    function waehlen(st) {
      S.stufe = st;
      X.karte(ctx, { variable: 'h_klasse_fl', klassen: [st], ebenen: ['hqextrem'], ansicht: 'landkreis' }, true);
      zeichnen();
    }
    function info() {
      R.info.innerHTML = '';
      if (S.stufe) {
        const i = stufen.indexOf(S.stufe), teile = reihen.map(r => `${r.name} ${X.zahl(r.werte[i] || 0, 0)}`);
        R.info.appendChild(U.el('p', {}, U.el('strong', {}, `${S.stufe}: `), `${teile.join(', ')} Kanten. Die Karte zeigt alle Kanten dieser Stufe.`));
      } else {
        R.info.appendChild(U.el('p', {}, 'Die Hase trägt den weit überwiegenden Teil der Betroffenheit. Die Hunte hat ihren Schwerpunkt in den Stufen H2 bis H4, die Hase stellt fast alle Kanten der Stufe H5 und alle der Stufe H6. Ein Klick auf eine Stufe zeigt sie in der Karte.'));
      }
      const q = reihen.filter(r => r.querungspunkte).map(r => `${X.zahl(r.querungspunkte, 0)} an der ${r.name}`);
      R.info.appendChild(U.el('p', { class: 'klein' }, `Einschließlich der Querungspunkte, ${q.join(' und ')}. ${cfg.quelle || ''} ${abweichung.length ? 'Achtung: Die Summen weichen bei ' + abweichung.join(', ') + ' von den Kartendaten ab.' : 'Die Summen je Stufe stimmen mit den Kartendaten überein.'}`));
    }
    zeichnen();
  }
})();
