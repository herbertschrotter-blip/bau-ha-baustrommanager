# Bauplan Einsatz – Inventarnummer, Abziehen, Umziehen

Container und Geräte wandern von Baustelle zu Baustelle und von Container zu Container. Heute steckt im Namen, **was**
etwas ist (Nummer), **wo** es ist (Containernummer am Gerät) und **wofür** (Rolle `MAN`, `POL`), und ein Container
verlässt die Baustelle nur durch Löschen. Ziel nach dem Muster der Instandhaltung (SAP PM „Equipment“ am „Technischen
Platz“, IEC 81346): **Der Name ist nur die Inventarnummer und bleibt für immer; wo und wofür steht in Einsätzen mit
Zeitraum; Statistik und Abrechnung rechnen über die Einsätze.**

Stand: .01, .03, .04 erledigt, .05 zum Teil (0.8.209–0.8.211, 07.12.2026); .02 Namen und .06 Umstellung offen. Plan vom 06.12.2026 (Herbert: „schlag du mir ein System vor, das sicher funktioniert“ – „mach mal!“), noch nichts
gebaut. Baut auf dem Inventar auf (`docs/bauplan-inventar.md`, BSM-031: Tabellen `container`, `container_einsatz`,
`ausruestung`, `ausruestung_einsatz`, Umbenennen samt Entity-IDs) und ändert dessen Namensregel §4 vom 08.10.2026.

## 1. Befund (06.12.2026, 0.8.208)

| # | Befund | Folge |
|---|---|---|
| 1 | Container 004 wurde in HA gelöscht; sein Einsatz im Inventar ist noch offen (`bis` leer), der Container „aktiv“ | Inventar zeigt ihn auf der Baustelle; der Plug 004-01 ist „frei“, die Fühler hängen noch am Container |
| 2 | Auswertung, Rangliste und Abrechnung zählen nur die Container, die es gerade gibt (`auswertung._summen`, `async_abrechnung`: `q.bereiche`) | **Verbrauch von 004 bis zum Abtransport fehlt** in Summe, Rangliste und Abrechnung je Firma (Gesamt 2.107 kWh = nur 001–003) |
| 3 | Die Daten sind noch da: Langzeitstatistik `sensor.004_01_c_plug_man_energie` in HA, Minutenwerte und Einsatz in der Datenbank | nachträglich zuordenbar (§7) – die Statistik in HA darf bis dahin **nicht** gelöscht werden |
| 4 | Geräte tragen die Containernummer (`002-01_C_PLUG_MAN`), Fühler und Tür die Rolle (`002_C_TEMP_MAN`) | jeder Tausch und jeder Umzug mit anderer Rolle verlangt Umbenennen samt Entity-ID |
| 5 | Einen Container von der Baustelle nehmen geht nur über Löschen (HA-Unter-Eintrag); das Inventar merkt es nicht (Lücke „nur in eine Richtung“, `docs/bauplan-geraete.md` §3) | Befund 1 und 2 |

## 2. Grundsatz

| Was | Wo es steht | ändert sich |
|---|---|---|
| **Identität** – Inventarnummer | Name in HA, Entity-ID, Aufkleber, Inventar | nie |
| **Einsatz** – auf welcher Baustelle, in welchem Container, von–bis | `container_einsatz`, `ausruestung_einsatz` | bei Umzug, Tausch, Abziehen (neuer Einsatz, alter bekommt `bis`) |
| **Rolle** – Mannschaft, Polier, Magazin … | am Container-Einsatz | mit dem Einsatz |
| **Anzeige** – „C-002 · Mannschaft“ | Seite, aus Nummer + Rolle des laufenden Einsatzes | von selbst |

- **Nichts verlässt eine Baustelle durch Löschen.** Abziehen beendet den Einsatz; Löschen gibt es nur für eine
  Fehlanlage ohne Messwerte.
- **Jede Zahl ist rückverfolgbar:** Gerät → Einsatz im Container → Einsatz des Containers auf der Baustelle → Zeitraum.

## 3. Namensschema (ersetzt `bauplan-inventar.md` §4)

| Art | Nummer | Beispiel | Entity-ID |
|---|---|---|---|
| Container (eigen) | `C-NNN` | `C-002` | – (Bereich der Integration) |
| Container (fremd) | `C-<FIRMA>-NN` | `C-STRA-01` | – |
| Plug / Schalter | `P-NNN` | `P-017` | `switch.p_017`, `sensor.p_017_leistung`, `sensor.p_017_energie` |
| Temperaturfühler | `T-NNN` | `T-008` | `sensor.t_008_temperatur`, `_feuchte`, `_batterie` |
| Tür-/Fensterkontakt | `K-NNN` | `K-005` | `binary_sensor.k_005_tuer` |
| Heizkörper | `H-NNN` | `H-031` | – (Gerät der Integration) |
| Pumpe, Bautrockner | `U-NNN`, `B-NNN` | `U-003` | wie Plug, wenn eigener Schalter |

- Nummern firmenweit, je Art eine Folge, nie neu vergeben (wie `container.nr`, mit PostgreSQL über alle Instanzen).
- Kein Container, keine Rolle, keine Baustelle im Gerätenamen. Der Plug-Name am Shelly ist ebenfalls `P-017`.
- Labels in HA: Art („Plug“, „Fühler“ …) fest; Baustelle und Container als Labels des laufenden Einsatzes setzt die
  Integration beim Einsatzwechsel neu (eigene Labels von Herbert bleiben, wie §5 im Inventar-Bauplan).
- Bereich (Area) in HA: der Container des laufenden Einsatzes – wie heute nur zur Übersicht; maßgeblich ist der Einsatz.

## 4. Datenmodell (Aufbau 10)

Die Tabellen gibt es (Aufbau 9). Dazu kommt:

| Tabelle | neu | wozu |
|---|---|---|
| `ausruestung` | `nr` (NNN je `typ`, eindeutig) | Inventarnummer der Geräte |
| `container_einsatz` | `rolle` (Kürzel POL/MAN …; `container.art` wird Vorschlag für den nächsten Einsatz), `grund_ende` (abgezogen/umgezogen/fehlanlage) | Rolle je Einsatz, Ende mit Grund |
| `ausruestung_einsatz` | `statistik_ids` (JSON: die Statistik-IDs für Energie, Heizzeit … in diesem Einsatz) | Rechnung findet die Werte auch nach Umbenennen oder Löschen in HA |
| `bereich` | `bis`, `container_id` Pflicht für Container | der Bereich (HA-Unter-Eintrag) bleibt in der Datenbank lesbar, wenn er in HA weg ist |

- Gleichzeitig höchstens **ein offener Einsatz** je Container und je Gerät (Prüfung beim Schreiben, Test).
- Die eigenen Tabellen (Minutenwerte, Tagessummen, Schaltungen, Protokoll) hängen weiter an `bereich_id` und `geraet_id`;
  über die Einsätze ergeben sich Container- und Baustellen-Geschichte, ohne zu kopieren.

## 5. Abläufe

| Ablauf | Was passiert | Wer |
|---|---|---|
| **Abziehen** (Container verlässt die Baustelle) | Datum/Uhrzeit wählen (Vorschlag: jetzt); Container-Einsatz `bis`, alle offenen Geräte-Einsätze darin `bis`; Geräte „mit dem Container“ (Standard) oder „bleiben/ins Lager“; Notprogramm-Skript von den Plugs entfernen; HA-Unter-Eintrag des Bereichs entfernen; Bereich in der Datenbank `bis`; Protokoll | Admin, Seite |
| **Anmelden** (Container kommt auf eine Baustelle) | Container aus dem Inventar wählen (oder neu anlegen), Rolle wählen; neuer Bereich (HA-Unter-Eintrag), neuer Einsatz; Geräte, die „mit dem Container“ kamen, gleich mit; Automatik für ihn startet aus | Admin, Seite |
| **Umziehen** | Abziehen auf der alten + Anmelden auf der neuen Baustelle in einem Dialog; auf einer anderen HA-Instanz übernimmt die gemeinsame Datenbank | Admin |
| **Gerät tauschen / umstecken** | Geräte-Einsatz beenden, neuer im anderen Container; der Name bleibt | Admin |
| **Rolle ändern** | neuer Container-Einsatz mit neuer Rolle ab jetzt (Abrechnung je Rolle bleibt richtig) | Admin |
| **Löschen** | nur ohne Messwerte (Fehlanlage); sonst ist der Knopf gesperrt mit Hinweis „Abziehen“ | Admin |

Ein Container, der in HA direkt gelöscht wird (am BSM vorbei), wird beim nächsten Abgleich erkannt: Einsatz `bis` =
Zeitpunkt des Löschens, Grund „in HA gelöscht“, Meldung auf der Seite zum Prüfen (Datum korrigierbar).

## 6. Rechnung über Einsätze (logik, mit Test)

- **Verbrauch eines Containers auf einer Baustelle** = Summe über seine Geräte-Einsätze, je Gerät der Verbrauch aus den
  `statistik_ids` im Schnitt der beiden Zeiträume (Gerät im Container ∩ Container auf der Baustelle ∩ gewählter
  Zeitraum). Angebrochene Stunden anteilig wie heute die Tage.
- **Auswertung, Rangliste, Abrechnung je Firma, CSV:** alle Container, die im Zeitraum auf der Baustelle standen, auch
  abgezogene – mit „abgezogen am 03.12.“ in der Zeile. Die Summe der Baustelle stimmt damit mit dem Baustellen-Zähler.
- **Heizperiode, Signatur, Baseline, Vergleich Ölradiator/Konvektor:** je Container über alle seine Einsätze (die
  Signatur hängt an Außentemperatur und Bauart, nicht am Ort). Ein abgezogener Container zählt in der Hochrechnung der
  Baustelle nur bis zu seinem `bis`.
- **Inventar-Seite des Containers:** Geschichte je Einsatz (Baustelle, Rolle, von–bis, kWh, €).

## 7. Umstellung (Bestand)

1. **Sicherung** anstoßen (Herbert bestätigt).
2. Aufbau 10 (Datenbank): Spalten §4; `ausruestung.nr` für den Bestand in der Reihenfolge der Anlage vergeben;
   `statistik_ids` der laufenden Einsätze aus den heutigen Entity-IDs.
3. **Container 004 nachtragen:** Einsatz `bis` = Abtransport (Datum von Herbert), Grund „abgezogen“; sein Plug-Einsatz
   ebenso mit `statistik_ids` = `sensor.004_01_c_plug_man_energie` (Statistik liegt noch in HA); Bereich `bis`. Danach
   steht sein Verbrauch wieder in Auswertung und Abrechnung.
4. **Umbenennen** über die vorhandene Vorschau (Übernehmen, Rückgängig): `001_C_POL` → `C-001` …, Plugs → `P-NNN`,
   Fühler → `T-NNN`, Kontakte → `K-NNN`, samt Entity-IDs und Plug-Namen. HA zieht die Statistik bei geänderter
   Entity-ID mit; eigene Automationen mit alten IDs zeigt die Vorschau.
5. Aufkleber (BSM-031.10) danach mit der neuen Nummer.

## 8. Umsetzung in Schritten (je eigene Lieferung)

| ☐ | Schritt | Inhalt | Herbert sieht |
|---|---|---|---|
| ☑ | .01 Mockup (abgenommen 06.12.2026) | Container abziehen, anmelden, umziehen; Geschichte des Containers; Rangliste/Abrechnung mit abgezogenem Container; Vorschau der Umstellung | Mockup |
| ☑ | .02 Regeln (0.8.213) | `logik/inventar.py` Namen §3 aus der Inventarnummer (`geraet_name`, `nummern_nachtragen`), Heizkörper/Bautrockner als eigener Inventar-Eintrag (`db/inventar.nachtragen`), Vorschau je Container nur mit Nummern aus dem Inventar (vorher Abgleich) – mit Tests; Zeiträume und Verbrauch je Einsatz kamen mit .04 | „⚠ weichen ab“ an allen Containern bis zur Umstellung |
| ☑ | .03 Datenbank | 0.8.209: Aufbau 12 (§4), SQLite und PostgreSQL, Rückweg | nichts |
| ☑ | .04 Rechnung (0.8.209) | Auswertung, Rangliste, Abrechnung, CSV über Einsätze (§6) – behebt Befund 2 | abgezogene Container in Statistik und Abrechnung |
| ◐ | .05 Abläufe (0.8.211: Abziehen, Anmelden; offen Tauschen, Rolle ändern) | Abziehen, Anmelden, Umziehen, Tauschen, Abgleich bei Löschen in HA (§5) – Schnittstelle und Seite | neue Knöpfe |
| ☐ | .06 Umstellung | §7 mit Herbert: 004 nachtragen, Bestand umbenennen | neue Namen |

## 9. Entscheidungen und Offen

Entschieden (Herbert 06.12.2026):
- **Kürzel** C/P/T/K/H/U/B mit firmenweiter Nummer wie §3.
- **Abtransport von 004** = letzter Messwert seines Plugs: letzte Stunde mit Verbrauch 30.11.2026 07:00–08:00
  (0,20 kWh), davor durchgehend ~1 kWh/h; Ende des Einsatzes damit 30.11.2026 ~07:15 (genaue Minute aus den
  Minutenwerten der Datenbank beim Nachtragen).
- **Pumpenschächte** bleiben vorerst ohne Inventar (wie 08.10.2026); Pumpen-Plugs bekommen eine P-Nummer.

Entschieden (Herbert 07.12.2026):
- **Heizkörper bekommen eine eigene Nummer `H-NNN`:** eigener Inventar-Eintrag (`ausruestung`, Typ `HZ`) mit Aufkleber
  am Heizkörper; er wandert unabhängig vom Plug. Bauart (Konvektor/Ölradiator) und Leistung gehören zum Heizkörper,
  nicht zum Plug. Ein Heizgerät der Integration ist im Einsatz das Paar Plug + Heizkörper (`P-017 · H-031`); wird der
  Heizkörper an einem anderen Plug angesteckt, endet sein Einsatz dort und beginnt beim neuen Plug (Verbrauch zählt
  über die Statistik des Plugs im jeweiligen Zeitraum). Der heutige Name aus dem Plug (`002-01_C_HZ_MAN_Konvektor01`)
  entfällt mit der Umstellung (L6).
- **Messwerte** behalten ihre Endungen: `sensor.p_017_leistung`, `sensor.p_017_energie`, `sensor.t_008_temperatur`,
  `_feuchte`, `_batterie`, `binary_sensor.k_005_tuer` (wie §3).
- **Umstellung Container für Container:** Die Integration baut Regeln und Vorschau; Herbert stellt jeden Container mit
  einem Klick selbst um (Übernehmen, Rückgängig) und prüft ihn danach. Keine Umstellung aller Container in einem Schritt.

Offen (vor .02 Namen und .06 Umstellung, Herbert entscheidet – Stand 07.12.2026 nachts):
- **Fremdcontainer:** bleiben je Baustelle (`C-STRA-01`) und scheiden beim Abziehen aus – wie im Inventar-Bauplan.
- **Gerät tauschen/umstecken und Rolle ändern** ohne Abziehen (L5, noch offen): Knöpfe am Gerät bzw. am Container.
- **Geräte ohne Schalter** (Fühler, Kontakte) erkennt die Integration über das HA-Gerät; ihre `statistik_ids` sind leer
  (kein Verbrauch).

## 10. Tests

- `tests/logik/test_einsatz.py`: Zeitraum-Schnitt (Gerät ∩ Container ∩ Zeitraum, offene Enden, angebrochene Stunden),
  Verbrauch eines abgezogenen Containers, Umzug innerhalb des Zeitraums (zwei Baustellen bekommen je ihren Teil), zwei
  offene Einsätze werden abgelehnt.
- `tests/logik/test_inventar.py`: Namensregeln §3 je Art, Nummernvergabe je Typ.
- Integration (SQLite und PostgreSQL): Aufbau 10 aus Aufbau 9, Abziehen mit Notprogramm und Unter-Eintrag, Rechnung mit
  Statistik einer gelöschten Entität, Abgleich bei Löschen in HA, Umbenennen mit Statistik-Erhalt.
- Panel und Browser: Abläufe wie im Mockup.
