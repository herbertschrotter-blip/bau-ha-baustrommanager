"""Etappe L (docs/bauplan-einsatz.md): Einsätze mit Zeitraum – ein Container, der die Baustelle verlässt, zählt bis zum
Abziehen weiter in Auswertung, Rangliste und Abrechnung; ein in HA gelöschter Container bekommt seinen Einsatz beendet."""

from datetime import datetime, timedelta

from sqlalchemy import inspect, insert, select

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.baustelle.auswertung import quelle
from custom_components.baustelle.db import DATA_DB
from custom_components.baustelle.db import schema as s
from custom_components.baustelle.db.stammdaten import GRUND_IN_HA_GELOESCHT
from custom_components.baustelle.db.statistik import abgezogen_id, async_aus_datenbank

from .conftest import C1, C2, HK2

T0 = datetime(2026, 9, 29, 8, 0, tzinfo=dt_util.UTC)


async def _vorbereiten(hass: HomeAssistant, baustelle) -> None:
    """C2 im Inventar mit offenem Einsatz und einem Plug; drei Minuten Verbrauch von HK2, danach nur Standby."""
    db = hass.data[DATA_DB]

    def arbeit(v):
        v.execute(insert(s.container).values(id="c-2", nr=2, art="MAN", status="aktiv", angelegt=T0 - timedelta(days=30)))
        v.execute(insert(s.container_einsatz).values(container_id="c-2", von=T0 - timedelta(days=30), baustelle_id=baustelle.entry_id,
                                                     bereich_id=C2, rolle="MAN"))
        v.execute(insert(s.ausruestung).values(id="a-1", typ="PLUG", status="aktiv", angelegt=T0 - timedelta(days=30)))
        v.execute(insert(s.ausruestung_einsatz).values(ausruestung_id="a-1", von=T0 - timedelta(days=30), container_id="c-2", geraet_id=HK2))
        for i, wh in enumerate((200.0, 150.0, 100.0, 0.2, 0.1)):   # 0.2/0.1 Wh: Standby, kein Verbrauch
            v.execute(insert(s.geraet_minute).values(geraet_id=HK2, zeit=T0 + timedelta(minutes=i), baustelle_id=baustelle.entry_id,
                                                    dauer_s=60, sekunden_ein=60, energie_wh=wh, quelle="ha"))
    await db.async_ausfuehren(arbeit)


async def test_aufbau_12_spalten(hass: HomeAssistant, baustelle) -> None:
    await hass.async_block_till_done()

    def spalten(v):
        return {t: {c["name"] for c in inspect(v).get_columns(t)} for t in ("container_einsatz", "ausruestung", "ausruestung_einsatz")}
    sp = await hass.data[DATA_DB].async_ausfuehren(spalten)
    assert {"rolle", "grund_ende"} <= sp["container_einsatz"] and "nr" in sp["ausruestung"] and "statistik_ids" in sp["ausruestung_einsatz"]


async def test_aufbau_12_nachgezogen(hass: HomeAssistant) -> None:
    """Aufbau 11 → 12: Spalten kommen dazu, alte Einsätze bleiben leer, wiederholbar."""
    from pathlib import Path   # noqa: PLC0415

    from sqlalchemy import create_engine, delete, text   # noqa: PLC0415

    from custom_components.baustelle.db import DATEI   # noqa: PLC0415
    from custom_components.baustelle.db.migration import EINSATZ_SPALTEN, _schritt_12, migrieren   # noqa: PLC0415
    from custom_components.baustelle.db.schema import SCHEMA_VERSION   # noqa: PLC0415

    from .conftest import TEST_PG, pg_url   # noqa: PLC0415
    pfad = Path(hass.config.path(DATEI))
    pfad.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(pg_url() if TEST_PG else f"sqlite:///{pfad}")
    try:
        assert migrieren(engine, None if TEST_PG else pfad) == SCHEMA_VERSION == 12
        with engine.begin() as v:   # zurück auf Aufbau 11 mit einem alten Einsatz
            for tabelle, spalte, _typ in EINSATZ_SPALTEN:
                v.execute(text(f'ALTER TABLE "{tabelle}" DROP COLUMN "{spalte}"'))
            v.execute(delete(s.schema_version).where(s.schema_version.c.version == 12))
            v.execute(text("INSERT INTO container_einsatz (container_id, von, baustelle_id) VALUES ('alt', '2026-10-01 00:00:00', 'b')"))
        assert migrieren(engine, None if TEST_PG else pfad) == SCHEMA_VERSION
        with engine.begin() as v:
            assert v.execute(text("SELECT rolle, grund_ende FROM container_einsatz WHERE container_id = 'alt'")).one() == (None, None)
            _schritt_12(v)   # wiederholt: ändert nichts
    finally:
        engine.dispose()


async def test_in_ha_geloescht_endet_mit_letztem_verbrauch_und_zaehlt_weiter(hass: HomeAssistant, baustelle) -> None:
    await hass.async_block_till_done()
    await _vorbereiten(hass, baustelle)
    # Container in HA löschen (am BSM vorbei): Gerät und Bereich
    assert hass.config_entries.async_remove_subentry(baustelle, HK2)
    await hass.async_block_till_done()
    assert hass.config_entries.async_remove_subentry(baustelle, C2)
    await hass.async_block_till_done()
    db = hass.data[DATA_DB]

    def lesen(v):
        return (v.execute(select(s.container_einsatz).where(s.container_einsatz.c.container_id == "c-2")).one(),
                v.execute(select(s.ausruestung_einsatz).where(s.ausruestung_einsatz.c.ausruestung_id == "a-1")).one())
    ce, ae = await db.async_ausfuehren(lesen)
    ende = T0 + timedelta(minutes=3)   # Ende der letzten Minute mit Verbrauch (100 Wh um 08:02)
    assert dt_util.as_utc(ce.bis if ce.bis.tzinfo else ce.bis.replace(tzinfo=dt_util.UTC)) == ende
    assert ce.grund_ende == GRUND_IN_HA_GELOESCHT and ce.rolle == "MAN"
    assert ae.bis is not None

    st = baustelle.runtime_data
    assert C2 in st.abgezogen and datetime.fromisoformat(st.abgezogen[C2]["bis"]) == ende
    q = quelle(hass, baustelle)
    b = next(x for x in q.bereiche if x["id"] == C2)
    assert b["abgezogen"] == st.abgezogen[C2]["bis"] and q.energie_ids(C2) == [abgezogen_id(C2, "energie")]
    assert C1 in {x["id"] for x in q.bereiche} and not next(x for x in q.bereiche if x["id"] == C1).get("abgezogen")

    # Verbrauch bis zum Abziehen kommt aus der eigenen Datenbank
    ergebnis, rest = await async_aus_datenbank(hass, {abgezogen_id(C2, "energie")}, T0 - timedelta(hours=1), T0 + timedelta(hours=2), "hour")
    assert not rest
    assert round(sum(x["change"] for x in ergebnis[abgezogen_id(C2, "energie")]), 4) == 0.4503


async def test_rangliste_und_abrechnung_mit_abgezogenem(hass: HomeAssistant, baustelle, hass_ws_client) -> None:
    await hass.async_block_till_done()
    await _vorbereiten(hass, baustelle)
    assert hass.config_entries.async_remove_subentry(baustelle, HK2)
    await hass.async_block_till_done()
    assert hass.config_entries.async_remove_subentry(baustelle, C2)
    await hass.async_block_till_done()
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "baustelle/auswertung", "entry_id": baustelle.entry_id, "zeitraum": "Tag"})
    antwort = await ws.receive_json()
    assert antwort["success"], antwort
    rang = {c["bereich"]: c for c in antwort["result"]["rangliste"]}
    assert C2 in rang and rang[C2]["abgezogen"] and round(rang[C2]["kwh"], 2) == 0.45
    await ws.send_json({"id": 2, "type": "baustelle/abrechnung", "entry_id": baustelle.entry_id, "zeitraum": "Tag"})
    antwort = await ws.receive_json()
    assert antwort["success"], antwort
    container = [c for f in antwort["result"]["firmen"] for c in f["container"]]
    assert any(c["bereich"] == C2 and c.get("abgezogen") for c in container)


async def test_expertenmodus_global(hass: HomeAssistant, baustelle, hass_ws_client, hass_admin_user) -> None:
    """Expertenmodus (Mockup experte.html): einmal global für die Integration, ändern nur Admins, bleibt gespeichert."""
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "baustelle/global"})
    assert (await ws.receive_json())["result"] == {"experte": False, "dashboard_standard": None}
    await ws.send_json({"id": 2, "type": "baustelle/global_setzen", "experte": True, "dashboard_standard": [{"id": "k-kosten", "g": "S"}]})
    antwort = await ws.receive_json()
    assert antwort["success"] and antwort["result"]["experte"] is True
    await ws.send_json({"id": 3, "type": "baustelle/global"})
    assert (await ws.receive_json())["result"]["dashboard_standard"] == [{"id": "k-kosten", "g": "S"}]
    hass_admin_user.groups = []   # kein Admin mehr
    await ws.send_json({"id": 4, "type": "baustelle/global_setzen", "experte": False})
    antwort = await ws.receive_json()
    assert not antwort["success"] and antwort["error"]["code"] == "unauthorized"


async def test_abziehen_und_wieder_anmelden(hass: HomeAssistant, baustelle, hass_ws_client) -> None:
    """Abziehen: Einsatz endet (Grund „abgezogen“), ein Gerät bleibt frei, der Bereich verschwindet in HA, der Verbrauch
    zählt weiter; Anmelden: derselbe Container bekommt auf der Baustelle einen neuen Einsatz mit Rolle, Nummer bleibt."""
    await hass.async_block_till_done()
    await _vorbereiten(hass, baustelle)
    db = hass.data[DATA_DB]

    def zweites_geraet(v):
        v.execute(insert(s.ausruestung).values(id="a-2", typ="TEMP", status="aktiv", angelegt=T0 - timedelta(days=30)))
        v.execute(insert(s.ausruestung_einsatz).values(ausruestung_id="a-2", von=T0 - timedelta(days=30), container_id="c-2"))
    await db.async_ausfuehren(zweites_geraet)
    ws = await hass_ws_client(hass)
    bis = dt_util.as_local(T0 + timedelta(minutes=10)).strftime("%Y-%m-%dT%H:%M")   # wie datetime-local der Seite: ohne Zone
    await ws.send_json({"id": 1, "type": "baustelle/inventar_aendern", "aktion": "container_abziehen", "container_id": "c-2",
                        "bis": bis, "bleiben": ["a-2"]})
    antwort = await ws.receive_json()
    assert antwort["success"], antwort
    await hass.async_block_till_done()
    assert C2 not in baustelle.subentries and HK2 not in baustelle.subentries

    def lesen(v):
        return (v.execute(select(s.container_einsatz).where(s.container_einsatz.c.container_id == "c-2")).all(),
                {r.ausruestung_id: r for r in v.execute(select(s.ausruestung_einsatz))})
    ce, ae = await db.async_ausfuehren(lesen)
    assert len(ce) == 1 and ce[0].grund_ende == "abgezogen"
    assert dt_util.as_utc(ce[0].bis if ce[0].bis.tzinfo else ce[0].bis.replace(tzinfo=dt_util.UTC)) == T0 + timedelta(minutes=10)
    assert ae["a-2"].bis is not None and ae["a-1"].bis is None and ae["a-1"].geraet_id is None   # bleibt hier / reist mit
    st = baustelle.runtime_data
    assert C2 in st.abgezogen
    # zweites Abziehen: kein laufender Einsatz
    await ws.send_json({"id": 2, "type": "baustelle/inventar_aendern", "aktion": "container_abziehen", "container_id": "c-2"})
    assert not (await ws.receive_json())["success"]

    # wieder anmelden (dieselbe Baustelle, neue Rolle)
    await ws.send_json({"id": 3, "type": "baustelle/container_vorschau", "entry_id": baustelle.entry_id, "art": "SAN", "container_id": "c-2"})
    v = (await ws.receive_json())["result"]
    assert not v["belegt"] and v["nummer"] == 2
    await ws.send_json({"id": 4, "type": "baustelle/container_neu", "entry_id": baustelle.entry_id, "art": "SAN", "container_id": "c-2", "name": "Sanitär"})
    antwort = await ws.receive_json()
    assert antwort["success"] and antwort["result"]["container_id"] == "c-2", antwort
    await hass.async_block_till_done()
    ce, _ae = await db.async_ausfuehren(lesen)
    assert len(ce) == 2 and [e.rolle for e in sorted(ce, key=lambda e: e.von)] == ["MAN", "SAN"] and sum(e.bis is None for e in ce) == 1
    # noch einmal anmelden geht nicht (steht schon auf der Baustelle)
    await ws.send_json({"id": 5, "type": "baustelle/container_neu", "entry_id": baustelle.entry_id, "art": "SAN", "container_id": "c-2", "name": "Sanitär 2"})
    assert not (await ws.receive_json())["success"]


async def test_nummern_und_heizkoerper_nachtragen(hass: HomeAssistant, baustelle) -> None:
    """Etappe L2: Bestand bekommt Inventarnummern (je Buchstabe, Reihenfolge der Anlage), jedes Heizgerät mit Plug im
    Inventar einen eigenen Heizkörper-Eintrag (H-NNN) am selben Gerät; zweimal nachtragen ändert nichts. Die Vorschau
    benennt danach Plug, Messwerte und Heizkörper nach ihren Nummern."""
    from custom_components.baustelle.db.inventar import nachtragen   # noqa: PLC0415
    from custom_components.baustelle.inventar import async_vorschau   # noqa: PLC0415

    await hass.async_block_till_done()
    await _vorbereiten(hass, baustelle)
    db = hass.data[DATA_DB]
    jetzt = dt_util.utcnow()
    erst = await db.async_ausfuehren(lambda v: nachtragen(v, jetzt))
    assert erst == {"verbraucher": 1, "nummern": 2}
    assert await db.async_ausfuehren(lambda v: nachtragen(v, jetzt)) == {"verbraucher": 0, "nummern": 0}

    def lesen(v):
        a = {r.id: dict(r._mapping) for r in v.execute(select(s.ausruestung))}
        e = [dict(r._mapping) for r in v.execute(select(s.ausruestung_einsatz))]
        return a, e
    ausr, einsaetze = await db.async_ausfuehren(lesen)
    assert ausr["a-1"]["nr"] == 1
    hz = next(x for x in ausr.values() if x["typ"] == "HZ")
    assert hz["nr"] == 1 and hz["kennung"] is None
    hz_einsatz = next(e for e in einsaetze if e["ausruestung_id"] == hz["id"])
    assert (hz_einsatz["container_id"], hz_einsatz["geraet_id"], hz_einsatz["bis"]) == ("c-2", HK2, None)

    eingabe, v = await async_vorschau(hass, db, "c-2")
    plug = next(p for p in eingabe["plugs"] if p["geraet_id"] == HK2)
    assert (plug["nr"], plug["verbraucher_nr"]) == (1, 1)
    neu = {s_["ziel"]: s_["neu"] for s_ in v["schritte"] if s_["ref"] == HK2}
    assert neu.get("unter_eintrag") == "H-001"
    assert any(s_["neu"] == "switch.p_001" for s_ in v["schritte"] if s_["ziel"] == "entitaet_id")
