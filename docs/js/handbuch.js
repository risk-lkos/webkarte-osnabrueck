/* Handbuch: Kapitel mit Folien in der rechten Haelfte, wahlweise als Bild-in-Bild oder in einem eigenen Fenster.
   Inhalte kommen aus data/handbuch/inhalt.json (gebaut aus dem Vault-Ordner Webkarte_Handbuch), Belege aus
   literatur.json, Begriffe aus glossar.json. Jede Folie kann eine Kartenansicht tragen, die die Karte einstellt,
   solange "Karte folgt" an ist. "Karte zuruecksetzen" stellt den Zustand von vor dem ersten Eingriff wieder her. */
WK.handbuch = (() => {
  const U = WK.util;
  const PFAD = './data/handbuch/';
  const MAX_REITER = 6;
  const S = {
    daten: null, literatur: null, laden: null, fehler: null,
    root: null, reiterLeiste: null, buehne: null, treffer: null, pop: null, sucheInp: null, leiste: null,
    folgtCb: null, standEl: null, kaertchen: null, bildBox: null,
    offen: false, extern: false, win: null, merkKlassen: null,
    reiter: ['start'], aktiv: 'start', folie: {},
    vorher: null, angewendet: null, hbEbenen: new Set(), hbKante: null, hbMenge: false, hbKlassen: false, setztKarte: false,
    karteFolgt: true, index: null, popAnker: null, popTimer: null,
  };
  const reduziert = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const mobil = () => window.innerWidth <= 900;
  const doc = () => (S.root ? S.root.ownerDocument : document);
  const fenster = () => doc().defaultView || window;
  const app = () => document.getElementById('app');

  // ---------------------------------------------------------------------------------- Daten
  function laden() {
    if (S.laden) return S.laden;
    S.laden = Promise.all([WK.daten.ladeJson(PFAD + 'inhalt.json', true), WK.daten.ladeJson(PFAD + 'literatur.json', true).catch(() => ({ eintraege: {} }))])
      .then(([inhalt, lit]) => { S.daten = inhalt; S.literatur = (lit && lit.eintraege) || {}; S.index = null; return inhalt; })
      .catch(e => { S.fehler = e; S.laden = null; throw e; });
    return S.laden;
  }
  function vorladen() { if (!S.daten && !S.laden) laden().catch(e => console.warn('Handbuch', e)); }
  const kapitel = id => (S.daten ? S.daten.kapitel.find(k => k.id === id) : null);

  // ---------------------------------------------------------------------------------- Aufbau
  function init() {
    const btn = (cls, titel, text, fn) => U.el('button', { class: cls, type: 'button', title: titel, 'aria-label': titel, onclick: fn }, text);
    S.sucheInp = U.el('input', { type: 'search', placeholder: 'Begriffe und Sätze suchen …', 'aria-label': 'Im Handbuch suchen', autocomplete: 'off', spellcheck: 'false' });
    S.reiterLeiste = U.el('div', { class: 'hb-reiter', role: 'tablist', 'aria-label': 'Kapitel' });
    S.treffer = U.el('div', { class: 'hb-treffer', hidden: true, role: 'listbox' });
    S.buehne = U.el('div', { class: 'hb-buehne' });
    S.folgtCb = U.el('input', { type: 'checkbox', checked: true });
    S.standEl = U.el('span', { class: 'klein hb-stand' });
    S.leiste = U.el('div', { class: 'hb-leiste' },
      U.el('label', { class: 'hb-folgt', title: 'Beim Blättern stellt jede Folie ihre Kartenansicht ein' }, S.folgtCb, ' Karte folgt'),
      btn('hb-karte-jetzt', 'Kartenansicht dieser Folie einstellen', 'Karte zu dieser Folie', () => { const f = aktuelleFolie(); if (f) karteAnwenden(karteSpec(f.k, f.f), true); }),
      btn('hb-karte-zurueck', 'Zustand der Karte von vor dem Öffnen des Handbuchs wiederherstellen', 'Karte zurücksetzen', () => karteZuruecksetzen()),
      S.standEl);
    S.pop = U.el('div', { class: 'hb-pop', hidden: true, role: 'dialog' });
    S.bildBox = U.el('div', { class: 'hb-bildbox', hidden: true, onclick: () => { S.bildBox.hidden = true; } });
    const werkzeuge = U.el('div', { class: 'hb-werkzeuge' },
      U.el('div', { class: 'hb-suche' }, S.sucheInp),
      btn('hb-klein', 'Handbuch verkleinern oder vergrößern', '▾', () => S.root.classList.toggle('hb-minimiert')),
      btn('hb-bib', 'Als Bild-in-Bild-Fenster rauslösen (bleibt im Vordergrund)', '⧉', () => rausloesen('pip')),
      btn('hb-fenster', 'In eigenem Fenster öffnen', '↗', () => rausloesen('fenster')),
      btn('hb-andocken', 'Wieder an die Karte andocken', '⇲', () => zurueckdocken(false, true)),
      btn('hb-zu', 'Handbuch schließen (Taste A)', '✕', () => schliessen()));
    const griff = U.el('div', { class: 'hb-griff', title: 'Breite ziehen', 'aria-hidden': 'true' });
    S.root = U.el('aside', { id: 'handbuch', class: 'handbuch', hidden: true, 'aria-label': 'Handbuch' },
      griff, U.el('div', { class: 'hb-kopf' }, S.reiterLeiste, werkzeuge), S.treffer, S.buehne, S.leiste, S.pop, S.bildBox);
    app().appendChild(S.root);
    S.karteFolgt = U.ls('wk.handbuch.folgt') !== false;
    S.folgtCb.checked = S.karteFolgt;
    S.folgtCb.addEventListener('change', () => { S.karteFolgt = S.folgtCb.checked; U.ls('wk.handbuch.folgt', S.karteFolgt); if (S.karteFolgt) { const f = aktuelleFolie(); if (f) karteAnwenden(karteSpec(f.k, f.f)); } });
    const breite = U.ls('wk.handbuch.breite'); if (typeof breite === 'number') app().style.setProperty('--hb-breite', breite + 'px');
    griffBinden(griff);
    sucheBinden();
    S.buehne.addEventListener('click', klickInText);
    S.buehne.addEventListener('mouseover', e => { const c = e.target.closest && e.target.closest('.citation'); if (c && S.buehne.contains(c)) belegZeigen(c); });
    S.buehne.addEventListener('mouseout', e => { const c = e.target.closest && e.target.closest('.citation'); if (c) popSpaeterZu(); });
    document.addEventListener('keydown', taste, true);
    WK.bus.on('auswahl', id => kaertchen(id));
    WK.bus.on('variable', () => {
      if (S.kaertchen && WK.karte.auswahl !== null) kaertchen(WK.karte.auswahl);
      // eine von Hand gewaehlte Karte behaelt keine Kantenmenge des Handbuchs
      if (!S.setztKarte && S.hbMenge) mengeAus();
      if (!S.setztKarte) S.hbKlassen = false;
    });
  }

  // Breite der angedockten Ansicht mit der Maus ziehen
  function griffBinden(griff) {
    let start = null;
    griff.addEventListener('pointerdown', e => {
      if (S.extern || mobil()) return;
      start = { x: e.clientX, w: S.root.getBoundingClientRect().width }; griff.setPointerCapture(e.pointerId); e.preventDefault();
    });
    const resize = U.debounce(() => WK.karte.map && WK.karte.map.resize(), 60);
    griff.addEventListener('pointermove', e => {
      if (!start) return;
      if (Math.abs(start.x - e.clientX) > 3) start.bewegt = true;
      if (!start.bewegt) return;
      const w = Math.round(Math.max(360, Math.min(window.innerWidth - 380, start.w + (start.x - e.clientX))));
      app().style.setProperty('--hb-breite', w + 'px'); resize();
    });
    griff.addEventListener('pointerup', () => { if (!start) return; const bewegt = start.bewegt; start = null; if (bewegt) { U.ls('wk.handbuch.breite', Math.round(S.root.getBoundingClientRect().width)); WK.karte.map && WK.karte.map.resize(); } });
  }

  // ---------------------------------------------------------------------------------- Oeffnen und Schliessen
  // opts: { kapitel, folie (Index oder id), glossar (Begriffsschluessel), treffer (Suchtreffer) }
  async function oeffnen(opts) {
    opts = opts || {};
    if (WK.tour && WK.tour.aktiv) WK.tour.beenden();
    if (WK.glossar) WK.glossar.schliessen();
    if (WK.tipps) WK.tipps.schliessen();
    if (WK.ui && WK.ui.dialogSchliessen) WK.ui.dialogSchliessen();
    if (WK.rangliste && WK.rangliste.offen) WK.rangliste.schliessen();
    const warOffen = S.offen;
    if (S.extern) { S.offen = true; try { S.win.focus(); } catch (e) { /* leer */ } }
    else andocken(warOffen);
    if (!S.daten) {
      S.buehne.innerHTML = '';
      S.buehne.appendChild(U.el('p', { class: 'hinweis hb-laden' }, 'Lade das Handbuch …'));
      try { await laden(); }
      catch (e) {
        S.buehne.innerHTML = '';
        S.buehne.appendChild(U.el('p', { class: 'hinweis hb-laden' }, 'Das Handbuch konnte nicht geladen werden: ' + (e && e.message ? e.message : e) + ' ',
          U.el('button', { type: 'button', onclick: () => { S.offen = false; oeffnen(opts); } }, 'Erneut versuchen')));
        return;
      }
    }
    S.standEl.textContent = S.daten.stand ? `Stand ${S.daten.stand}` : '';
    if (opts.glossar) { zeigeKapitel('glossar', 0, { begriff: opts.glossar, bild: opts.bild }); }
    else if (opts.treffer) { springen(opts.treffer); }
    else if (opts.kapitel && kapitel(opts.kapitel)) zeigeKapitel(opts.kapitel, opts.folie || 0, { schritt: opts.schritt });
    else if (opts.start || !S.gezeigt) zeigeStart();
    else neuZeichnen();                                   // wieder geoeffnet: an derselben Stelle, Karte bleibt wie sie ist
    S.gezeigt = true;
    WK.bus.emit('handbuch', { offen: true });
  }
  // "alles andere einklappen": Menue, Rangliste und Kantendetails weichen, die Karte bekommt die linke Haelfte
  function andocken(warOffen) {
    if (!warOffen) S.merkKlassen = { panelOffen: app().classList.contains('panel-offen') };
    S.offen = true;
    S.root.hidden = false;
    app().classList.add('handbuch-offen'); app().classList.remove('seite-offen', 'panel-offen');
    document.getElementById('btn-tour').classList.add('aktiv');
    setTimeout(() => WK.karte.map && WK.karte.map.resize(), 60);
    if (WK.karte.auswahl !== null && WK.karte.auswahl !== undefined) kaertchen(WK.karte.auswahl);
  }
  function schliessen() {
    if (!S.offen) return;
    S.offen = false;
    popZu(); S.treffer.hidden = true;
    kaertchenWeg();
    if (S.extern) zurueckdocken(false, false);
    S.root.hidden = true;
    app().classList.remove('handbuch-offen');
    if (S.merkKlassen && mobil()) { if (S.merkKlassen.panelOffen) app().classList.add('panel-offen'); }
    document.getElementById('btn-tour').classList.remove('aktiv');
    setTimeout(() => WK.karte.map && WK.karte.map.resize(), 60);
    WK.bus.emit('handbuch', { offen: false });
  }
  function umschalten() { if (S.offen) schliessen(); else oeffnen(); }
  function autostart() {
    if (U.ls('wk.handbuch.gesehen')) return;
    U.ls('wk.handbuch.gesehen', 1);
    setTimeout(() => { if (!S.offen && !(WK.tour && WK.tour.aktiv)) oeffnen(); }, 600);
  }

  // ---------------------------------------------------------------------------------- Reiter
  function reiterZeichnen() {
    const L = S.reiterLeiste; L.innerHTML = '';
    for (const id of S.reiter) {
      const k = id === 'start' ? null : kapitel(id);
      const t = U.el('button', { class: 'hb-tab' + (id === 'start' ? ' hb-tab-start' : '') + (id === S.aktiv ? ' aktiv' : ''), role: 'tab', 'aria-selected': id === S.aktiv ? 'true' : 'false', type: 'button',
        title: k ? k.titel : 'Übersicht aller Kapitel', onclick: () => { if (id === 'start') zeigeStart(); else zeigeKapitel(id, S.folie[id] || 0); } },
        U.el('span', {}, k ? k.titel : 'Anleitung'));
      if (k) t.appendChild(U.el('span', { class: 'hb-tab-zu', title: 'Reiter schließen', onclick: ev => { ev.stopPropagation(); reiterZu(id); } }, '✕'));
      L.appendChild(t);
    }
    const a = L.querySelector('.aktiv'); if (a && a.scrollIntoView) { try { a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* leer */ } }
  }
  function reiterZu(id) {
    const i = S.reiter.indexOf(id); if (i < 0) return;
    S.reiter.splice(i, 1);
    if (S.aktiv === id) { const n = S.reiter[Math.max(0, i - 1)]; if (n === 'start') zeigeStart(); else zeigeKapitel(n, S.folie[n] || 0); }
    else reiterZeichnen();
  }
  function reiterDazu(id) {
    if (!S.reiter.includes(id)) {
      S.reiter.push(id);
      while (S.reiter.length > MAX_REITER + 1) { const alt = S.reiter.findIndex(r => r !== 'start' && r !== id); if (alt < 0) break; S.reiter.splice(alt, 1); }
    }
  }
  function neuZeichnen() { if (S.aktiv === 'start') zeigeStart(); else zeigeKapitel(S.aktiv, S.folie[S.aktiv] || 0, { ohneKarte: true }); }

  // ---------------------------------------------------------------------------------- Uebersicht
  function zeigeStart(opts) {
    opts = opts || {};
    const vonKapitel = S.aktiv !== 'start' ? S.aktiv : null;
    S.aktiv = 'start';
    reiterZeichnen();
    const box = U.el('div', { class: 'hb-start' });
    box.appendChild(U.el('h2', {}, 'Anleitung'));
    box.appendChild(U.el('p', { class: 'hb-einleitung' }, 'Das Handbuch erklärt die Karte, die Begriffe der Arbeit und die Verarbeitung der Daten. Jede Kachel öffnet ein Kapitel als eigenen Reiter. Zu vielen Folien gehört eine Kartenansicht, die die Karte links einstellt.'));
    for (const teil of S.daten.teile) {
      const kap = S.daten.kapitel.filter(k => k.teil === teil);
      if (!kap.length) continue;
      box.appendChild(U.el('h3', { class: 'hb-teil' }, teil));
      const raster = U.el('div', { class: 'hb-kacheln' });
      for (const k of kap) raster.appendChild(kachel(k));
      box.appendChild(raster);
    }
    buehneSetzen(box);
    if (!opts.ohneKarte && S.karteFolgt && S.offen) karteAnwenden(startKarte());
    if (vonKapitel && !reduziert()) {
      const ziel = box.querySelector(`.hb-kachel[data-kapitel="${vonKapitel}"]`);
      if (ziel) animieren(box, [{ opacity: 0.4, transform: 'scale(1.03)' }, { opacity: 1, transform: 'none' }], 220);
    }
    WK.bus.emit('handbuch', { offen: S.offen });
  }
  function startKarte() { const c = (WK.config.handbuch || {}).startKarte; return Object.assign({ leer: true, kontext: 'gesamt_dunkel', basemap: WK.config.karte.startBasemap, ansicht: 'landkreis' }, c || {}); }
  function kachel(k) {
    const liste = U.el('ol', { class: 'hb-folienliste', hidden: true },
      ...k.folien.map((f, i) => U.el('li', {}, U.el('button', { type: 'button', onclick: ev => { ev.stopPropagation(); zeigeKapitel(k.id, i, { von: ev.currentTarget.closest('.hb-kachel') }); } }, f.titel))));
    const anzahl = k.typ === 'glossar' ? 'Begriffe' : `${k.folien.length} Folie${k.folien.length === 1 ? '' : 'n'}`;
    const aus = U.el('button', { type: 'button', class: 'hb-ausklappen', 'aria-expanded': 'false', title: 'Folien dieses Kapitels zeigen',
      onclick: ev => { ev.stopPropagation(); const an = liste.hidden; liste.hidden = !an; ev.currentTarget.setAttribute('aria-expanded', an ? 'true' : 'false'); ev.currentTarget.firstChild.textContent = an ? '▾ ' : '▸ '; } }, '▸ ', anzahl);
    const el = U.el('div', { class: 'hb-kachel', 'data-kapitel': k.id, tabindex: '0', role: 'button', 'aria-label': `Kapitel ${k.titel} öffnen` },
      U.el('strong', {}, k.titel), U.el('p', {}, k.kurz || ''), U.el('div', { class: 'hb-kachel-fuss' }, aus), liste);
    el.addEventListener('click', () => zeigeKapitel(k.id, S.folie[k.id] || 0, { von: el }));
    // nur die Kachel selbst: Enter auf dem Ausklappknopf oder einer Folie der Liste gehoert diesen Knoepfen
    el.addEventListener('keydown', e => { if (e.target !== el) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zeigeKapitel(k.id, S.folie[k.id] || 0, { von: el }); } });
    return el;
  }

  // ---------------------------------------------------------------------------------- Kapitel und Folien
  function aktuelleFolie() {
    if (S.aktiv === 'start' || !S.daten) return null;
    const k = kapitel(S.aktiv); if (!k) return null;
    return { k, f: k.folien[S.folie[k.id] || 0], i: S.folie[k.id] || 0 };
  }
  function folienIndex(k, folie) {
    if (typeof folie === 'number') return Math.max(0, Math.min(k.folien.length - 1, folie));
    const i = k.folien.findIndex(f => f.id === folie); return i < 0 ? 0 : i;
  }
  // opts: { von (Kachel-Element fuer die Zoom-Animation), ohneKarte, begriff, markieren: {text, satz} }
  function zeigeKapitel(kid, folie, opts) {
    opts = opts || {};
    const k = kapitel(kid); if (!k) { zeigeStart(); return; }
    const vonRect = opts.von && opts.von.getBoundingClientRect ? opts.von.getBoundingClientRect() : null;
    const i = folienIndex(k, folie);
    const neuesKapitel = S.aktiv !== kid;
    S.folie[kid] = i; S.aktiv = kid;
    reiterDazu(kid); reiterZeichnen();
    const f = k.folien[i];
    const box = U.el('div', { class: 'hb-kapitel', 'data-kapitel': kid });
    box.appendChild(U.el('div', { class: 'hb-kapitel-kopf' },
      U.el('button', { type: 'button', class: 'hb-zurueck', title: 'Zurück zur Übersicht aller Kapitel', onclick: () => zeigeStart() }, '‹ Übersicht'),
      U.el('strong', {}, k.titel),
      U.el('span', { class: 'klein' }, k.folien.length > 1 ? `Folie ${i + 1} von ${k.folien.length}` : '')));
    const fl = U.el('article', { class: 'hb-folie', 'data-folie': f.id });
    fl.appendChild(U.el('h2', {}, f.titel));
    const text = U.el('div', { class: 'hb-text', html: f.html || '' });
    bilderAufloesen(text);
    fl.appendChild(text);
    const extra = folienExtras(k, f, opts);
    if (extra) fl.appendChild(extra);
    box.appendChild(fl);
    box.appendChild(navigation(k, i));
    buehneSetzen(box);
    fl.scrollTop = 0;
    if (vonRect && neuesKapitel && !reduziert()) zoomAus(box, vonRect);
    if (opts.markieren) markieren(fl, opts.markieren);
    if (opts.begriff) begriffAnspringen(fl, opts.begriff, opts.bild);
    if (opts.schritt) schrittAnspringen(fl, opts.schritt);
    if (!opts.ohneKarte && S.karteFolgt) karteAnwenden(karteSpec(k, f));
    WK.bus.emit('handbuch', { offen: S.offen });
  }
  function navigation(k, i) {
    const n = k.folien.length;
    const naechstes = () => { const kaps = S.daten.kapitel; const j = kaps.indexOf(k); return kaps[j + 1] || null; };
    const nk = i === n - 1 ? naechstes() : null;
    const punkte = U.el('div', { class: 'hb-punkte' }, ...k.folien.map((f, j) => U.el('button', { type: 'button', class: j === i ? 'an' : '', title: f.titel, 'aria-label': `Folie ${j + 1}: ${f.titel}`, onclick: () => zeigeKapitel(k.id, j) })));
    return U.el('div', { class: 'hb-nav' },
      U.el('button', { type: 'button', disabled: i === 0, onclick: () => zeigeKapitel(k.id, i - 1) }, '‹ Zurück'),
      n > 1 ? punkte : U.el('span'),
      nk ? U.el('button', { type: 'button', class: 'aktiv', title: `Weiter mit dem Kapitel ${nk.titel}`, onclick: () => { reiterErsetzen(k.id, nk.id); zeigeKapitel(nk.id, 0); } }, `${nk.titel} ›`)
        : U.el('button', { type: 'button', class: 'aktiv', disabled: i >= n - 1, onclick: () => zeigeKapitel(k.id, i + 1) }, 'Weiter ›'));
  }
  function reiterErsetzen(alt, neu) { const i = S.reiter.indexOf(alt); if (i > 0 && !S.reiter.includes(neu)) S.reiter[i] = neu; }
  function blaettern(d) { const a = aktuelleFolie(); if (!a) return; const j = a.i + d; if (j >= 0 && j < a.k.folien.length) zeigeKapitel(a.k.id, j); }

  function buehneSetzen(el) { S.buehne.innerHTML = ''; S.buehne.appendChild(el); S.buehne.scrollTop = 0; popZu(); }
  function animieren(el, frames, ms) { try { if (el.animate) el.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' }); } catch (e) { /* leer */ } }
  // Kapitel waechst aus der angeklickten Kachel heraus
  function zoomAus(el, von) {
    const ziel = S.buehne.getBoundingClientRect();
    if (!ziel.width || !von.width) return;
    const dx = von.left - ziel.left, dy = von.top - ziel.top, sx = von.width / ziel.width, sy = von.height / ziel.height;
    el.style.transformOrigin = '0 0';
    animieren(el, [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.35, borderRadius: '12px' }, { transform: 'none', opacity: 1, borderRadius: '0px' }], 340);
  }

  // Bedienungstexte, Tour-Knopf, Glossarliste unter dem Folientext
  function folienExtras(k, f, opts) {
    const box = U.el('div', { class: 'hb-extras' });
    const gl = WK.daten.glossar || {};
    if (f.bedienung && f.bedienung.length) {
      const dl = U.el('dl', { class: 'hb-bedienung' });
      for (const key of f.bedienung) { const b = (gl.bedienung || {})[key]; if (!b) continue; dl.appendChild(U.el('dt', {}, b.titel)); dl.appendChild(U.el('dd', {}, b.kurz)); }
      box.appendChild(dl);
    }
    if (f.tour === 'statistik' && WK.statTour) box.appendChild(U.el('p', {}, U.el('button', { type: 'button', class: 'aktiv', onclick: () => WK.statTour.start() }, 'Tour „Statistik in fünf Minuten“ starten')));
    else if (f.tour && WK.tour) box.appendChild(U.el('p', {}, U.el('button', { type: 'button', class: 'aktiv', onclick: () => { schliessen(); WK.tour.start(f.tour); } }, f.tour === 'willkommen' ? 'Geführte Tour starten' : 'An der Karte zeigen ›')));
    if (k.typ === 'glossar') box.appendChild(glossarListe(opts));
    if (f.schaubild && WK.schaubild) { try { box.appendChild(WK.schaubild.erzeugen(f.schaubild, { handbuch: api, kapitel: k, folie: f })); } catch (e) { console.warn('Schaubild', e); } }
    return box.childNodes.length ? box : null;
  }

  // ---------------------------------------------------------------------------------- Glossar
  function glossarEintraege() {
    const gl = WK.daten.glossar || {}, begr = gl.begriffe || {}, arbeit = gl.arbeit || [];
    const verknuepft = new Map();
    for (const [key, b] of Object.entries(begr)) if (b.glossar) verknuepft.set(b.glossar, key);
    const aus = [];
    for (const [key, b] of Object.entries(begr)) {
      const a = b.glossar ? arbeit.find(x => x.titel === b.glossar) : null;
      aus.push({ key, titel: b.titel, kurz: b.kurz || '', lang: a ? a.text : (b.lang || ''), arbeit: !!a, siehe: b.siehe || [], bild: b.bild || null, sprung: b.sprung || null });
    }
    for (const a of arbeit) if (!verknuepft.has(a.titel)) aus.push({ key: 'arbeit:' + a.titel, titel: a.titel, kurz: '', lang: a.text, arbeit: true, siehe: [] });
    aus.sort((x, y) => x.titel.localeCompare(y.titel, 'de'));
    return aus;
  }
  function glossarListe(opts) {
    const wrap = U.el('div', { class: 'hb-glossar' });
    const inp = U.el('input', { type: 'search', placeholder: 'Glossar filtern …', 'aria-label': 'Glossar filtern' });
    const liste = U.el('div', { class: 'hb-glossar-liste' });
    const alle = glossarEintraege();
    const zeichnen = () => {
      const q = normalisieren(inp.value.trim()).n; liste.innerHTML = '';
      let n = 0;
      for (const e of alle) {
        if (q && !normalisieren(`${e.titel} ${e.kurz} ${e.lang}`).n.includes(q)) continue;
        n++;
        const art = U.el('article', { class: 'hb-begriff', id: 'hb-g-' + slug(e.key) });
        art.appendChild(U.el('h3', {}, e.titel));
        // Begriffe in den Texten springen zum jeweiligen Eintrag der Liste
        const text = t => WK.glossar.verlinken ? WK.glossar.verlinken(t, e.key, k => { if (inp.value) { inp.value = ''; zeichnen(); } begriffAnspringen(wrap, k); }) : t;
        if (e.kurz) art.appendChild(U.el('p', {}, text(e.kurz)));
        if (e.bild && WK.erklaer) art.appendChild(WK.erklaer.ausklapp(e.bild, { handbuch: api }, 'Einfach erklärt, mit Bild', sprungKnopf(e.sprung)));
        if (e.lang) art.appendChild(e.kurz ? U.el('details', {}, U.el('summary', {}, 'Wortlaut im Glossar der Arbeit'), U.el('p', {}, text(e.lang))) : U.el('p', {}, text(e.lang), ' ', U.el('span', { class: 'klein' }, '· Glossar der Arbeit')));
        const chips = e.siehe.filter(s => (WK.daten.glossar.begriffe || {})[s]);
        if (chips.length) art.appendChild(U.el('div', { class: 'hb-chips' }, U.el('span', { class: 'klein' }, 'siehe:'), ...chips.map(s => U.el('button', { type: 'button', onclick: () => begriffAnspringen(wrap, s) }, WK.daten.glossar.begriffe[s].titel))));
        liste.appendChild(art);
      }
      if (!n) liste.appendChild(U.el('p', { class: 'hinweis' }, 'Kein Begriff gefunden.'));
    };
    inp.addEventListener('input', U.debounce(zeichnen, 100));
    if (WK.statTour) wrap.appendChild(U.el('p', { class: 'klein' }, 'Die Statistikbegriffe gibt es auch als kurze Tour mit Bildern: ', U.el('button', { type: 'button', onclick: () => WK.statTour.start() }, 'Statistik in fünf Minuten ›')));
    wrap.appendChild(inp); wrap.appendChild(liste); zeichnen();
    return wrap;
  }
  function begriffAnspringen(container, key, bild) {
    const el = container.querySelector('#hb-g-' + slug(key)) || (key.startsWith('arbeit:') ? null : container.querySelector('#hb-g-' + slug('arbeit:' + key)));
    if (!el) return;
    const det = (bild && el.querySelector('details.erk-bild')) || el.querySelector('details:not(.erk-bild)');
    if (det) det.open = true;
    setTimeout(() => { try { el.scrollIntoView({ block: 'start' }); } catch (e) { /* leer */ } el.classList.add('hb-blink'); setTimeout(() => el.classList.remove('hb-blink'), 1600); }, 30);
  }
  // Sprung vom Erklaerbild zu den Daten der Arbeit: { kapitel, folie, schritt, text }
  function sprungKnopf(s) {
    if (!s || !s.kapitel) return null;
    return U.el('p', { class: 'erk-sprung' }, U.el('button', { type: 'button', class: 'aktiv', onclick: () => zeigeKapitel(s.kapitel, s.folie || 0, { schritt: s.schritt }) }, '▸ ' + (s.text || 'Im Handbuch zeigen')));
  }
  // Schritt in einem Ablaufschaubild der Folie waehlen und sein Diagramm aufklappen; das Schaubild laedt asynchron
  function schrittAnspringen(fl, id) {
    let n = 0;
    const t = setInterval(() => {
      const w = fl.isConnected ? [...fl.querySelectorAll('*')].find(x => x.sbApi) : null;
      if (!w) { if (++n > 80 || !fl.isConnected) clearInterval(t); return; }
      clearInterval(t);
      w.sbApi.waehlen(id);
      const det = w.querySelector('details.sb-diagramm');
      if (det && !det.open) det.open = true;
      setTimeout(() => { try { (det || w).scrollIntoView({ block: 'start' }); } catch (e) { /* leer */ } }, 60);
    }, 100);
  }
  const slug = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // ---------------------------------------------------------------------------------- Links, Belege, Bilder
  function klickInText(e) {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a && S.buehne.contains(a)) {
      const href = a.getAttribute('href') || '';
      if (href.startsWith('karte:')) { e.preventDefault(); karteZeigen(karteAusLink(href)); a.classList.add('hb-besucht'); return; }
      if (href.startsWith('begriff:')) { e.preventDefault(); begriffZeigen(a, href.slice(8)); return; }
      if (href.startsWith('kapitel:')) { e.preventDefault(); const [kid, fid] = href.slice(8).split('#'); zeigeKapitel(kid, fid || 0); return; }
      if (/^https?:/.test(href)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
      return;
    }
    const c = e.target.closest && e.target.closest('.citation');
    if (c) { belegZeigen(c, true); return; }
    const img = e.target.closest && e.target.closest('.hb-text img');
    if (img) { S.bildBox.innerHTML = ''; S.bildBox.appendChild(U.el('img', { src: img.src, alt: img.alt || '' })); if (img.alt) S.bildBox.appendChild(U.el('p', {}, img.alt)); S.bildBox.hidden = false; }
  }
  function karteAusLink(href) {
    const aus = {};
    for (const t of href.slice(6).split('&')) { const [k, v] = t.split('='); if (!k) continue; const w = decodeURIComponent(v || ''); aus[k] = k === 'ebenen' ? w.split(',').filter(Boolean) : (w === 'true' ? true : w); }
    if (aus.ansicht && aus.ansicht !== 'landkreis') { const c = String(aus.ansicht).split(',').map(Number); if (c.length >= 3) aus.ansicht = { lng: c[0], lat: c[1], zoom: c[2] }; }
    return aus;
  }
  function bilderAufloesen(el) {
    for (const img of el.querySelectorAll('img[data-hb-bild]')) {
      const k = 'handbuch/bilder/' + img.getAttribute('data-hb-bild');
      if (window.WK_INLINE && window.WK_INLINE[k]) img.src = window.WK_INLINE[k];
      else if (S.extern) img.src = new URL(img.getAttribute('src'), location.href).href;
    }
  }
  function belegZeigen(c, fest) {
    clearTimeout(S.popTimer);
    if (S.popAnker === c && !S.pop.hidden) { if (fest) S.pop.dataset.art = 'beleg-fest'; return; }
    const keys = (c.getAttribute('data-cites') || '').split(/\s+/).filter(Boolean);
    const eintraege = keys.map(k => S.literatur[k]).filter(Boolean);
    if (!eintraege.length) return;
    const p = S.pop; p.innerHTML = ''; p.dataset.art = 'beleg';
    p.appendChild(U.el('div', { class: 'hb-pop-kopf' }, U.el('strong', {}, keys.length > 1 ? 'Quellen' : 'Quelle'), U.el('button', { type: 'button', class: 'hb-pop-zu', title: 'Schließen', onclick: popZu }, '✕')));
    for (const h of eintraege) p.appendChild(U.el('div', { class: 'hb-quelle', html: h }));
    for (const a of p.querySelectorAll('a[href]')) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
    if (fest) p.dataset.art = 'beleg-fest';
    p.hidden = false; S.popAnker = c;
    platzieren(c);
  }
  function begriffZeigen(anker, key) {
    const e = WK.glossar ? WK.glossar.eintrag({ begriff: key }) : null;
    if (!e) return;
    clearTimeout(S.popTimer);
    const p = S.pop; p.innerHTML = ''; p.dataset.art = 'begriff';
    p.appendChild(U.el('div', { class: 'hb-pop-kopf' }, U.el('strong', {}, e.titel), U.el('button', { type: 'button', class: 'hb-pop-zu', title: 'Schließen', onclick: popZu }, '✕')));
    // Begriffe im Erklaertext fuehren weiter, das Popup bleibt am urspruenglichen Anker
    const weiter = k => begriffZeigen(anker, k), text = t => WK.glossar.verlinken ? WK.glossar.verlinken(t, key, weiter) : t;
    if (e.kurz) p.appendChild(U.el('p', {}, text(e.kurz)));
    if (e.lang) p.appendChild(U.el('details', {}, U.el('summary', {}, 'Wortlaut im Glossar der Arbeit'), U.el('p', {}, text(e.lang))));
    if (e.bild) p.appendChild(U.el('p', {}, U.el('button', { type: 'button', class: 'gp-bild', onclick: () => { popZu(); zeigeKapitel('glossar', 0, { begriff: key, bild: true }); } }, '▸ Einfach erklärt, mit Bild')));
    p.appendChild(U.el('div', { class: 'hb-pop-fuss' }, U.el('button', { type: 'button', onclick: () => { popZu(); zeigeKapitel('glossar', 0, { begriff: key }); } }, 'Im Glossar zeigen ›')));
    p.hidden = false; S.popAnker = anker;
    platzieren(anker);
  }
  function platzieren(anker) {
    const p = S.pop, r = anker.getBoundingClientRect(), w = fenster(), root = S.root.getBoundingClientRect();
    p.style.left = '0px'; p.style.top = '0px';
    const pw = p.offsetWidth, ph = p.offsetHeight;
    let x = Math.min(Math.max(root.left + 8, r.left), root.right - pw - 8);
    let y = r.bottom + 6;
    if (y + ph > w.innerHeight - 8) y = Math.max(8, r.top - ph - 6);
    p.style.left = Math.round(x - root.left) + 'px'; p.style.top = Math.round(y - root.top) + 'px';
  }
  function popSpaeterZu() { clearTimeout(S.popTimer); S.popTimer = setTimeout(() => { if (S.pop.dataset.art === 'beleg') popZu(); }, 150); }
  function popZu() { if (S.pop) { S.pop.hidden = true; S.pop.dataset.art = ''; } S.popAnker = null; }

  // ---------------------------------------------------------------------------------- Kartenansicht
  // Kapitelansicht plus Folienangaben. Eine Folie mit Variable schlaegt das leere Netz des Kapitels; ohne Variable ist
  // das Netz selbst der Inhalt und wird dunkel gezeichnet, mit Variable bleibt es graues Kontextnetz.
  function karteSpec(k, f) {
    const kap = (k && k.karte) || {}, fol = (f && f.karte) || {};
    const s = Object.assign({}, kap, fol);
    if (fol.preset || fol.variable) { delete s.leer; if (!fol.kontext && s.kontext) s.kontext = s.kontext.replace('_dunkel', ''); }
    if (s.leer && !fol.kontext && s.kontext === 'gesamt') s.kontext = 'gesamt_dunkel';
    if (fol.kante !== undefined && !fol.ansicht) delete s.ansicht;          // Folie mit Kante: auf die Kante zoomen
    return s;
  }
  function kanteAus(spec) {
    if (spec === undefined || spec === null || spec === '') return null;
    if (typeof spec === 'number') return WK.daten.feature(spec) ? spec : null;
    const m = String(spec).match(/^(max|min):(\w+)$/);
    if (!m) return WK.daten.feature(+spec) ? +spec : null;
    const w = WK.daten.werte(m[2]); let best = -1, bw = m[1] === 'max' ? -Infinity : Infinity;
    for (let i = 0; i < w.length; i++) { const v = w[i]; if (Number.isNaN(v)) continue; if (m[1] === 'max' ? v > bw : v < bw) { bw = v; best = i; } }
    return best >= 0 ? WK.daten.features[best].id : null;
  }
  function karteAnwenden(spec, erzwingen) {
    const K = WK.karte;
    // Folie ohne Kartenangabe (etwa der Rechenweg): die Karte bleibt, wie sie ist, samt Filtern und Auswahl
    if (!K.bereit || !spec || !Object.keys(spec).length) return;
    if (!S.vorher && WK.url) S.vorher = WK.url.bauen();
    const alt = S.angewendet || {};
    const gleich = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
    S.setztKarte = true;
    try {
      // Filter der Nutzerin oder des Nutzers stoeren die Folie: zuruecksetzen, ausser die Folie bringt eigene mit
      if (WK.filter && (spec.filter || WK.filter.aktiv())) WK.filter.setZustand(spec.filter || {});
      if (WK.filter && spec.top) WK.filter.setTopN(+spec.top, spec.top_ebene || null);
      if (spec.preset) { if (erzwingen || !K.preset || K.preset.id !== spec.preset || !gleich(alt.preset, spec.preset)) K.setPreset(spec.preset, { ohneAnsicht: true }); }
      else if (spec.variable) {
        // Ebenen, die ein vorheriges Preset mitgebracht hat (etwa die HQextrem-Flaeche), gehoeren nicht zur Variable
        if (K.preset && WK.layers) WK.layers.presetOverlays({});
        if (erzwingen || K.variable !== spec.variable || K.preset) K.setVariable(spec.variable);
      }
      else if (spec.leer && K.setLeer) K.setLeer(spec.kontext || 'gesamt');
      if (spec.kontext && K.kontext !== spec.kontext) K.setKontext(spec.kontext, spec.kontext.endsWith('_dunkel') ? 'netz_dunkel' : null, spec.kontext.startsWith('gesamt') ? 'Straßennetz' : null);
      if (spec.basemap && WK.basemaps.aktuell !== spec.basemap) WK.basemaps.setzen(K.map, spec.basemap, 'kontext_netz');
      // Kantenmenge der Folie, etwa eine Schnittmenge im Belastungsprofil: {spalte: wert}, fehlende Werte zaehlen als 0
      if (spec.menge && typeof spec.menge === 'object') {
        const teile = Object.entries(spec.menge).map(([sp, w]) => ['==', ['coalesce', ['get', sp], typeof w === 'number' ? 0 : ''], w]);
        const uf = WK.filter ? WK.filter.ausdruck() : null;
        K.setFilter(uf ? ['all', uf, ...teile] : (teile.length === 1 ? teile[0] : ['all', ...teile]));
        S.hbMenge = true;
      } else if (S.hbMenge) mengeAus();
      // nur bestimmte Klassen einer kategorialen Variable zeigen
      const werte = (K.meta && K.meta.typ === 'kategorial' && K.meta.werte) || [];
      if (Array.isArray(spec.klassen) && werte.length) {
        const soll = new Set(spec.klassen.map(String));
        for (const w of werte) if (K.kategorieAus(w) === soll.has(String(w))) K.setKategorieAus(w, !soll.has(String(w)));
        S.hbKlassen = true;
      } else if (S.hbKlassen) { for (const w of werte) if (K.kategorieAus(w)) K.setKategorieAus(w, false); S.hbKlassen = false; }
      // Ebenen: nur die vom Handbuch eingeblendeten wieder ausblenden, von Hand geschaltete bleiben
      const soll = new Set(spec.ebenen || []);
      for (const e of [...S.hbEbenen]) if (!soll.has(e)) { WK.layers.setzen(e, false); S.hbEbenen.delete(e); }
      for (const e of soll) if (!WK.layers.an.includes(e)) { WK.layers.setzen(e, true); S.hbEbenen.add(e); }
      const kante = kanteAus(spec.kante);
      if (kante !== null) { if (K.auswahl !== kante) K.waehlen(kante, { quelle: 'handbuch' }); else kaertchen(kante); S.hbKante = kante; }
      else if (S.hbKante !== null && K.auswahl === S.hbKante) { K.waehlen(null); S.hbKante = null; }
      if (spec.ansicht && (erzwingen || !gleich(alt.ansicht, spec.ansicht) || alt.kante !== spec.kante)) {
        if (spec.ansicht === 'landkreis') K.fitLK();
        else if (typeof spec.ansicht === 'object') K.map.flyTo({ center: [spec.ansicht.lng, spec.ansicht.lat], zoom: spec.ansicht.zoom, bearing: spec.ansicht.bearing || 0, duration: 700 });
      } else if (kante !== null && (erzwingen || alt.kante !== spec.kante)) K.fokus(kante, { maxZoom: 15 });
    } catch (e) { console.warn('Handbuch: Kartenansicht', e); }
    S.setztKarte = false;
    S.angewendet = Object.assign({}, spec);
  }
  function mengeAus() {
    S.hbMenge = false;
    if (WK.filter) WK.filter.anwenden(true); else WK.karte.setFilter(null);
  }
  // Kartenansicht aus einem Link oder Schaubild-Schritt: mit den Vorgaben des Kapitels (Kontextnetz, Hintergrund),
  // aber ohne den Ausschnitt zu verstellen, solange die Angabe keinen eigenen nennt
  function karteZeigen(angabe) {
    const spec = karteSpec(S.aktiv === 'start' ? null : kapitel(S.aktiv), { karte: angabe });
    if (!angabe.ansicht && angabe.kante === undefined) delete spec.ansicht;
    karteAnwenden(spec, true);
  }
  function karteZuruecksetzen() {
    if (!S.vorher || !WK.url) { WK.ui.melden('Die Karte ist noch im Zustand von vor dem Handbuch.'); return; }
    const z = WK.url.parse(S.vorher) || {};
    for (const e of [...S.hbEbenen]) WK.layers.setzen(e, false);
    S.hbEbenen.clear();
    S.hbMenge = false; S.hbKlassen = false;
    if (WK.filter) WK.filter.setZustand(z.filter || {}); else WK.karte.setFilter(null);
    if (z.kante === undefined) WK.karte.waehlen(null);
    if (!z.preset && !z.variable) WK.karte.setPreset(WK.config.karte.startPreset, { ohneAnsicht: true });
    if (!z.kontext && !z.preset && z.variable) WK.karte.setKontext('aktiv');
    if (!z.basemap) WK.basemaps.setzen(WK.karte.map, WK.config.karte.startBasemap, 'kontext_netz');
    WK.url.anwenden(z, true);
    S.vorher = null; S.angewendet = null; S.hbKante = null;
    S.karteFolgt = false; S.folgtCb.checked = false; U.ls('wk.handbuch.folgt', false);
    WK.ui.melden('Karte zurückgesetzt. „Karte folgt“ ist aus, damit sie so bleibt.', 3200);
  }

  // Kaertchen zur gewaehlten Kante, solange das Handbuch angedockt die Kantendetails verdeckt
  function kaertchen(id) {
    if (!S.offen || S.extern || id === null || id === undefined) { kaertchenWeg(); return; }
    const fe = WK.daten.feature(id); if (!fe) { kaertchenWeg(); return; }
    const p = fe.properties, K = WK.karte, v = K.variable, m = K.meta;
    if (!S.kaertchen) { S.kaertchen = U.el('div', { class: 'hb-kaertchen', role: 'status' }); document.getElementById('kartenfeld').appendChild(S.kaertchen); }
    const c = S.kaertchen; c.innerHTML = '';
    c.appendChild(U.el('div', { class: 'hb-k-kopf' }, U.el('strong', {}, [p.ref, p.name].filter(Boolean).join(' · ') || p.highway || `Kante ${id}`), U.el('button', { type: 'button', title: 'Auswahl aufheben', onclick: () => K.waehlen(null) }, '✕')));
    if (v && m) {
      const w = p[v];
      const r = typeof w === 'number' ? WK.daten.rang(v, id, m.gt0) : null;
      c.appendChild(U.el('div', {}, `${m.label}: `, U.el('strong', {}, w === undefined || w === null ? 'kein Wert' : (WK.panel ? WK.panel.wertText(v, w) : String(w))), r ? U.el('span', { class: 'klein' }, ` · Rang ${U.formatZahl(r.rang, 0)} von ${U.formatZahl(r.n, 0)}`) : null));
    }
    const ebene = (WK.config.baulastEbenen || []).find(e => e.id === p.baulast);
    c.appendChild(U.el('div', { class: 'klein' }, `Kante ${id}${p.gemeinde ? ' · ' + p.gemeinde : ''}${ebene ? ' · ' + ebene.label : ''}`));
    const knoepfe = U.el('div', { class: 'hb-k-knoepfe' },
      U.el('button', { type: 'button', class: 'aktiv', onclick: () => { schliessen(); WK.panel && WK.panel.zeigen(id, true); } }, 'Alle Kennwerte ›'));
    if (WK.rechenweg && S.aktiv !== 'rechenweg' && kapitel('rechenweg')) knoepfe.appendChild(U.el('button', { type: 'button', title: 'Zeigen, wie sich die Indexwerte dieser Kante ergeben', onclick: () => WK.rechenweg.oeffnen(id) }, 'Rechenweg ›'));
    c.appendChild(knoepfe);
  }
  function kaertchenWeg() { if (S.kaertchen && S.kaertchen.parentNode) S.kaertchen.parentNode.removeChild(S.kaertchen); S.kaertchen = null; }

  // ---------------------------------------------------------------------------------- Suche
  // Normalisierung mit Rueckverweis auf die Originalpositionen (fuer die Markierung im Text)
  function normalisieren(s) {
    let n = ''; const map = [];
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      let t = c.toLowerCase();
      if (t === 'ß') t = 'ss';
      else if (/\s/.test(t)) t = ' ';
      else t = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
      for (const ch of t) { n += ch; map.push(i); }
    }
    return { n, map };
  }
  function satzTeilen(text) { return String(text || '').split(/(?<=[.!?:])\s+(?=[A-ZÄÖÜ„"0-9])/).map(s => s.trim()).filter(s => s.length > 2); }
  function indexBauen() {
    const aus = [];
    if (S.daten) for (const k of S.daten.kapitel) {
      k.folien.forEach((f, i) => {
        aus.push({ art: 'folie', kid: k.id, fi: i, kap: k.titel, folie: f.titel, text: f.titel, n: normalisieren(f.titel).n });
        const gl = WK.daten.glossar || {};
        const bed = (f.bedienung || []).map(b => ((gl.bedienung || {})[b] || {}).kurz || '').join(' ');
        for (const s of satzTeilen(`${f.text} ${bed}`)) aus.push({ art: 'satz', kid: k.id, fi: i, kap: k.titel, folie: f.titel, text: s, n: normalisieren(s).n });
      });
    }
    for (const e of glossarEintraege()) aus.push({ art: 'begriff', key: e.key, text: e.titel, n: normalisieren(e.titel).n, voll: normalisieren(`${e.titel} ${e.kurz} ${e.lang}`).n });
    S.index = aus;
  }
  // gibt Treffer { art, titel, ort, html, ziel } zurueck; ohne geladene Kapitel nur Begriffe
  function suchen(q, max) {
    const nq = normalisieren(String(q || '').trim().replace(/\s+/g, ' ')).n;
    if (nq.length < 2) return [];
    if (!S.index || (S.daten && !S.index.some(x => x.art === 'folie'))) indexBauen();
    max = max || 30;
    const begriffe = [], folien = [], saetze = [];
    for (const e of S.index) {
      if (e.art === 'begriff') { if (e.n.includes(nq)) begriffe.push({ e, gut: e.n.startsWith(nq) ? 0 : 1 }); else if (e.voll.includes(nq)) begriffe.push({ e, gut: 2 }); }
      else if (e.art === 'folie') { if (e.n.includes(nq)) folien.push({ e }); }
      else if (e.n.includes(nq)) saetze.push({ e });
    }
    begriffe.sort((a, b) => a.gut - b.gut || a.e.text.localeCompare(b.e.text, 'de'));
    const aus = [];
    for (const { e } of begriffe.slice(0, 6)) aus.push({ art: 'Begriff', titel: e.text, ort: 'Glossar', html: markiertHtml(e.text, nq), ziel: { glossar: e.key } });
    for (const { e } of folien.slice(0, 5)) aus.push({ art: 'Folie', titel: e.folie, ort: e.kap, html: markiertHtml(e.folie, nq), ziel: { kapitel: e.kid, folie: e.fi } });
    for (const { e } of saetze.slice(0, max)) aus.push({ art: 'Satz', titel: e.text, ort: `${e.kap} › ${e.folie}`, html: markiertHtml(kuerzen(e.text, nq), nq), ziel: { kapitel: e.kid, folie: e.fi, markieren: { q: nq, satz: e.text } } });
    return aus.slice(0, max);
  }
  function kuerzen(text, nq) {
    if (text.length <= 220) return text;
    const { n, map } = normalisieren(text); const i = n.indexOf(nq); if (i < 0) return text.slice(0, 220) + ' …';
    const o = map[i], a = Math.max(0, o - 90), b = Math.min(text.length, o + 130);
    return (a > 0 ? '… ' : '') + text.slice(a, b) + (b < text.length ? ' …' : '');
  }
  function markiertHtml(text, nq) {
    const { n, map } = normalisieren(text); let aus = '', pos = 0, i = n.indexOf(nq);
    while (i >= 0) {
      const a = map[i], b = map[i + nq.length - 1] + 1;
      aus += U.esc(text.slice(pos, a)) + '<mark>' + U.esc(text.slice(a, b)) + '</mark>'; pos = b;
      i = n.indexOf(nq, i + nq.length);
    }
    return aus + U.esc(text.slice(pos));
  }
  // alle Vorkommen des Suchworts in der Folie markieren, zum ersten im gesuchten Satz scrollen
  function markieren(fl, m) {
    if (!m || !m.q) return;
    const walker = doc().createTreeWalker(fl, NodeFilter.SHOW_TEXT);
    const knoten = []; let nd;
    while ((nd = walker.nextNode())) if (nd.nodeValue.trim() && !(nd.parentNode && nd.parentNode.closest && nd.parentNode.closest('h2, button'))) knoten.push(nd);
    let erstes = null;
    const satzN = m.satz ? normalisieren(m.satz).n.slice(0, 40) : null;
    for (const t of knoten) {
      const { n, map } = normalisieren(t.nodeValue);
      let i = n.indexOf(m.q); if (i < 0) continue;
      const teile = []; let pos = 0;
      while (i >= 0) { const a = map[i], b = map[i + m.q.length - 1] + 1; teile.push([pos, a, b]); pos = b; i = n.indexOf(m.q, i + m.q.length); }
      const frag = doc().createDocumentFragment(); let ende = 0;
      const inSatz = satzN && normalisieren(t.parentNode.textContent || '').n.includes(satzN);
      for (const [p0, a, b] of teile) {
        frag.appendChild(doc().createTextNode(t.nodeValue.slice(p0, a)));
        const mk = doc().createElement('mark'); mk.className = 'hb-mark'; mk.textContent = t.nodeValue.slice(a, b); frag.appendChild(mk);
        if (!erstes || (inSatz && !erstes.inSatz)) erstes = { mk, inSatz };
        ende = b;
      }
      frag.appendChild(doc().createTextNode(t.nodeValue.slice(ende)));
      t.parentNode.replaceChild(frag, t);
    }
    if (erstes) setTimeout(() => { try { erstes.mk.scrollIntoView({ block: 'center' }); } catch (e) { /* leer */ } erstes.mk.classList.add('hb-mark-ziel'); }, 40);
  }
  function springen(t) {
    const z = t.ziel || t;
    if (!S.offen) { oeffnen({ treffer: z }); return; }
    S.treffer.hidden = true;
    try { S.sucheInp.blur(); } catch (e) { /* leer */ }       // Pfeiltasten sollen danach wieder blaettern
    if (z.glossar) zeigeKapitel('glossar', 0, { begriff: z.glossar });
    else if (z.kapitel) zeigeKapitel(z.kapitel, z.folie || 0, { markieren: z.markieren });
  }
  function sucheBinden() {
    let aktiv = -1, liste = [];
    const zeigen = () => {
      const q = S.sucheInp.value;
      liste = q.trim().length >= 2 ? suchen(q, 40) : []; aktiv = -1;
      S.treffer.innerHTML = '';
      if (!q.trim()) { S.treffer.hidden = true; return; }
      if (!liste.length) S.treffer.appendChild(U.el('p', { class: 'hinweis' }, q.trim().length < 2 ? 'Mindestens zwei Zeichen eingeben.' : 'Nichts gefunden.'));
      liste.forEach((t, i) => S.treffer.appendChild(U.el('div', { class: 'hb-treffer-zeile', role: 'option', 'data-i': i, onclick: () => springen(t) },
        U.el('span', { class: 'art' }, t.art), U.el('span', { class: 'ort klein' }, t.ort), U.el('div', { class: 'satz', html: t.html }))));
      S.treffer.hidden = false;
    };
    S.sucheInp.addEventListener('focus', () => { if (!S.daten) laden().then(zeigen).catch(() => {}); else if (S.sucheInp.value) zeigen(); });
    S.sucheInp.addEventListener('input', U.debounce(zeigen, 120));
    S.sucheInp.addEventListener('keydown', e => {
      const z = S.treffer.querySelectorAll('.hb-treffer-zeile');
      if (e.key === 'ArrowDown') { aktiv = Math.min(z.length - 1, aktiv + 1); z.forEach((k, i) => k.classList.toggle('aktiv', i === aktiv)); if (z[aktiv]) z[aktiv].scrollIntoView({ block: 'nearest' }); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { aktiv = Math.max(0, aktiv - 1); z.forEach((k, i) => k.classList.toggle('aktiv', i === aktiv)); if (z[aktiv]) z[aktiv].scrollIntoView({ block: 'nearest' }); e.preventDefault(); }
      else if (e.key === 'Enter') { const t = liste[aktiv >= 0 ? aktiv : 0]; if (t) springen(t); e.preventDefault(); }
      else if (e.key === 'Escape') { S.treffer.hidden = true; S.sucheInp.blur(); e.stopPropagation(); }
      e.stopPropagation();
    });
    S.root.addEventListener('mousedown', e => { if (!S.treffer.hidden && !S.treffer.contains(e.target) && e.target !== S.sucheInp) S.treffer.hidden = true; if (!S.pop.hidden && !S.pop.contains(e.target) && !(e.target.closest && e.target.closest('.citation, a[href^="begriff:"]'))) popZu(); });
  }

  // ---------------------------------------------------------------------------------- Tastatur
  // Angedockt hoert der Listener am Hauptdokument, rausgeloest der am Fensterdokument. Im Hauptfenster
  // gehoeren die Pfeiltasten dann wieder der Karte (Variable wechseln).
  function taste(e) {
    if (!S.offen) return;
    if (e.currentTarget !== doc()) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (WK.tour && WK.tour.aktiv) return;
    if (e.key === 'Escape') {
      if (!S.bildBox.hidden) { S.bildBox.hidden = true; e.stopPropagation(); e.preventDefault(); return; }
      if (!S.pop.hidden) { popZu(); e.stopPropagation(); e.preventDefault(); return; }
      if (!S.treffer.hidden) { S.treffer.hidden = true; e.stopPropagation(); e.preventDefault(); }
      return;
    }
    if (!S.extern && !document.getElementById('dialog').hidden) return;
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && S.aktiv !== 'start') {
      blaettern(e.key === 'ArrowRight' ? 1 : -1); e.preventDefault(); e.stopPropagation();
    } else if (S.extern && (e.key === 'a' || e.key === 'A')) { zurueckdocken(false, false); e.preventDefault(); }
  }

  // ---------------------------------------------------------------------------------- Rausloesen
  function stileKopieren(d) {
    const kopf = d.head;
    const basis = d.createElement('base'); basis.href = location.href; kopf.appendChild(basis);
    const meta = d.createElement('meta'); meta.name = 'viewport'; meta.content = 'width=device-width, initial-scale=1'; kopf.appendChild(meta);
    for (const s of document.querySelectorAll('link[rel="stylesheet"], style')) kopf.appendChild(d.importNode(s, true));
    const th = document.documentElement.getAttribute('data-theme'); if (th) d.documentElement.setAttribute('data-theme', th);
  }
  async function rausloesen(art) {
    if (S.extern && S.win) { try { S.win.focus(); } catch (e) { /* leer */ } return; }
    let win = null;
    const pip = window.documentPictureInPicture;
    if (art === 'pip' && pip && pip.requestWindow && !pip.window) {
      try { win = await pip.requestWindow({ width: 560, height: Math.min(860, window.screen.availHeight - 80) }); } catch (e) { console.warn('Bild-in-Bild nicht möglich', e); win = null; }
    } else if (art === 'pip' && pip && pip.window) WK.ui.melden('Bild-in-Bild ist von der Detailkarte belegt, das Handbuch öffnet in einem eigenen Fenster.', 3500);
    else if (art === 'pip') WK.ui.melden('Dieser Browser kennt kein Bild-in-Bild für Seiten, das Handbuch öffnet in einem eigenen Fenster.', 3500);
    if (!win) {
      win = window.open('', 'wk-handbuch', 'width=640,height=860,resizable=yes,scrollbars=yes');
      if (!win) { WK.ui.melden('Fenster blockiert (Popup-Blocker). Bitte Popups für diese Seite erlauben.', 4000); return; }
      win.document.open();
      win.document.write('<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Handbuch · Straßennetz Landkreis Osnabrück</title></head><body class="hb-extern-body"></body></html>');
      win.document.close();
    } else win.document.body.classList.add('hb-extern-body');
    stileKopieren(win.document);
    kaertchenWeg(); popZu();
    win.document.body.appendChild(win.document.adoptNode(S.root));
    S.root.hidden = false; S.root.classList.add('hb-extern'); S.root.classList.remove('hb-minimiert');
    S.win = win; S.extern = true; S.offen = true;
    app().classList.remove('handbuch-offen');
    document.getElementById('btn-tour').classList.add('aktiv');
    win.document.addEventListener('keydown', taste, true);
    const zu = () => zurueckdocken(true, false);
    win.addEventListener('pagehide', zu); win.addEventListener('beforeunload', zu);
    for (const img of S.root.querySelectorAll('img[data-hb-bild]')) if (!img.src.startsWith('data:')) img.src = new URL(img.getAttribute('src'), location.href).href;
    setTimeout(() => WK.karte.map && WK.karte.map.resize(), 60);
    WK.bus.emit('handbuch', { offen: true, extern: true });
  }
  // vomFenster: das Fenster wurde geschlossen; offenBleiben: angedockt weiter zeigen
  function zurueckdocken(vomFenster, offenBleiben) {
    if (!S.extern) return;
    const win = S.win; S.win = null; S.extern = false;
    try { win.document.removeEventListener('keydown', taste, true); } catch (e) { /* leer */ }
    S.root.classList.remove('hb-extern');
    app().appendChild(document.adoptNode(S.root));
    if (!vomFenster) { try { win.close(); } catch (e) { /* leer */ } }
    if (offenBleiben) { andocken(false); bilderAufloesen(S.root); WK.bus.emit('handbuch', { offen: true }); }
    else { S.offen = false; S.root.hidden = true; app().classList.remove('handbuch-offen'); document.getElementById('btn-tour').classList.remove('aktiv'); WK.bus.emit('handbuch', { offen: false }); }
    setTimeout(() => WK.karte.map && WK.karte.map.resize(), 60);
  }

  // Permalink: hb=start | hb=<kapitel>.<folienindex>
  function zustand() { if (!S.offen) return null; return S.aktiv === 'start' ? 'start' : `${S.aktiv}.${S.folie[S.aktiv] || 0}`; }
  function ausZustand(h) {
    if (!h) return;
    if (h === 'start') { oeffnen({ start: true }); return; }
    const [kid, fi] = String(h).split('.');
    oeffnen({ kapitel: kid, folie: +fi || 0 });
  }

  const api = {
    init, oeffnen, schliessen, umschalten, autostart, vorladen, laden, suchen, springen, karteAnwenden, karteZeigen, karteZuruecksetzen,
    get karteFolgt() { return S.karteFolgt; },
    zeigeKapitel, zeigeStart, rausloesen, zurueckdocken, zustand, ausZustand, kanteAus, normalisieren, markiertHtml,
    get offen() { return S.offen; }, get angedockt() { return S.offen && !S.extern; }, get extern() { return S.extern; },
    get daten() { return S.daten; }, get aktiv() { return S.aktiv; }, get S() { return S; },
  };
  return api;
})();
