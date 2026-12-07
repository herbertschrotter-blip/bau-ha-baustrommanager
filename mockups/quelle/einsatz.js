// Vorschlag Etappe L1 „Einsatz: Inventarnummer, Abziehen, Umziehen“ (docs/bauplan-einsatz.md) auf der echten Seite (glas.html).
// Nur Entwurf. Baut mockups/einsatz.html: node mockups/quelle/einsatz.js   ·   Bilder: --bilder <ordner>
//
// Herbert 06.12.2026: Container wandern von Baustelle zu Baustelle; ein gelöschter Container fehlte in Auswertung und
// Abrechnung. Gezeigt wird:
//   Inventar      Container mit Inventarnummer (C-NNN), Rolle und Baustelle des laufenden Einsatzes; „Abgezogen“ mit Datum
//   Container     Einsatz, Geräte mit eigener Nummer (P-/T-/K-NNN), Geschichte je Einsatz mit kWh und €
//   Abziehen      Zeitpunkt, Geräte mit dem Container oder bleiben, was passiert; nichts wird gelöscht
//   Anmelden      Container aus dem Inventar (im Lager, abgezogen, auf anderer Baustelle → Umziehen) oder neu, Rolle
//   Umziehen      Abziehen hier + Anmelden dort in einem Schritt
//   Auswertung    Rangliste und Abrechnung mit dem abgezogenen Container (Verbrauch bis zum Abziehen)
//   In HA gelöscht  Hinweis, wenn ein Container am BSM vorbei gelöscht wurde
//   Umstellung    Container für Container: Vorschau alt → neu, umstellen, rückgängig; abgezogener Container wird nachgetragen
// Herbert 07.12.2026: Heizkörper bekommen eine eigene Nummer (H-NNN, Aufkleber), wandern unabhängig vom Plug:
//   Heizkörper    Bauart, Leistung, an welchem Plug, Geschichte; an anderen Plug stecken / ins Lager
//   Tauschen      am Plug einen anderen Heizkörper anstecken (aus dem Lager oder von einem anderen Plug)
// DATEN: Beispiel im Mockup (Inventar, Einsätze, kWh); gebaut kommen sie von der Integration (baustelle/inventar, auswertung).
const rahmen = require('./rahmen');

/* Läuft nur im Browser (als Text eingesetzt, Node führt es nie aus) */
function browser(R) {
  const { html, nothing } = R;
  const G = window.EI = { form: {}, filter: 'hier' };
  const neu = () => R.neuAlle();
  const de = (x, n = 0) => Number(x).toLocaleString('de-AT', { minimumFractionDigits: n, maximumFractionDigits: n });
  const ROLLEN = [['POL', 'Polier'], ['MAN', 'Mannschaft'], ['MAG', 'Magazin'], ['SAN', 'Sanitär'], ['LAG', 'Lager'], ['BES', 'Besprechung']];
  const rolle = k => (ROLLEN.find(r => r[0] === k) || [k, k])[1];
  const BS = { dobl: 'ÖWG Dobl Zwaring', kalsdorf: 'Reihenhäuser Kalsdorf', lieboch: 'Wohnanlage Lieboch', wundschuh: 'Volksschule Wundschuh' };
  // Beispiel-Inventar: Container mit Einsätzen (neuester zuletzt), Geräte mit eigener Nummer
  const C = [
    { nr: 'C-001', alt: 'Poliercontainer', bid: 'polier', geraete: [['P-001', 'Plug', 'Shelly Plug S Gen3', 'H-001'], ['P-002', 'Plug', 'Shelly Plug S Gen3', 'H-002'], ['T-001', 'Temperaturfühler', 'BLU H&T'], ['K-001', 'Türkontakt', 'BLU Door/Window']],
      einsaetze: [{ bs: 'lieboch', rolle: 'POL', von: '12.02.2026', bis: '28.07.2026', kwh: 1840, eur: 386.4 }, { bs: 'dobl', rolle: 'POL', von: '01.10.2026', kwh: 1098, eur: 223.2 }] },
    { nr: 'C-002', alt: 'Mannschaft', bid: 'mannschaft', geraete: [['P-004', 'Plug', 'Shelly Plug S Gen3', 'H-004'], ['T-002', 'Temperaturfühler', 'BLU H&T'], ['K-002', 'Türkontakt', 'BLU Door/Window']],
      einsaetze: [{ bs: 'kalsdorf', rolle: 'MAN', von: '03.03.2026', bis: '14.09.2026', kwh: 912, eur: 191.5 }, { bs: 'dobl', rolle: 'MAN', von: '01.10.2026', kwh: 575, eur: 116.8 }] },
    { nr: 'C-003', alt: 'Magazin', bid: 'magazin', geraete: [['P-005', 'Plug', 'Shelly Plug S Gen3', 'H-005'], ['T-003', 'Temperaturfühler', 'BLU H&T']],
      einsaetze: [{ bs: 'dobl', rolle: 'MAG', von: '01.10.2026', kwh: 434, eur: 88.1 }] },
    { nr: 'C-007', alt: 'Mannschaft 2', abgezogen: true, geraete: [['P-009', 'Plug', 'Shelly Plug S Gen3', 'H-009'], ['T-006', 'Temperaturfühler', 'BLU H&T'], ['K-005', 'Türkontakt', 'BLU Door/Window']],
      einsaetze: [{ bs: 'dobl', rolle: 'MAN', von: '01.10.2026', bis: '30.11.2026 07:15', kwh: 257, eur: 52.2, grund: 'abgezogen' }] },
    { nr: 'C-005', alt: 'Polier Kalsdorf', bid: 'k-polier', geraete: [['P-006', 'Plug', 'Shelly Plug S Gen3', 'H-006'], ['T-004', 'Temperaturfühler', 'BLU H&T']],
      einsaetze: [{ bs: 'kalsdorf', rolle: 'POL', von: '14.09.2026', kwh: 690, eur: 141.0 }] },
    { nr: 'C-009', alt: '–', lager: true, geraete: [['P-011', 'Plug', 'Shelly Plug S Gen3', null]],
      einsaetze: [{ bs: 'wundschuh', rolle: 'SAN', von: '05.01.2026', bis: '20.06.2026', kwh: 520, eur: 109.2 }] },
  ];
  // Heizkörper: eigene Nummer, Bauart, Leistung; steckt an einem Plug oder liegt im Lager
  const H = {
    'H-001': ['Ölradiator', '2,0 kW', [['P-001', 'C-001', 'lieboch', '12.02.2026', '28.07.2026', 1840], ['P-001', 'C-001', 'dobl', '01.10.2026', null, 1098]]],
    'H-002': ['Ölradiator', '1,2 kW', [['P-002', 'C-001', 'dobl', '01.10.2026', null, 0]]],
    'H-004': ['Konvektor', '2,0 kW', [['P-007', 'C-004', 'kalsdorf', '03.03.2026', '14.09.2026', 640], ['P-004', 'C-002', 'dobl', '01.10.2026', null, 575]]],
    'H-005': ['Konvektor', '2,0 kW', [['P-005', 'C-003', 'dobl', '01.10.2026', null, 434]]],
    'H-006': ['Ölradiator', '2,0 kW', [['P-006', 'C-005', 'kalsdorf', '14.09.2026', null, 690]]],
    'H-009': ['Konvektor', '2,0 kW', [['P-009', 'C-007', 'dobl', '01.10.2026', '30.11.2026 07:15', 257]]],
    'H-014': ['Konvektor', '2,0 kW', [['P-011', 'C-009', 'wundschuh', '05.01.2026', '20.06.2026', 520]]],
    'H-015': ['Ölradiator', '2,0 kW', []],
  };
  const hkText = h => h ? `${H[h][0]} ${H[h][1]}` : 'kein Heizkörper';
  const hkLager = () => ['H-014', 'H-015'];   // H-009 ist mit C-007 abgezogen, nicht im Lager
  const plugVon = h => { const x = (H[h] || [, , []])[2].find(y => !y[4]); return x ? x[0] : null; };
  const lauf = c => c.einsaetze.find(e => !e.bis);
  const finde = nr => C.find(c => c.nr === nr);
  const hier = p => C.filter(c => { const e = lauf(c); return e && e.bs === 'dobl'; });
  const ab = () => C.filter(c => c.abgezogen);
  const knopf = (t, fn, art = '') => html`<button class="knopf ${art}" @click=${fn}>${t}</button>`;
  const hkLink = (p, h) => h ? html`<button class="cs-link ei-nr ei-hk" @click=${ev => { ev.stopPropagation(); auf(p, 'ei-hk', { h }); }}>${h}</button> <span class="leise">${hkText(h)}</span>` : html`<span class="leise">kein Heizkörper</span>`;
  const geraetTitel = (p, g) => g[1] === 'Plug' ? html`<b class="ei-nr">${g[0]}</b> <span>Plug</span> <span class="leise">→</span> ${hkLink(p, g[3])}` : html`<b class="ei-nr">${g[0]}</b> <span>${g[1]}</span>`;
  const GRIFF = html`<div class="griff"></div>`;
  const auf = (p, art, x = {}) => R.auf(p, { art, ...x, zurueck: p.s.sheet && String(p.s.sheet.art).startsWith('ei-') ? p.s.sheet : null });

  /* ---------- Einstellungen › 📦 Inventar & Einsätze ---------- */
  const zeileC = (p, c) => { const e = lauf(c), z = c.einsaetze[c.einsaetze.length - 1];
    return html`<button class="zeile ei-c" @click=${() => auf(p, 'ei-container', { nr: c.nr })}><div class="ei-t"><b class="ei-nr">${c.nr}</b> <span>${e ? rolle(e.rolle) : c.abgezogen ? rolle(z.rolle) : 'im Lager'}</span>
        <div class="leise">${e ? `${BS[e.bs]} · seit ${e.von}` : c.abgezogen ? html`<span class="amber-t">abgezogen ${z.bis}</span> · ${BS[z.bs]}` : `zuletzt ${BS[z.bs]} bis ${z.bis}`}</div></div>
      <span class="leise ei-z">${c.geraete.length} Geräte</span><span class="chev">›</span></button>`; };
  const inventar = p => {
    const F = [['hier', 'Diese Baustelle', hier(p)], ['alle', 'Alle Container', C.filter(c => !c.lager || true)], ['lager', 'Im Lager', C.filter(c => c.lager)]];
    const f = F.find(x => x[0] === G.filter) || F[0];
    return html`<div class="seg glas-panel">${F.map(([k, t, L]) => html`<button class=${G.filter === k ? 'on' : ''} @click=${() => { G.filter = k; neu(); }}>${t} <span class="leise">${L.length}</span></button>`)}</div>
      <div class="glas-panel liste"><div class="gruppe">${f[1]} · ${f[2].length}</div>${f[2].map(c => zeileC(p, c))}
        ${G.filter === 'hier' ? html`<button class="zeile nur-admin" @click=${() => auf(p, 'ei-anmelden')}><span class="blau">+ Container anmelden</span><span class="leise">aus dem Inventar oder neu</span></button>` : nothing}</div>
      ${G.filter === 'hier' ? html`<div class="glas-panel liste"><div class="gruppe">Abgezogen · zählen bis zum Abziehen weiter</div>${ab().map(c => zeileC(p, c))}</div>` : nothing}
      <div class="leise p-fuss">Der Name ist die Inventarnummer und bleibt für immer – auch am Shelly, in Home Assistant und auf dem Aufkleber. Wo ein Container steht und wofür, steht im Einsatz.</div>`;
  };
  R.gruppe({ k: 'ei-inventar', ic: '📦', t: 'Inventar & Einsätze', marke: true, nach: 'geraete', kurz: p => `${hier(p).length} hier · ${ab().length} abgezogen · ${C.length} gesamt`, inhalt: inventar });

  /* ---------- Container ---------- */
  R.einblendung('ei-container', (p, s) => {
    const c = finde(s.nr), e = lauf(c), z = c.einsaetze[c.einsaetze.length - 1], sum = c.einsaetze.reduce((a, x) => a + x.kwh, 0);
    return html`${GRIFF}<div class="block-kopf"><h3 class="ei-nr ei-gross">${c.nr}</h3>${R.marke}</div>
      <div class="leise ei-unter">${e ? `${rolle(e.rolle)} · ${BS[e.bs]}` : c.abgezogen ? `abgezogen ${z.bis} · zuletzt ${BS[z.bs]}` : 'im Lager'} · eigener Container</div>
      <div class="glas-panel liste"><div class="gruppe">Einsatz</div>${e ? html`<div class="zeile"><span>Baustelle</span><b>${BS[e.bs]}</b></div><div class="zeile"><span>Rolle</span><span>${rolle(e.rolle)} <button class="cs-link nur-admin" @click=${() => auf(p, 'ei-rolle', { nr: c.nr })}>ändern ›</button></span></div><div class="zeile"><span>seit</span><span class="leise">${e.von}</span></div>`
        : html`<div class="zeile"><span class="leise">kein laufender Einsatz</span></div>`}</div>
      <div class="glas-panel liste"><div class="gruppe">Geräte · ${c.geraete.length}</div>${c.geraete.map(g => html`<div class="zeile"><div>${geraetTitel(p, g)}<div class="leise">${g[2]}</div></div>${g[1] === 'Plug' ? html`<button class="cs-link nur-admin" @click=${() => auf(p, 'ei-tausch', { nr: c.nr, plug: g[0] })}>Heizkörper tauschen ›</button>` : html`<button class="cs-link nur-admin">umstecken ›</button>`}</div>`)}</div>
      <div class="glas-panel liste"><div class="gruppe">Geschichte · ${de(sum)} kWh gesamt</div>${c.einsaetze.slice().reverse().map(x => html`<div class="zeile ei-ges"><div><b>${BS[x.bs]}</b> · ${rolle(x.rolle)}<div class="leise">${x.bis ? `${x.von} – ${x.bis}` : `seit ${x.von}`}${x.grund ? ` · ${x.grund}` : ''}</div></div><span class="ei-zahl"><b>${de(x.kwh)} kWh</b><span class="leise">${de(x.eur, 2)} €</span></span></div>`)}</div>
      ${e ? html`${knopf('Abziehen …', () => auf(p, 'ei-abziehen', { nr: c.nr }), 'nur-admin')}${knopf('Auf andere Baustelle umziehen …', () => auf(p, 'ei-umziehen', { nr: c.nr }), 'nur-admin')}`
        : html`${knopf('Hier anmelden …', () => auf(p, 'ei-anmelden', { nr: c.nr }), 'amber nur-admin')}`}
      ${knopf('Schließen', () => p.schliessen(), 'leise-k')}`; });

  /* ---------- Abziehen ---------- */
  R.einblendung('ei-abziehen', (p, s) => {
    const c = finde(s.nr), e = lauf(c), f = G.form, jetzt = f.wann !== 'datum';
    f.mit = f.mit || {};
    return html`${GRIFF}<h3>${c.nr} abziehen</h3><div class="leise ei-unter">${rolle(e.rolle)} · verlässt ${BS[e.bs]}</div>
      <div class="feld">Wann<div class="seg klein">${[['jetzt', 'Jetzt'], ['datum', 'Datum und Uhrzeit']].map(([k, t]) => html`<button class=${(f.wann || 'jetzt') === k ? 'on' : ''} @click=${() => { f.wann = k; neu(); }}>${t}</button>`)}</div>
        ${jetzt ? nothing : html`<input type="datetime-local" class="ei-dt" value="2026-11-30T07:15"><div class="leise">Vorschlag: letzter Verbrauch der Geräte (30.11. 07:15)</div>`}</div>
      <div class="glas-panel liste"><div class="gruppe">Geräte</div>${c.geraete.map(g => { const n = g[0], mit = f.mit[n] !== false;
        return html`<div class="zeile ei-gz"><div>${geraetTitel(p, g)}</div><div class="seg klein ei-mini">${[[true, 'mit dem Container'], [false, 'bleibt hier']].map(([w, tt]) => html`<button class=${mit === w ? 'on' : ''} @click=${() => { f.mit[n] = w; neu(); }}>${tt}</button>`)}</div></div>`; })}</div>
      <div class="glas-panel liste ei-was"><div class="gruppe">Was passiert</div>
        <div class="zeile"><span>✓ Verbrauch bis zum Abziehen bleibt in Auswertung, Rangliste und Abrechnung</span></div>
        <div class="zeile"><span>✓ Der Container wird hier nicht mehr geregelt; Notprogramm in seinen Plugs wird entfernt</span></div>
        <div class="zeile"><span>✓ Geräte „mit dem Container“ reisen mit, die anderen bleiben frei für diese Baustelle; ein Heizkörper geht mit seinem Plug</span></div>
        <div class="zeile"><span>✓ Nichts wird gelöscht – Namen, Statistik und Geschichte bleiben</span></div></div>
      ${knopf(`${c.nr} abziehen`, () => p.schliessen(), 'rot nur-admin')}${knopf('Abbrechen', () => p.schliessen(), 'leise-k')}`; });

  /* ---------- Anmelden ---------- */
  R.einblendung('ei-anmelden', (p, s) => {
    const f = G.form, wahl = f.wahl || s.nr || null, c = wahl && wahl !== 'neu' ? finde(wahl) : null;
    const gruppe = (t, L, info) => L.length ? html`<div class="gruppe">${t}</div>${L.map(x => html`<button class="zeile" @click=${() => { f.wahl = x.nr; f.rolle = (x.einsaetze[x.einsaetze.length - 1] || {}).rolle; neu(); }}><div><b class="ei-nr">${x.nr}</b> <span class="leise">${info(x)}</span></div><span class=${wahl === x.nr ? 'blau' : 'leise'}>${wahl === x.nr ? '✓' : '○'}</span></button>`)}` : nothing;
    const woanders = C.filter(x => { const e = lauf(x); return e && e.bs !== 'dobl'; });
    return html`${GRIFF}<h3>Container anmelden</h3><div class="leise ei-unter">auf ${BS.dobl}</div>
      <div class="glas-panel liste">
        ${gruppe('Im Lager', C.filter(x => x.lager), x => `zuletzt ${BS[x.einsaetze[x.einsaetze.length - 1].bs]}`)}
        ${gruppe('Abgezogen', ab(), x => `abgezogen ${x.einsaetze[x.einsaetze.length - 1].bis}`)}
        ${woanders.length ? html`<div class="gruppe">Auf einer anderen Baustelle</div>${woanders.map(x => html`<button class="zeile" @click=${() => auf(p, 'ei-umziehen', { nr: x.nr, her: true })}><div><b class="ei-nr">${x.nr}</b> <span class="leise">${rolle(lauf(x).rolle)} · ${BS[lauf(x).bs]}</span></div><span class="leise">umziehen ›</span></button>`)}` : nothing}
        <div class="gruppe">Neu</div><button class="zeile" @click=${() => { f.wahl = 'neu'; neu(); }}><div><b class="ei-nr">C-012</b> <span class="leise">nächste freie Nummer für die ganze Firma</span></div><span class=${wahl === 'neu' ? 'blau' : 'leise'}>${wahl === 'neu' ? '✓' : '○'}</span></button></div>
      ${wahl ? html`<div class="feld">Rolle auf dieser Baustelle<div class="ei-rollen">${ROLLEN.map(([k, t]) => html`<button class="ei-rolle ${f.rolle === k ? 'on' : ''}" @click=${() => { f.rolle = k; neu(); }}>${t}</button>`)}</div></div>
        ${c ? html`<div class="glas-panel liste"><div class="gruppe">Geräte, die mitkommen</div>${c.geraete.map(g => html`<div class="zeile"><span>${geraetTitel(p, g)}</span><span class="gruen-t">✓</span></div>`)}<button class="zeile"><span class="blau">+ Gerät zuordnen</span></button></div>` : nothing}
        <div class="leise ei-p">Die Automatik startet für den neuen Container aus – einschalten, wenn Fühler und Plugs passen.</div>
        ${knopf(`${wahl === 'neu' ? 'C-012' : wahl} als ${rolle(f.rolle || 'MAN')} anmelden`, () => p.schliessen(), 'amber nur-admin')}` : nothing}
      ${knopf('Abbrechen', () => p.schliessen(), 'leise-k')}`; });

  /* ---------- Umziehen ---------- */
  R.einblendung('ei-umziehen', (p, s) => {
    const c = finde(s.nr), e = lauf(c), f = G.form, nach = s.her ? 'dobl' : (f.nach || 'kalsdorf');
    return html`${GRIFF}<h3>${c.nr} umziehen</h3>
      <div class="glas-panel liste ei-weg"><div class="zeile"><span class="leise">von</span><b>${BS[e.bs]}</b><span class="leise">${rolle(e.rolle)}</span></div>
        <div class="zeile"><span class="leise">nach</span>${s.her ? html`<b>${BS.dobl}</b>` : html`<select @change=${ev => { f.nach = ev.target.value; neu(); }}>${Object.entries(BS).filter(([k]) => k !== e.bs).map(([k, t]) => html`<option value=${k} ?selected=${k === nach}>${t}</option>`)}</select>`}
          <span class="leise">als</span></div>
        <div class="ei-rollen">${ROLLEN.map(([k, t]) => html`<button class="ei-rolle ${(f.rolle || e.rolle) === k ? 'on' : ''}" @click=${() => { f.rolle = k; neu(); }}>${t}</button>`)}</div></div>
      <div class="feld">Wann<div class="seg klein">${[['jetzt', 'Jetzt'], ['datum', 'Datum und Uhrzeit']].map(([k, t]) => html`<button class=${(f.wann || 'jetzt') === k ? 'on' : ''} @click=${() => { f.wann = k; neu(); }}>${t}</button>`)}</div></div>
      <div class="glas-panel liste"><div class="gruppe">Geräte · reisen mit</div>${c.geraete.map(g => html`<div class="zeile"><span>${geraetTitel(p, g)}</span><span class="gruen-t">✓</span></div>`)}</div>
      <div class="leise ei-p">Ein Schritt: der Einsatz auf ${BS[e.bs]} endet, der auf ${BS[nach]} beginnt. Bis dahin zählt der Verbrauch bei ${BS[e.bs]}, danach bei ${BS[nach]}.</div>
      ${knopf(`${c.nr} nach ${BS[nach]} umziehen`, () => p.schliessen(), 'amber nur-admin')}${knopf('Abbrechen', () => p.schliessen(), 'leise-k')}`; });

  /* ---------- Heizkörper ---------- */
  R.einblendung('ei-hk', (p, s) => {
    const h = s.h, [art, kw, ges] = H[h], an = ges.find(x => !x[4]), sum = ges.reduce((a, x) => a + x[5], 0);
    return html`${GRIFF}<div class="block-kopf"><h3 class="ei-nr ei-gross">${h}</h3>${R.marke}</div>
      <div class="leise ei-unter">Heizkörper · ${art} ${kw}</div>
      <div class="glas-panel liste"><div class="gruppe">Heizkörper</div>
        <div class="zeile"><span>Bauart</span><b>${art}</b></div><div class="zeile"><span>Leistung (Typenschild)</span><b>${kw}</b></div>
        <div class="zeile"><span>Steckt an</span>${an ? html`<span><b class="ei-nr">${an[0]}</b> · <b class="ei-nr">${an[1]}</b> · ${BS[an[2]]}</span>` : html`<span class="amber-t">im Lager</span>`}</div></div>
      <div class="glas-panel liste"><div class="gruppe">Geschichte · ${de(sum)} kWh gesamt</div>${ges.length ? ges.slice().reverse().map(x => html`<div class="zeile ei-ges"><div><b class="ei-nr">${x[0]}</b> · <b class="ei-nr">${x[1]}</b> · ${BS[x[2]]}<div class="leise">${x[4] ? `${x[3]} – ${x[4]}` : `seit ${x[3]}`}</div></div><span class="ei-zahl"><b>${de(x[5])} kWh</b></span></div>`) : html`<div class="zeile"><span class="leise">noch nie im Einsatz</span></div>`}</div>
      <div class="leise ei-p">Gemessen wird am Plug: der Verbrauch zählt für den Heizkörper, solange er an diesem Plug steckt. Bauart und Leistung kommen vom Heizkörper – nach einem Tausch rechnet die Integration mit dem neuen.</div>
      ${an ? html`${knopf('An anderen Plug stecken …', () => auf(p, 'ei-tausch', { hk: h }), 'nur-admin')}${knopf('Abstecken – ins Lager', () => p.schliessen(), 'nur-admin')}` : html`${knopf('An einem Plug anstecken …', () => auf(p, 'ei-tausch', { hk: h }), 'amber nur-admin')}`}
      ${knopf('Schließen', () => p.schliessen(), 'leise-k')}`; });

  /* ---------- Heizkörper tauschen / umstecken ---------- */
  R.einblendung('ei-tausch', (p, s) => {
    const f = G.form, plugs = hier(p).flatMap(c => c.geraete.filter(g => g[1] === 'Plug').map(g => [g[0], c.nr, g[3]]));
    if (s.plug) {   // am Plug einen anderen Heizkörper anstecken
      const jetzt = plugs.find(x => x[0] === s.plug), wahl = f.hk || null;
      const andere = plugs.filter(x => x[0] !== s.plug && x[2]);
      const zeile = (h, info) => html`<button class="zeile" @click=${() => { f.hk = h; neu(); }}><div><b class="ei-nr">${h}</b> <span class="leise">${hkText(h)} · ${info}</span></div><span class=${wahl === h ? 'blau' : 'leise'}>${wahl === h ? '✓' : '○'}</span></button>`;
      return html`${GRIFF}<h3>Heizkörper an <span class="ei-nr">${s.plug}</span> tauschen</h3><div class="leise ei-unter">${jetzt[1]} · jetzt ${jetzt[2] ? html`<b class="ei-nr">${jetzt[2]}</b> ${hkText(jetzt[2])}` : 'kein Heizkörper'}</div>
        <div class="glas-panel liste"><div class="gruppe">Im Lager</div>${hkLager().map(h => zeile(h, 'im Lager'))}
          <div class="gruppe">An einem anderen Plug dieser Baustelle</div>${andere.map(x => zeile(x[2], `an ${x[0]} · ${x[1]}`))}
          <div class="gruppe">Neu</div><button class="zeile" @click=${() => { f.hk = 'neu'; neu(); }}><div><b class="ei-nr">H-016</b> <span class="leise">neuer Heizkörper · nächste freie Nummer · Bauart und Leistung angeben</span></div><span class=${wahl === 'neu' ? 'blau' : 'leise'}>${wahl === 'neu' ? '✓' : '○'}</span></button></div>
        <div class="feld">Wann<div class="seg klein">${[['jetzt', 'Jetzt'], ['datum', 'Datum und Uhrzeit']].map(([k, t]) => html`<button class=${(f.wann || 'jetzt') === k ? 'on' : ''} @click=${() => { f.wann = k; neu(); }}>${t}</button>`)}</div></div>
        ${wahl ? html`<div class="glas-panel liste ei-was"><div class="gruppe">Was passiert</div>
          ${jetzt[2] ? html`<div class="zeile"><span>✓ <b class="ei-nr">${jetzt[2]}</b> kommt ins Lager; sein Verbrauch bis jetzt bleibt bei ihm</span></div>` : nothing}
          <div class="zeile"><span>✓ <b class="ei-nr">${wahl === 'neu' ? 'H-016' : wahl}</b> zählt ab jetzt an ${s.plug}${wahl !== 'neu' && plugVon(wahl) ? ` (an ${plugVon(wahl)} endet er)` : ''}</span></div>
          <div class="zeile"><span>✓ Name, Entity-IDs und Statistik des Plugs bleiben gleich</span></div></div>
          ${knopf(`${wahl === 'neu' ? 'H-016' : wahl} an ${s.plug} anstecken`, () => p.schliessen(), 'amber nur-admin')}` : nothing}
        ${knopf('Abbrechen', () => p.schliessen(), 'leise-k')}`;
    }
    const h = s.hk, wahl = f.plug || null;   // Heizkörper an anderen Plug
    return html`${GRIFF}<h3><span class="ei-nr">${h}</span> umstecken</h3><div class="leise ei-unter">${hkText(h)} · jetzt ${plugVon(h) ? `an ${plugVon(h)}` : 'im Lager'}</div>
      <div class="glas-panel liste"><div class="gruppe">Plugs auf dieser Baustelle</div>${plugs.filter(x => x[0] !== plugVon(h)).map(x => html`<button class="zeile" @click=${() => { f.plug = x[0]; neu(); }}><div><b class="ei-nr">${x[0]}</b> <span class="leise">${x[1]} · ${x[2] ? `jetzt ${x[2]} – kommt ins Lager` : 'frei'}</span></div><span class=${wahl === x[0] ? 'blau' : 'leise'}>${wahl === x[0] ? '✓' : '○'}</span></button>`)}</div>
      ${wahl ? knopf(`${h} an ${wahl} anstecken`, () => p.schliessen(), 'amber nur-admin') : nothing}${knopf('Abbrechen', () => p.schliessen(), 'leise-k')}`; });

  /* ---------- Rolle ändern ---------- */
  R.einblendung('ei-rolle', (p, s) => {
    const c = finde(s.nr), e = lauf(c), f = G.form;
    return html`${GRIFF}<h3>${c.nr} – Rolle ändern</h3><div class="leise ei-unter">auf ${BS[e.bs]} · bisher ${rolle(e.rolle)}</div>
      <div class="ei-rollen">${ROLLEN.map(([k, t]) => html`<button class="ei-rolle ${(f.rolle || e.rolle) === k ? 'on' : ''}" @click=${() => { f.rolle = k; neu(); }}>${t}</button>`)}</div>
      <div class="leise ei-p">Gilt ab jetzt; bis jetzt bleibt ${rolle(e.rolle)} in der Geschichte und in der Abrechnung. Der Name ${c.nr} ändert sich nicht.</div>
      ${knopf('Übernehmen', () => p.schliessen(), 'amber nur-admin')}${knopf('Abbrechen', () => p.schliessen(), 'leise-k')}`; });

  /* ---------- In HA gelöscht ---------- */
  R.einblendung('ei-geloescht', p => html`${GRIFF}<h3>⚠ Container in Home Assistant gelöscht</h3>
    <div class="glas-panel liste"><div class="zeile"><div><b class="ei-nr">C-007</b> · Mannschaft<div class="leise">Der Bereich wurde in Home Assistant entfernt, nicht über „Abziehen“.</div></div></div>
      <div class="zeile"><span>Als abgezogen eingetragen</span><b>30.11.2026 07:15</b></div><div class="zeile"><span class="leise">= letzter Verbrauch seiner Geräte · Verbrauch bis dahin zählt in Auswertung und Abrechnung</span></div></div>
    <label class="feld">Zeitpunkt korrigieren<input type="datetime-local" class="ei-dt" value="2026-11-30T07:15"></label>
    ${knopf('Passt so', () => p.schliessen(), 'amber')}${knopf('Später', () => p.schliessen(), 'leise-k')}`);

  /* ---------- Umstellung (Bestand) – Container für Container ---------- */
  const UM = {
    'C-001': ['Poliercontainer', 'umgestellt', [['Container', 'Poliercontainer', 'C-001'], ['Plug', 'switch.001_01_c_plug_pol', 'switch.p_001'], ['Heizkörper', '001-01_C_HZ_POL_Radiator01', 'H-001 · Aufkleber'], ['Plug', 'switch.001_02_c_plug_pol', 'switch.p_002'], ['Heizkörper', '001-02_C_HZ_POL_Radiator02', 'H-002 · Aufkleber'], ['Fühler', 'sensor.001_c_temp_pol_temperatur', 'sensor.t_001_temperatur'], ['Kontakt', 'binary_sensor.001_c_tuer_pol', 'binary_sensor.k_001_tuer']]],
    'C-002': ['Mannschaft', 'offen', [['Container', 'Mannschaft', 'C-002'], ['Plug', 'switch.002_01_c_plug_man', 'switch.p_004'], ['Heizkörper', '002-01_C_HZ_MAN_Konvektor01', 'H-004 · Aufkleber'], ['Fühler', 'sensor.002_c_temp_man_temperatur', 'sensor.t_002_temperatur'], ['Fühler', 'sensor.002_c_temp_man_feuchte', 'sensor.t_002_feuchte'], ['Kontakt', 'binary_sensor.002_c_tuer_man', 'binary_sensor.k_002_tuer']]],
    'C-003': ['Magazin', 'offen', [['Container', 'Magazin', 'C-003'], ['Plug', 'switch.003_01_c_plug_mag', 'switch.p_005'], ['Heizkörper', '003-01_C_HZ_MAG_Konvektor01', 'H-005 · Aufkleber'], ['Fühler', 'sensor.003_c_temp_mag_temperatur', 'sensor.t_003_temperatur']]],
  };
  R.einblendung('ei-umstellung', (p, s) => { const nr = s.nr || 'C-002', [alt, st, L] = UM[nr], fertig = Object.values(UM).filter(x => x[1] === 'umgestellt').length;
    return html`${GRIFF}<h3>Auf Inventarnummern umstellen</h3><div class="leise ei-unter">${BS.dobl} · Container für Container · ${fertig} von ${Object.keys(UM).length} umgestellt</div>
    <div class="glas-panel liste"><div class="gruppe">Container</div>${Object.entries(UM).map(([k, [a, z]]) => html`<button class="zeile ${k === nr ? 'ei-sel' : ''}" @click=${() => { s.nr = k; neu(); }}><div><b class="ei-nr">${k}</b> <span class="leise">bisher „${a}“</span></div>${z === 'umgestellt' ? html`<span class="gruen-t">✓ umgestellt</span>` : html`<span class="amber-t">offen ›</span>`}</button>`)}
      <div class="zeile"><div><b class="ei-nr">C-007</b> · Mannschaft 2<div class="leise">in Home Assistant gelöscht · nachgetragen: Einsatz bis 30.11.2026 07:15 · 257 kWh</div></div><span class="gruen-t">✓ erledigt</span></div></div>
    <div class="glas-panel liste ei-tab"><div class="gruppe"><span class="ei-nr">${nr}</span> · Namen und Entity-IDs · Statistik zieht Home Assistant mit</div>
      <div class="ei-tz ei-tk"><span>Was</span><span>Alt</span><span>Neu</span></div>${L.map(([w, a, n]) => html`<div class="ei-tz"><span class="leise">${w}</span><span class=${st === 'umgestellt' ? 'leise' : 'ei-alt'}>${a}</span><span class="ei-nr">${n}</span></div>`)}</div>
    ${st === 'umgestellt' ? html`<div class="leise ei-p">Umgestellt am 07.12.2026 09:40. Rückgängig stellt Namen und Entity-IDs dieses Containers zurück; Heizkörper-Nummern bleiben im Inventar.</div>
        ${knopf(`${nr} rückgängig machen`, () => p.schliessen(), 'nur-admin')}`
      : html`<div class="leise ei-p">Nur dieser Container wird umgestellt; die anderen laufen unverändert weiter. Heizkörper bekommen eine neue Nummer – Aufkleber danach drucken. Eigene Automationen mit alten Entity-IDs: keine gefunden. Vor der ersten Umstellung wird eine Sicherung angestoßen.</div>
        ${knopf(`${nr} umstellen`, () => p.schliessen(), 'amber nur-admin')}`}
    ${knopf('Schließen', () => p.schliessen(), 'leise-k')}`; }, { breit: () => true });

  /* ---------- Auswertung: abgezogener Container in Rangliste und Abrechnung ---------- */
  const abZeile = html`<div class="zeile aw-rz ei-abz"><span><em>·</em> <b class="ei-nr">C-007</b> Mannschaft 2 <small class="amber-t">abgezogen 30.11.</small></span><span class="aw-rb"><i style="width:23%;background:var(--ink2)"></i></span><b>257 kWh</b><span class="leise">52,20 € · 1,84 kWh/h</span></div>`;
  R.vorlage({ merkmal: 'class="aw-rang-liste"', fn: t => html`${t}${abZeile}${R.marke}` });
  R.vorlage({ merkmal: '<div class="ab-firma ', fn: t => { if (t.values[0] !== 'eigen') return undefined;
    const n = { ...t, values: [...t.values] }, i = n.values.length - 1;
    n.values[i] = [...(n.values[i] || []), html`<div class="ab-c ei-abz"><span><b class="ei-nr">C-007</b> Mannschaft 2 <span class="amber-t">· abgezogen 30.11.</span>${R.marke}</span><span class="leise">257 kWh · 52,20 €</span></div>`];
    return n; } });

  R.stil(`
.ei-nr { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; letter-spacing: .02em; }
.ei-gross { font-size: 26px; margin: 0; } .ei-unter { margin: 2px 0 10px; } .ei-p { margin: 8px 4px; }
.ei-t { flex: 1; min-width: 0; } .ei-z { white-space: nowrap; }
.ei-ges { align-items: flex-start; } .ei-zahl { display: flex; flex-direction: column; align-items: flex-end; white-space: nowrap; }
.ei-gz { flex-wrap: wrap; gap: 6px; } .ei-mini { height: auto; flex: none; } .ei-mini button { font-size: 12px; padding: 4px 8px; }
.ei-was .zeile span { font-size: 13px; }
.ei-rollen { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 10px; }
.ei-rolle { border: 1px solid rgba(127,127,127,.35); border-radius: 14px; padding: 6px 12px; background: none; color: var(--ink); font: inherit; }
.ei-rolle.on { background: var(--blau); border-color: var(--blau); color: #fff; }
.ei-dt { margin-top: 6px; font: inherit; padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(127,127,127,.35); background: none; color: var(--ink); }
.ei-weg select { font: inherit; flex: 1; min-width: 0; }
.ei-tab { overflow-x: auto; } .ei-tz { display: grid; grid-template-columns: 70px 1fr 1fr; gap: 8px; padding: 6px 14px; font-size: 13px; border-top: 1px solid rgba(127,127,127,.15); }
.ei-tz span { overflow-wrap: anywhere; min-width: 0; } .ei-tk { font-weight: 600; color: var(--ink2); border-top: 0; } .ei-alt { color: var(--ink2); text-decoration: line-through; }
.ei-hk { padding: 0; font-size: inherit; } .ei-sel { background: rgba(127,127,127,.12); }
.ei-abz { opacity: .85; } .ei-abz b, .ei-abz span { min-width: 0; }
@media (max-width: 520px) { .ei-tz { grid-template-columns: 1fr; gap: 2px; } .ei-tk { display: none; } }`);

  /* ---------- Vorführ-Leiste ---------- */
  R.vorfuehren(async w => {
    const z = w.zeigen; G.form = {}; G.filter = 'hier';
    if (!window.baustelleBeispiel || !window.baustelleBeispiel.welt) return;
    for (const q of R.P()) {
      if (!q.d) continue;
      q.s.sheet = null;
      const ein = () => { q.s.evGruppe = 'ei-inventar'; q.gehe('einst'); };
      if (z === 'inventar') ein();
      else if (z === 'container') { ein(); q.s.sheet = { art: 'ei-container', nr: 'C-002' }; }
      else if (z === 'container-ab') { ein(); q.s.sheet = { art: 'ei-container', nr: 'C-007' }; }
      else if (z === 'abziehen') { ein(); q.s.sheet = { art: 'ei-abziehen', nr: 'C-002' }; }
      else if (z === 'abziehen-datum') { ein(); G.form.wann = 'datum'; G.form.mit = { 'K-002': false }; q.s.sheet = { art: 'ei-abziehen', nr: 'C-002' }; }
      else if (z === 'anmelden') { ein(); G.form.wahl = 'C-009'; G.form.rolle = 'SAN'; q.s.sheet = { art: 'ei-anmelden' }; }
      else if (z === 'umziehen') { ein(); q.s.sheet = { art: 'ei-umziehen', nr: 'C-002' }; }
      else if (z === 'rolle') { ein(); q.s.sheet = { art: 'ei-rolle', nr: 'C-002' }; }
      else if (z === 'geloescht') { ein(); q.s.sheet = { art: 'ei-geloescht' }; }
      else if (z === 'umstellung') { ein(); q.s.sheet = { art: 'ei-umstellung', nr: 'C-002' }; }
      else if (z === 'umstellung-fertig') { ein(); q.s.sheet = { art: 'ei-umstellung', nr: 'C-001' }; }
      else if (z === 'heizkoerper') { ein(); q.s.sheet = { art: 'ei-hk', h: 'H-004' }; }
      else if (z === 'tausch') { ein(); G.form.hk = 'H-015'; q.s.sheet = { art: 'ei-tausch', nr: 'C-002', plug: 'P-004' }; }
      else if (z === 'umstecken') { ein(); G.form.plug = 'P-005'; q.s.sheet = { art: 'ei-tausch', hk: 'H-002' }; }
      else if (z === 'rangliste' || z === 'abrechnung') { q.gehe('auswertung'); if (q.s.aw) q.s.aw.reiter = z === 'rangliste' ? 'verbrauch' : 'abrechnung'; }
      await q.neuZeichnen();
      if (z === 'rangliste' || z === 'abrechnung') { const el = q.renderRoot && q.renderRoot.querySelector(z === 'rangliste' ? '.aw-rang-liste' : '.ab-firma'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }
    }
  });
}

const ZEIGEN = [
  ['inventar', 'Inventar & Einsätze (Einstellungen)'], ['container', 'Container C-002 · Einsatz, Geräte, Geschichte'], ['container-ab', 'Abgezogener Container C-007'],
  ['abziehen', 'Abziehen · jetzt'], ['abziehen-datum', 'Abziehen · mit Datum, ein Gerät bleibt'], ['anmelden', 'Container anmelden (aus dem Lager)'],
  ['umziehen', 'Umziehen auf andere Baustelle'], ['rolle', 'Rolle ändern'], ['geloescht', 'Hinweis: in HA gelöscht'],
  ['rangliste', 'Auswertung · Rangliste mit abgezogenem Container'], ['abrechnung', 'Auswertung · Abrechnung mit abgezogenem Container'], ['umstellung', 'Umstellung · Container C-002 (offen)'], ['umstellung-fertig', 'Umstellung · C-001 umgestellt, rückgängig'],
  ['heizkoerper', 'Heizkörper H-004 · Bauart, Plug, Geschichte'], ['tausch', 'Plug P-004 · Heizkörper tauschen'], ['umstecken', 'Heizkörper H-002 an anderen Plug'],
];
rahmen.bauen({ datei: 'einsatz.html', titel: 'Baustelle – Einsatz: Inventarnummer, Heizkörper, Abziehen, Umziehen (L1)', leiste: 'Etappe L1 · Inventarnummer, Abziehen, Umziehen',
  browser, faelle: ZEIGEN.map(([z]) => ({ name: z, werte: { zeigen: z } })), auswahl: [{ id: 'zeigen', t: 'zeigen', optionen: ZEIGEN }] });
