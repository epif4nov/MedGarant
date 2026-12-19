from backend.app import agents, privacy
from backend.app.store import db
from concurrent.futures import ThreadPoolExecutor
import asyncio

pytest_plugins = ["tests.test_service"]


def test_double_send(roles):
    p, d, s = roles
    c = p.step(p.start(), "answers", answers=dict(text="Вымышленная жалоба"))
    with ThreadPoolExecutor(2) as pool:
        results = list(
            pool.map(
                lambda _: p.step(c, "send", confirm=True, key="repeatable"), range(2)
            )
        )
    assert results[0] == results[1]
    assert len(d.call("queue")["cases"]) == 1


def test_share():
    for _ in range(10):
        data = privacy.illustration()
        assert data["joined"] == 80 and 0 <= data["estimate"] <= 100


def test_knowledge():
    r = asyncio.run(
        agents.analyze(
            dict(text=agents.ANNA, zones=[dict(name="Правое колено", level=6)]),
            "multi",
            1,
        )
    )
    assert len(r["refs"]) == 2
    assert {x["status"] for x in r["refs"]} == {"учебный", "истёк"}
    assert all(v["count"] == 3 for v in r["votes"])


def test_consent_and_no_model(roles):
    p, d, s = roles
    c = d.step(d.step(p.submit(), "take"), "question", text="Уточните")
    c = p.step(c, "reply", manual=True, answers=dict(text="Тест", reply="Нет"))
    assert c["mode"] == "manual"
    assert not d.step(c, "take")["summary"]["runs"]
    with db() as sql:
        assert sql.one("SELECT count(*) FROM consents") == 3
