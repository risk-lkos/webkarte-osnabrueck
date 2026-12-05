/* Tour "Statistik in fuenf Minuten": sechs Stationen der statistischen Zusatzauswertung (Schritte 33 bis 42 des
   Hitze-Arbeitsablaufs). Jede Station zeigt ein Erklaerbild (Typ "erklaer", erfundene Zahlen) und darunter Saetze aus
   dem Text des zugehoerigen Schritts in data/handbuch/schaubilder/hitze_ablauf.json. Die Saetze werden zur Laufzeit
   ueber ihren Satzanfang herausgesucht, damit die Zahlen nur an einer Stelle stehen. Fehlt ein Satz, bleibt er weg. */
WK.statTour = (() => {
  const U = WK.util;
  const FOLIE = { kapitel: 'hitze-methode', folie: 'der-ganze-arbeitsablauf' };
  const STATIONEN = [
    { titel: 'Wie sind die Werte verteilt?', modus: 'verteilungsmasse', schritt: 'a33',
      saetze: ['Die Verbindungsbedeutung ist extrem', 'Über alle 72.238 Kanten', 'Wenige Kanten der Hauptachsen', 'Die Komposittemperatur ist dagegen'] },
    { titel: 'Hängen zwei Größen zusammen?', modus: 'korrelation', schritt: 'a34',
      saetze: ['Auf den aktiven Kanten hängt', 'Mit der Versiegelung hängt', 'Fisher und Bootstrap liefern'] },
    { titel: 'Wie groß ist ein Unterschied?', modus: 'effektstaerke', schritt: 'a36',
      saetze: ['Bei 4.211', 'Zwischen unbeschatteten', 'Allerdings umfasst'] },
    { titel: 'Ähneln sich Nachbarn?', modus: 'morans_i', schritt: 'a37',
      saetze: ['Auf dem Temperaturraster', 'Auf den aktiven Kanten beträgt', 'Die 2,36 Millionen Pixel', 'p-Werte aus der Pixelanalyse'] },
    { titel: 'Kann das Zufall sein?', modus: 'permutationstest', schritt: 'a38',
      saetze: ['Beobachtet sind', 'Verteilt man innerhalb', 'Die beobachteten 104', 'Sie liegen aber beim', 'Das Belastungsprofil bleibt'] },
    { titel: 'Was, wenn die Messung ungenau ist?', modus: 'monte_carlo', schritt: 'a41',
      saetze: ['Die Simulation addiert', 'Bei einer Unsicherheit von 0,5 K'] },
  ];
  const S = { aktiv: false, i: 0, sperre: null, karte: null, taste: null, knoten: null };

  // Saetze und Einordnung eines Schritts aus dem Ablaufschaubild
  function auszug(id, anfaenge) {
    const k = S.knoten && S.knoten.get(id); if (!k || !k.erkl) return { saetze: [], einordnung: '' };
    const box = U.el('div', { html: k.erkl });
    let einordnung = '';
    const absaetze = [...box.querySelectorAll('p')];
    for (const p of absaetze) { const st = p.querySelector('strong'); if (st && /^Einordnung/.test(st.textContent)) { einordnung = p.textContent.replace(/^\s*Einordnung\.\s*/, ''); p.remove(); } }
    const text = [...box.querySelectorAll('p')].map(p => p.textContent).join(' ').replace(/\s+/g, ' ');
    const alle = text.split(/(?<=[.!?])\s+/);
    const saetze = anfaenge.map(a => alle.find(s => s.startsWith(a))).filter(Boolean);
    return { saetze, einordnung };
  }
  function verlinkt(t) {
    return WK.glossar && WK.glossar.verlinken ? WK.glossar.verlinken(t, null, k => { beenden(); WK.handbuch.oeffnen({ glossar: k }); }) : t;
  }
  function zumSchritt(schritt) { beenden(); WK.handbuch.oeffnen(Object.assign({ schritt }, FOLIE)); }

  async function start() {
    if (S.aktiv) return;
    if (WK.tour && WK.tour.aktiv) WK.tour.beenden();
    if (WK.glossar) WK.glossar.schliessen();
    S.aktiv = true; S.i = 0;
    S.sperre = U.el('div', { class: 'tour-sperre dunkel', onclick: () => beenden() });
    S.karte = U.el('div', { class: 'tour-karte stat-tour', role: 'dialog', 'aria-label': 'Statistik in fünf Minuten' });
    document.body.append(S.sperre, S.karte);
    S.taste = e => {
      if (!S.aktiv) return;
      const feld = e.target && e.target.closest && e.target.closest('input, select, textarea');
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); beenden(); }
      else if (feld) return;
      else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); weiter(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); zurueck(); }
      else if (e.key.length === 1) e.stopPropagation();
    };
    document.addEventListener('keydown', S.taste, true);
    zeigen(0);
    if (!S.knoten) {
      try { const d = await WK.schaubild.laden('hitze_ablauf'); S.knoten = new Map(d.knoten.map(k => [k.id, k])); }
      catch (e) { console.warn('Statistik-Tour', e); }
      if (S.aktiv && S.i > 0) zeigen(S.i);
    }
  }
  const n = () => STATIONEN.length + 2;
  function weiter() { if (S.i >= n() - 1) beenden(); else zeigen(S.i + 1); }
  function zurueck() { if (S.i > 0) zeigen(S.i - 1); }

  function zeigen(i) {
    S.i = i; const k = S.karte; k.innerHTML = '';
    k.appendChild(U.el('div', { class: 'tour-kopf' },
      U.el('span', { class: 'klein' }, i === 0 || i === n() - 1 ? 'Statistik in fünf Minuten' : `Statistik in fünf Minuten · Station ${i} von ${STATIONEN.length}`),
      U.el('button', { class: 'tour-zu', title: 'Tour beenden (Esc)', onclick: () => beenden() }, '✕')));
    const body = U.el('div', { class: 'tour-text' });
    if (i === 0) {
      k.appendChild(U.el('h3', {}, 'Statistik in fünf Minuten'));
      body.append(
        U.el('p', {}, 'Die Hitzeanalyse wurde mit einer statistischen Zusatzauswertung abgesichert, den Schritten 33 bis 42 im Arbeitsablauf. Sie ist nicht in die abgegebene Arbeit eingegangen und rechnet auf denselben Daten.'),
        U.el('p', {}, `Diese Tour zeigt in ${STATIONEN.length} Stationen, was die wichtigsten Verfahren tun. Jedes Bild rechnet mit erfundenen Zahlen und lässt sich mit Reglern und Knöpfen verändern. Darunter steht, was die Zusatzauswertung auf den Daten der Arbeit gefunden hat.`),
        U.el('p', { class: 'klein' }, 'Weiter mit den Knöpfen oder den Pfeiltasten, Esc beendet die Tour.'));
    } else if (i === n() - 1) {
      k.appendChild(U.el('h3', {}, 'Fertig'));
      body.append(
        U.el('p', {}, verlinkt('Das waren sechs Verfahren der Zusatzauswertung. Auch partielle Korrelation, Kendall’s W und die Fehlermaße haben ein Erklärbild, im Glossar und unter ihrem Diagramm im Arbeitsablauf.')),
        U.el('p', {}, U.el('button', { type: 'button', class: 'aktiv', onclick: () => zumSchritt('a33') }, '▸ Zum Arbeitsablauf, Schritt 33')));
    } else {
      const st = STATIONEN[i - 1];
      k.appendChild(U.el('h3', {}, st.titel));
      body.appendChild(WK.schaubild.erzeugen({ typ: 'erklaer', modus: st.modus }, {}));
      const a = auszug(st.schritt, st.saetze);
      const daten = U.el('div', { class: 'stat-tour-daten' }, U.el('p', { class: 'stat-tour-marke' }, `Auf den Daten der Arbeit, Schritt ${st.schritt.slice(1)}`));
      if (a.saetze.length) daten.appendChild(U.el('p', {}, verlinkt(a.saetze.join(' '))));
      else if (!S.knoten) daten.appendChild(U.el('p', { class: 'klein' }, 'Lade den Text des Schritts …'));
      if (a.einordnung) daten.appendChild(U.el('p', {}, U.el('strong', {}, 'Einordnung. '), verlinkt(a.einordnung)));
      daten.appendChild(U.el('p', {}, U.el('button', { type: 'button', onclick: () => zumSchritt(st.schritt) }, `▸ Schritt ${st.schritt.slice(1)} mit dem echten Diagramm öffnen`)));
      body.appendChild(daten);
    }
    k.appendChild(body);
    const punkte = U.el('div', { class: 'tour-punkte' }, ...Array.from({ length: n() }, (_, j) => U.el('span', { class: j === i ? 'an' : '' })));
    k.appendChild(U.el('div', { class: 'tour-fuss' },
      i === 0 ? U.el('button', { onclick: () => beenden() }, 'Schließen') : U.el('button', { onclick: zurueck }, '‹ Zurück'),
      punkte,
      U.el('button', { class: 'aktiv', onclick: weiter }, i === 0 ? 'Los geht’s ›' : i === n() - 1 ? 'Fertig' : 'Weiter ›')));
    k.scrollTop = 0;
  }
  function beenden() {
    if (!S.aktiv) return;
    S.aktiv = false;
    document.removeEventListener('keydown', S.taste, true);
    for (const e of [S.sperre, S.karte]) if (e && e.parentNode) e.parentNode.removeChild(e);
  }
  return { start, beenden, weiter, zurueck, get aktiv() { return S.aktiv; }, get station() { return S.i; } };
})();
