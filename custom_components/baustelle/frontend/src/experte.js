// Expertenmodus (Mockup mockups/experte.html, abgenommen 06.12.2026): nüchterne Ansicht für die Firma – Navigation links,
// Kopfleiste mit Baustelle, Suche und Zustand, Statusleiste unten, Leitstand als Tabelle, Dashboard mit wählbaren Kacheln.
// Wird einmal global für die ganze Integration eingeschaltet (Einstellungen › Ansicht, nur Admins; `baustelle/global`).
// Alle bisherigen Ansichten und Einstellungen bleiben dieselben Lit-Vorlagen – sie stehen hier nur in einer anderen Hülle
// mit nüchternem Stil (EXPERTE_CSS überschreibt Glas, Himmel und Rundungen). Die Seite rechnet nichts Fachliches: Zahlen
// kommen wie bisher aus `baustelle/struktur` und `baustelle/auswertung`.
import { html, nothing } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { balken, kkBalken } from './diagramme.js';
import { de, zahl } from './hilfen.js';
import { einstellungsGruppen, EINST_ABSCHNITTE } from './ansichten/einstellungen.js';
import { leistungHeute, temperaturen, rangListe, abrechnung as abrechnungBlock } from './ansichten/auswertung.js';
import { wetterDiagramm } from './ansichten/verbrauch-wetter.js';

/* ---------- Kacheln des Dashboards (Katalog, Mockup: 12 Kennzahlen, 9 Diagramme, 4 Listen – gebaut, was die Daten tragen) ---------- */
export const KATALOG = [
  ['Kennzahlen', [['k-leistung', 'Leistung jetzt', 'S'], ['k-verbrauch', 'Verbrauch im Zeitraum', 'S'], ['k-kosten', 'Kosten im Zeitraum', 'S'], ['k-gespart', 'Gespart durch Automatik', 'S'],
    ['k-heizzeit', 'Heizzeit im Zeitraum', 'S'], ['k-heizen', 'Container heizen jetzt', 'S'], ['k-warn', 'Offene Warnungen', 'S'], ['k-aussen', 'Außentemperatur', 'S'],
    ['k-erreichbar', 'Geräte erreichbar', 'S'], ['k-innen', 'Ø Innentemperatur', 'S']]],
  ['Diagramme', [['d-leistung', 'Leistung heute', 'M'], ['d-temp', 'Temperaturen', 'M'], ['d-tage', 'Verbrauch und Wetter', 'L'], ['d-anteil', 'Wer verbraucht was', 'M'], ['d-abrechnung', 'Abrechnung nach Firma', 'M'],
    ['d-kw', 'Leistung je Container jetzt', 'M'], ['d-ereignisse', 'Ereignisse heute je Stunde', 'M'], ['d-firmen', 'Kosten je Firma', 'M']]],
  ['Listen', [['l-container', 'Container jetzt', 'L'], ['l-warn', 'Offene Warnungen', 'M'], ['l-ereignisse', 'Letzte Ereignisse', 'M']]],
];
const KAT = Object.fromEntries(KATALOG.flatMap(([, L]) => L.map(([id, t, g]) => [id, { t, g }])));
export const dashStandard = () => DASH_STANDARD.map(id => ({ id, g: KAT[id].g }));
const DASH_STANDARD = ['k-leistung', 'k-verbrauch', 'k-kosten', 'k-gespart', 'd-leistung', 'd-temp', 'l-container', 'd-tage', 'd-anteil', 'l-warn'];
const ZR = [['Tag', 'Heute'], ['Woche', 'Woche'], ['Monat', 'Monat'], ['Jahr', 'Jahr'], ['Heizperiode', 'Heizperiode']];
const OHNE_ZR = ['d-kw', 'd-ereignisse', 'k-leistung', 'k-heizen', 'k-warn', 'k-aussen', 'k-erreichbar', 'k-innen', 'd-leistung', 'd-temp', 'l-container', 'l-warn', 'l-ereignisse'];

const lz = p => (p.d && p.d.r && p.d.r.laufzeit) || {};
const eur = x => zahl(x) ? `${de(x, 2)} €` : '–';
const kz = (wert, einh, sub = '') => html`<div class="ex-kz"><b>${wert}</b><small>${einh}</small><div class="leise">${sub}</div></div>`;
const tuerOffen = b => !!(b.tuer && b.tuer.offen);
const zustandKlasse = b => tuerOffen(b) || b.offline ? 'w' : /heizt/.test(b.text || '') ? 'ok' : /frost/i.test(b.text || '') ? 'i' : '';
const container = p => (p.d ? p.d.bereiche : []).filter(b => !b.pumpe);
const zeit = iso => iso ? String(p_lokal(iso)).slice(11, 16) : '';
let p_lokal = x => x;

function kachelInhalt(p, id, A) {
  const S = (A && A.summen) || {}, C = container(p), d = p.d;
  switch (id) {
    case 'k-leistung': { const kw = C.reduce((a, b) => a + (b.kw || 0), 0), An = (lz(p).staffel || {}).anschluesse || [], voll = An.reduce((a, x) => a + (x.grenze_kw || 0), 0);
      return kz(de(kw, 1), voll ? `/ ${de(voll, 1)} kW` : 'kW', voll ? `${de(kw / voll * 100, 0)} % der nutzbaren Leistung` : ''); }
    case 'k-verbrauch': return kz(zahl(S.kwh) ? de(S.kwh, 0) : '–', 'kWh', zahl((S.veraenderung || {}).kwh) ? `${S.veraenderung.kwh > 0 ? '+' : ''}${de(S.veraenderung.kwh, 0)} % zur Vorperiode` : '');
    case 'k-kosten': return kz(zahl(S.eur) ? de(S.eur, 2) : '–', '€', A && A.simuliert ? 'simulierter Preis' : 'zum Preis des Tages');
    case 'k-gespart': { const o = S.ohne_automatik || {}; return kz(zahl(o.prozent) ? de(o.prozent, 0) : '–', '%', zahl(o.gespart_eur) ? `${eur(o.gespart_eur)} gegen Dauerbetrieb · ${o.hinweis || ''}` : ''); }
    case 'k-heizzeit': return kz(zahl(S.heizzeit) ? de(S.heizzeit, 0) : '–', 'h');
    case 'k-heizen': { const n = C.filter(b => zustandKlasse(b) === 'ok').length; return kz(String(n), `von ${C.length}`, `${C.filter(tuerOffen).length} Tür offen`); }
    case 'k-warn': return kz(String((d.warnungen || []).length), '', (d.warnungen || [])[0] ? d.warnungen[0].titel : 'alles in Ordnung');
    case 'k-aussen': { const w = lz(p).wetter || {}; return kz(zahl(w.aussen) ? de(w.aussen, 1) : '–', '°C', zahl(d.e.grenze) ? `Heizgrenze ${de(d.e.grenze, 0)} °C` : ''); }
    case 'k-erreichbar': { const G = d.bereiche.flatMap(b => b.geraete || []); return kz(String(G.filter(g => g.erreichbar).length), `/ ${G.length}`, 'Shellys und Schalter'); }
    case 'k-innen': { const T = C.filter(b => zahl(b.t)).map(b => b.t); return kz(T.length ? de(T.reduce((a, x) => a + x, 0) / T.length, 1) : '–', '°C', `${T.length} Container mit Fühler`); }
    case 'd-leistung': return leistungHeute(p);
    case 'd-temp': return temperaturen(p);
    case 'd-tage': return html`<div class="glas-panel block">${wetterDiagramm(p)}</div>`;
    case 'd-anteil': return html`<div class="glas-panel block">${rangListe(p, A)}</div>`;
    case 'd-abrechnung': return abrechnungBlock(p, p.s.exZr || 'Monat');
    case 'd-kw': return kwBalken(p, C);
    case 'd-ereignisse': return ereignisStunden(p);
    case 'd-firmen': { const a = p.abDaten(p.s.exZr || 'Monat', 'diese', p.d, 0), F = a && a.firmen;
      return !F ? html`<div class="leer">lädt …</div>` : F.length ? html`<div class="ex-hb">${unsafeHTML(kkBalken(F.map(f => [f.firma, f.eur || 0, `${de(f.eur || 0, 2)} € · ${de(f.kwh || 0, 0)} kWh`])))}</div>` : html`<div class="leer">Noch kein Verbrauch</div>`; }
    case 'l-container': return containerTabelle(p, C);
    case 'l-warn': return warnTabelle(p);
    case 'l-ereignisse': return ereignisTabelle(p, 8);
    default: return nothing;
  }
}

/* ---------- Diagramme des Leitstands (Mockup: Leistung je Container, Ereignisse je Stunde) ---------- */
function kwBalken(p, C) {
  return C.length ? html`<div class="ex-hb">${unsafeHTML(kkBalken(C.map(b => [b.name, b.kw || 0, zahl(b.kw) ? `${de(b.kw, 1)} kW` : '–'])))}</div>` : html`<div class="leer">Keine Container</div>`;
}
/* Ereignisse der letzten Protokollzeilen von heute je Stunde (nur gezählt, was die Integration ins Protokoll schreibt) */
function ereignisStunden(p) {
  const heute = String(p_lokal(new Date().toISOString())).slice(0, 10), n = Array(24).fill(0);
  for (const [t] of lz(p).protokoll || []) { const l = String(p_lokal(t)); if (l.slice(0, 10) === heute) n[+l.slice(11, 13)] += 1; }
  return html`<div class="chart-wrap">${unsafeHTML(balken('ex-ereignisse', n, n.map((_, h) => h % 6 ? '' : String(h).padStart(2, '0')), 'Ereignisse', 0))}</div><div class="leise">letzte Einträge des Protokolls · Zahl je Stunde</div>`;
}

/* ---------- Tabellen (Leitstand) ---------- */
function containerTabelle(p, C) {
  return html`<div class="ex-tab"><table><thead><tr><th>Container</th><th>Zustand</th><th class="n">Ist</th><th class="n">Soll</th><th>Modus</th><th class="n">kW jetzt</th><th>Firma</th></tr></thead>
    <tbody>${C.map(b => html`<tr tabindex="0" @click=${() => p.containerOeffnen(b.id)} @keydown=${e => { if (e.key === 'Enter') p.containerOeffnen(b.id); }}>
      <td><b>${b.name}</b></td><td><span class="ex-st ${zustandKlasse(b)}">${b.text || '–'}</span></td><td class="n">${zahl(b.t) ? `${de(b.t, 1)} °C` : '–'}</td>
      <td class="n">${p.sollAktiv(b) ? `${de(p.sollVon(b), 1)} °C` : '–'}</td><td>${MODUS[b.modus] || b.modus || '–'}</td><td class="n">${zahl(b.kw) ? de(b.kw, 1) : '–'}</td><td>${((p.d.firmen || []).find(f => f.id === b.firma) || {}).name || (b.firma === 'eigen' ? 'eigene Firma' : b.firma || '–')}</td></tr>`)}</tbody></table></div>`;
}
const MODUS = { thermo: 'Thermostat', plan: 'Zeitplan', bedarf: 'Bei Bedarf', hand: 'Hand', aus: 'aus', dauer: 'Dauer' };
function warnTabelle(p) {
  const W = p.d.warnungen || [];
  return W.length ? html`<div class="ex-tab"><table><tbody>${W.map(w => html`<tr @click=${() => w.b && p.containerOeffnen(w.b)}><td><span class="ex-st ${w.stufe === 'stoerung' ? 'f' : 'w'}">${w.titel}</span></td><td class="leise">${w.hilfe || ''}</td></tr>`)}</tbody></table></div>`
    : html`<div class="leer">Keine offenen Warnungen</div>`;
}
function ereignisTabelle(p, n) {
  const P = (lz(p).protokoll || []).slice(0, n), name = bid => (p.d.bereiche.find(b => b.id === bid) || {}).name || '';
  return P.length ? html`<div class="ex-tab"><table><tbody>${P.map(([t, art, bid, text]) => html`<tr><td class="ex-mono">${zeit(t)}</td><td>${art}</td><td>${name(bid)}</td><td>${text}</td></tr>`)}</tbody></table></div>`
    : html`<div class="leer">Noch keine Ereignisse</div>`;
}

/* ---------- Ansichten ---------- */
export function leitstandVorlage(p) {
  const C = container(p);
  return html`${kopf(p, 'Betrieb', 'Leitstand', html`<button class="knopf" @click=${() => p.gehe('uebersicht')}>Karten-Ansicht</button>`)}
    <div class="ex-kpis">${['k-leistung', 'k-heizen', 'k-warn', 'k-aussen', 'k-erreichbar', 'k-innen'].map(id => html`<div class="ex-kpi"><span>${KAT[id].t}</span>${kachelInhalt(p, id, null)}</div>`)}</div>
    ${karte('Container', `${C.length} · Zeile antippen öffnet den Container`, containerTabelle(p, C))}
    <div class="ex-zwei">${karte('Leistung je Container', 'jetzt', kwBalken(p, C))}${karte('Ereignisse heute', 'je Stunde', html`<div class="ex-dw-in">${ereignisStunden(p)}</div>`)}</div>
    ${karte('Offene Warnungen', String((p.d.warnungen || []).length), warnTabelle(p))}
    ${karte('Letzte Ereignisse', 'heute', ereignisTabelle(p, 12), html`<button class="knopf" @click=${() => p.gehe('verlauf')}>Alle ›</button>`)}`;
}

export function dashboardVorlage(p) {
  const S = p.s, D = p.dashListe(), aw = S.aw ||= { zeitraum: 'Monat', v: 0 };   // derselbe Zeitraum wie die Auswertung
  if (S.exZr) aw.zeitraum = S.exZr;
  const zr = aw.zeitraum, A = p.awDaten(zr, 0, 'diese');
  const kopfKachel = (w, i) => html`<header class="ex-dw-kopf"><span>${KAT[w.id].t}</span>${S.exAnordnen ? html`<span class="ex-dw-wz">
      <span class="ex-seg klein">${['S', 'M', 'L'].map(g => html`<button class=${w.g === g ? 'on' : ''} @click=${() => p.dashAendern(L => { L[i].g = g; })}>${g}</button>`)}</span>
      <button class="ex-x" aria-label="nach vorne" @click=${() => p.dashAendern(L => { if (i) [L[i - 1], L[i]] = [L[i], L[i - 1]]; })}>‹</button>
      <button class="ex-x" aria-label="nach hinten" @click=${() => p.dashAendern(L => { if (i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]]; })}>›</button>
      <button class="ex-x" aria-label="entfernen" @click=${() => p.dashAendern(L => { L.splice(i, 1); })}>×</button></span>`
    : html`<span class="leise ex-dw-zr">${OHNE_ZR.includes(w.id) ? '' : (ZR.find(z => z[0] === zr) || [, zr])[1]}</span>`}</header>`;
  return html`${kopf(p, 'Start', 'Dashboard', html`<button class="knopf ${S.exKatalog ? 'an' : ''}" @click=${() => { S.exKatalog = !S.exKatalog; p.neuZeichnen(); }}>+ Kachel</button>
      <button class="knopf ${S.exAnordnen ? 'an' : ''}" @click=${() => { S.exAnordnen = !S.exAnordnen; S.exKatalog = false; p.neuZeichnen(); }}>${S.exAnordnen ? 'Fertig' : 'Anordnen'}</button>
      ${p.nurLesen() ? nothing : html`<button class="knopf" title="Diese Anordnung bekommen alle, die ihr Dashboard noch nicht geändert haben" @click=${() => p.dashAlsStandard()}>Als Standard für alle</button>`}`)}
    <div class="ex-filter glas-panel"><span class="leise">Zeitraum</span><span class="ex-seg">${ZR.map(([k, t]) => html`<button class=${zr === k ? 'on' : ''} @click=${() => { S.exZr = k; p.neuZeichnen(); }}>${t}</button>`)}</span>
      <span class="leise">Baustelle</span><b>${p.d.titel}</b><span class="leise ex-rechts">${D.length} Kacheln · gilt für dich</span></div>
    ${S.exKatalog ? html`<section class="glas-panel ex-katalog"><header><b>Kachel hinzufügen</b><span class="leise">antippen = ein/aus · Größe unter „Anordnen“</span></header>
      <div class="ex-kat">${KATALOG.map(([g, L]) => html`<div><h6>${g}</h6>${L.map(([id, t]) => html`<label class="ex-kat-z"><input type="checkbox" .checked=${D.some(w => w.id === id)}
        @change=${() => p.dashAendern(L2 => { const i = L2.findIndex(w => w.id === id); if (i >= 0) L2.splice(i, 1); else L2.unshift({ id, g: KAT[id].g }); })}> ${t}</label>`)}</div>`)}</div></section>` : nothing}
    <div class="ex-dash ${S.exAnordnen ? 'bearb' : ''}">${D.map((w, i) => html`<section class="glas-panel ex-dw g-${w.g}">${kopfKachel(w, i)}<div class="ex-dw-in">${kachelInhalt(p, w.id, A)}</div></section>`)}</div>`;
}

/* ---------- Hülle ---------- */
const kopf = (p, pfad, titel, aktionen = nothing) => html`<div class="ex-kopf"><div><div class="leise ex-pfad">${p.d ? p.d.titel : ''} › ${pfad}</div><h1>${titel}</h1></div><div class="ex-aktionen">${aktionen}</div></div>`;
const karte = (t, sub, inhalt, rechts = nothing) => html`<section class="glas-panel ex-karte"><header><b>${t}</b><span class="leise">${sub}</span>${rechts}</header>${inhalt}</section>`;

/* Navigation: [Abschnitt, [[schlüssel, text, ziel]]] – ziel = Ansicht oder 'einst:<gruppe>' */
function navListe(p) {
  const G = p.d ? einstellungsGruppen(p) : [];
  const betrieb = [['ex-leitstand', 'Leitstand'], ['uebersicht', 'Container (Karten)'], ...(p._mitHeizung ? [['heizung', 'Heizung & Heizplan']] : []), ...(p._mitPumpen ? [['pumpen', 'Pumpen']] : []), ['verlauf', 'Verlauf & Protokoll']];
  return [['Start', [['ex-dashboard', 'Dashboard']]], ['Betrieb', betrieb], ['Analyse', [['auswertung', 'Auswertung & Abrechnung']]],
    ...EINST_ABSCHNITTE.map(([t, K]) => [`Einstellungen · ${t}`, K.map(k => G.find(x => x.k === k)).filter(Boolean).map(x => [`einst:${x.k}`, x.t])])];
}
function aktivNav(p) {
  const v = p.s.view;
  if (v === 'einst') return `einst:${p.s.evGruppe || 'baustelle'}`;
  if (v === 'container') return 'uebersicht';
  return v;
}

export function experteHuelle(p, seite, sheet, meldenKnopf) {
  const S = p.s, aktiv = aktivNav(p), q = (S.exSuche || '').trim().toLowerCase(), L = p.d ? (lz(p)) : {};
  const nav = navListe(p).map(([t, E]) => [t, E.filter(([, text]) => !q || text.toLowerCase().includes(q))]).filter(([, E]) => E.length);
  const geh = k => { S.exNavAuf = false; if (k.startsWith('einst:')) { p.s.evGruppe = k.slice(6); p.gehe('einst'); } else p.gehe(k); };
  const alle = (p.alle || []).filter(x => x.aktiv);
  const W = p.d ? (p.d.warnungen || []).length : 0;
  return html`<div class="ex-app ${S.exNavAuf ? 'nav-auf' : ''}">
    <header class="ex-leiste">
      <button class="ex-menue" aria-label="Navigation" @click=${() => { S.exNavAuf = !S.exNavAuf; p.neuZeichnen(); }}>☰</button>
      <b class="ex-marke">BSM <span>Baustrommanager</span></b>
      ${alle.length > 1 ? html`<select class="ex-bs" aria-label="Baustelle" @change=${e => p.baustelleOeffnen(e.target.value)}>${alle.map(x => html`<option value=${x.entry} ?selected=${p.d && x.entry === p.d.entry}>${x.titel}</option>`)}</select>` : nothing}
      <label class="ex-suche"><input type="search" placeholder="Suchen: Bereich, Einstellung …" .value=${S.exSuche || ''} @input=${e => { S.exSuche = e.target.value; p.neuZeichnen(); }}></label>
      <span class="ex-pillen">${p.d ? html`<span class="ex-pill"><span class="ex-st ${p.d.e.auto ? 'ok' : ''}"></span>Automatik ${p.d.e.auto ? 'ein' : 'aus'}</span>
        <span class="ex-pill ${W ? 'warn' : ''}"><span class="ex-st ${W ? 'w' : 'ok'}"></span>${W ? `${W} Warnung${W === 1 ? '' : 'en'}` : 'keine Warnung'}</span>` : nothing}
        <span class="ex-pill" title="Expertenmodus ist für die ganze Integration eingeschaltet (Einstellungen › Ansicht)">Experte</span></span>
    </header>
    <div class="ex-mitte">
      <nav class="ex-nav" aria-label="Bereiche">${nav.map(([t, E]) => html`<h6>${t}</h6>${E.map(([k, text]) => html`<button class=${aktiv === k ? 'an' : ''} @click=${() => geh(k)}>${text}</button>`)}`)}</nav>
      <main class="ex-main scroll">${seite}</main>
    </div>
    <footer class="ex-fuss"><span class="ex-st ${p.d && p.d.r ? 'ok' : ''}">${p.d ? `Stand ${zeit(new Date().toISOString())}` : 'lädt …'}</span>
      ${p.d ? html`<span>${p.d.status === 'aktiv' || p.d.aktiv ? 'Baustelle läuft' : p.d.status || ''}</span><span>${(L.notprogramm || {}).text || ''}</span>` : nothing}
      <span class="ex-rechts">${p.seiteVersion || ''}</span></footer>
    <div class="schleier ${S.sheet ? 'an' : ''}" @click=${() => p.schliessen()}></div>
    <div class="sheet glas-panel ex-sheet ${S.sheet ? 'an' : ''}">${sheet}</div>
    <div class="tip"></div><div class="toast glas-panel"></div>
    ${meldenKnopf}
  </div>`;
}
export function lokalSetzen(fn) { p_lokal = fn; }

/* ---------- Stil: nüchtern, HA-Standard-Theme (dieselben Werte wie das Mockup) ---------- */
export const EXPERTE_CSS = `
.wurzel.ex { background: #fafafa; color: #212121; font-size: 13px; }
.wurzel.ex:not(.hell) { background: #111; color: #e1e1e1; }
.wurzel.ex .glas-bg { display: none; }
.wurzel.ex .app { --ink: #212121; --ink2: #727272; --gridc: rgba(0,0,0,.1); --axisc: rgba(0,0,0,.5); --amber: #e08a00; --rot: #db4437; --blau: #039be5;
  --panel: #fff; --panel-rand: rgba(0,0,0,.12); --sheet: #fff; --ex-prim: #03a9f4; --ex-bg2: #e5e5e5; --ex-ok: #43a047; --ex-w: #ffa600; --ex-f: #db4437; --ex-i: #039be5; }
.wurzel.ex:not(.hell) .app { --ink: #e1e1e1; --ink2: #9b9b9b; --gridc: rgba(225,225,225,.12); --axisc: rgba(225,225,225,.5); --amber: #ffa600; --rot: #ef5350; --blau: #4fc3f7;
  --panel: #1c1c1c; --panel-rand: rgba(225,225,225,.12); --sheet: #1c1c1c; --ex-bg2: #282828; }
.wurzel.ex .glas-panel { background: var(--panel) !important; border: 1px solid var(--panel-rand) !important; border-radius: 4px !important; box-shadow: none !important;
  backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
.wurzel.ex .glas-panel::before, .wurzel.ex .glas-panel::after { display: none !important; }
.wurzel.ex .glas-nav, .wurzel.ex .menue-knopf { display: none !important; }
.wurzel.ex .ex-main.scroll { position: static; padding: 14px 18px 40px; }
.wurzel.ex .ev-nav, .wurzel.ex .ev-zurueck, .wurzel.ex .ev-ic { display: none !important; }
.wurzel.ex .ev-sl { display: block !important; }
.ex-aktionen .knopf { width: auto !important; height: 30px; padding: 0 12px !important; margin: 0 !important; display: inline-flex; align-items: center; }
.wurzel.ex .seite { padding: 0 !important; max-width: none !important; animation: none !important; }
.wurzel.ex .chip, .wurzel.ex .knopf, .wurzel.ex .seg { border-radius: 4px !important; }
.wurzel.ex * { animation-duration: 0s !important; transition-duration: .1s !important; }
.ex-app { position: absolute; inset: 0; display: grid; grid-template-rows: 46px 1fr 24px; }
.ex-leiste { display: flex; align-items: center; gap: 10px; padding: 0 12px; background: var(--ex-prim); color: #fff; }
.wurzel.ex:not(.hell) .ex-leiste { background: #101e24; color: #e1e1e1; }
.ex-marke { white-space: nowrap; } .ex-marke span { font-weight: 400; opacity: .85; }
.ex-menue { display: none; color: inherit; font-size: 18px; }
.ex-bs, .ex-suche input { background: rgba(255,255,255,.16) !important; border: 0 !important; color: inherit !important; border-radius: 4px !important; padding: 5px 8px !important; }
.ex-bs option { color: #212121; } .ex-suche { flex: 1; max-width: 380px; } .ex-suche input { width: 100%; } .ex-suche input::placeholder { color: inherit; opacity: .8; }
.ex-pillen { display: flex; gap: 6px; margin-left: auto; } .ex-pill { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 10px; background: rgba(255,255,255,.16); white-space: nowrap; font-size: 12px; }
.ex-mitte { display: grid; grid-template-columns: 220px minmax(0, 1fr); min-height: 0; }
.ex-nav { background: var(--panel); border-right: 1px solid var(--panel-rand); overflow-y: auto; padding: 6px 0 16px; }
.ex-nav h6 { margin: 12px 14px 4px; font-size: 11px; font-weight: 600; color: var(--ink2); }
.ex-nav button { display: block; width: 100%; text-align: left; padding: 6px 14px; border-left: 3px solid transparent; color: var(--ink); }
.ex-nav button:hover { background: var(--ex-bg2); } .ex-nav button.an { border-left-color: var(--ex-prim); background: color-mix(in srgb, var(--ex-prim) 12%, transparent); font-weight: 600; }
.ex-main { overflow-y: auto; padding: 14px 18px 40px; min-width: 0; }
.ex-fuss { display: flex; align-items: center; gap: 16px; padding: 0 12px; font-size: 11px; color: var(--ink2); background: var(--panel); border-top: 1px solid var(--panel-rand); white-space: nowrap; overflow: hidden; }
.ex-rechts { margin-left: auto; }
.ex-st { display: inline-flex; align-items: center; gap: 6px; } .ex-st::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--ink2); flex: none; }
.ex-st.ok::before { background: var(--ex-ok); } .ex-st.w::before { background: var(--ex-w); } .ex-st.f::before { background: var(--ex-f); } .ex-st.i::before { background: var(--ex-i); }
.ex-kopf { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; } .ex-kopf h1 { font-size: 20px; font-weight: 600; margin: 2px 0 0; }
.ex-pfad { font-size: 12px; } .ex-aktionen { margin-left: auto; display: flex; gap: 6px; flex-wrap: wrap; }
.ex-aktionen .knopf.an { background: var(--ex-prim); color: #fff; border-color: var(--ex-prim); }
.ex-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); border: 1px solid var(--panel-rand); border-radius: 4px; overflow: hidden; margin-bottom: 14px; background: var(--panel); }
.ex-kpi { padding: 10px 12px; box-shadow: 1px 0 0 var(--panel-rand), 0 1px 0 var(--panel-rand); } .ex-kpi > span { font-size: 11px; color: var(--ink2); }
.ex-kz b { font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; } .ex-kz small { margin-left: 4px; color: var(--ink2); } .ex-kz .leise { font-size: 11px; }
.ex-karte { margin-bottom: 14px; padding: 0 !important; } .ex-karte > header { display: flex; gap: 8px; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--panel-rand); }
.ex-karte > header .leise { margin-right: auto; }
.ex-tab { overflow-x: auto; } .ex-tab table { width: 100%; border-collapse: collapse; }
.ex-tab th { text-align: left; font-weight: 600; font-size: 12px; color: var(--ink2); padding: 6px 10px; border-bottom: 1px solid var(--panel-rand); white-space: nowrap; }
.ex-tab td { padding: 6px 10px; border-bottom: 1px solid var(--panel-rand); white-space: nowrap; } .ex-tab .n { text-align: right; font-variant-numeric: tabular-nums; }
.ex-tab tbody tr { cursor: pointer; } .ex-tab tbody tr:hover td { background: var(--ex-bg2); } .ex-tab tr:focus-visible { outline: 2px solid var(--ex-prim); }
.ex-zwei { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 14px; }
.ex-hb { padding: 8px 12px; display: grid; gap: 4px; }
.ex-mono { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; }
.ex-filter { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; padding: 8px 12px; margin-bottom: 12px; }
.ex-seg { display: inline-flex; border: 1px solid var(--panel-rand); border-radius: 4px; overflow: hidden; } .ex-seg button { padding: 3px 9px; } .ex-seg button.on { background: var(--ex-bg2); font-weight: 600; }
.ex-seg.klein button { padding: 0 7px; font-size: 11px; }
.ex-katalog { padding: 0 !important; margin-bottom: 12px; } .ex-katalog > header { display: flex; gap: 10px; padding: 8px 12px; border-bottom: 1px solid var(--panel-rand); }
.ex-kat { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 4px 18px; padding: 8px 12px 12px; }
.ex-kat h6 { margin: 6px 0 4px; font-size: 11px; color: var(--ink2); } .ex-kat-z { display: flex; gap: 8px; align-items: center; padding: 3px 0; cursor: pointer; }
.ex-dash { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 12px; }
.ex-dw { padding: 0 !important; display: flex; flex-direction: column; min-width: 0; } .ex-dw.g-S { grid-column: span 3; } .ex-dw.g-M { grid-column: span 6; } .ex-dw.g-L { grid-column: span 12; }
.ex-dw-kopf { display: flex; align-items: center; gap: 6px; padding: 7px 12px; border-bottom: 1px solid var(--panel-rand); font-weight: 600; font-size: 12px; }
.ex-dw-zr { margin-left: auto; font-weight: 400; } .ex-dw-wz { margin-left: auto; display: inline-flex; gap: 4px; align-items: center; }
.ex-x { border: 1px solid var(--panel-rand); border-radius: 3px; padding: 0 6px; }
.ex-dash.bearb .ex-dw { outline: 1px dashed var(--ex-prim); outline-offset: 2px; }
.ex-dw-in { padding: 6px 8px 8px; flex: 1; min-width: 0; } .ex-dw-in > .glas-panel { border: 0 !important; margin: 0 !important; }
.wurzel.ex .sheet.ex-sheet { left: auto !important; right: 0 !important; top: 46px !important; bottom: 24px !important; width: min(460px, 100%) !important; max-height: none !important;
  border-radius: 0 !important; transform: translateX(100%); } .wurzel.ex .sheet.ex-sheet.an { transform: none; }
@container (max-width: 1100px) { .ex-dw.g-S { grid-column: span 6; } .ex-dw.g-M { grid-column: span 12; } .ex-zwei { grid-template-columns: 1fr; } }
@container (max-width: 760px) {
  .ex-menue { display: inline-block; } .ex-suche, .ex-bs, .ex-pill:not(:first-child) { display: none; } .ex-marke span { display: none; }
  .ex-mitte { grid-template-columns: minmax(0, 1fr); position: relative; }
  .ex-nav { position: absolute; inset: 0 auto 0 0; width: 260px; z-index: 20; transform: translateX(-100%); transition: transform .15s; box-shadow: 2px 0 10px rgba(0,0,0,.2); }
  .nav-auf .ex-nav { transform: none; }
  .wurzel.ex .ex-main.scroll { padding: 10px 10px 30px; } .ex-aktionen { margin-left: 0; width: 100%; }
  .ex-dw.g-S, .ex-dw.g-M, .ex-dw.g-L { grid-column: span 12; }
  .wurzel.ex .sheet.ex-sheet { width: 100% !important; }
}`;
