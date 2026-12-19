import hmac
import os
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone, timedelta
from typing import Literal
from fastapi import FastAPI, Depends, Header, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ConfigDict, Field
from .store import db, migrate, encode, digest, now, pin
from .agents import ANNA, Answers, analyze, alarm, PROFILES, settings
from .privacy import illustration
from .policy import bind, draft_ok, grant, public_document, route, seal, valid
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from evaluation.metrics import metrics, compare


@asynccontextmanager
async def startup(app):
    migrate()
    yield


app = FastAPI(
    title="МедГарант • учебная система",
    version="1.0",
    lifespan=startup,
    docs_url=None,
    redoc_url=None,
)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["127.0.0.1", "localhost", "[::1]", "testserver"],
)
P = "/api/v1"
limits = defaultdict(deque)


def check(test, msg="Действие недоступно", code=403):
    if not test:
        raise HTTPException(code, msg)


def rate(key, n):
    q = limits[key]
    while q and q[0] < time.monotonic() - 60:
        q.popleft()
    check(
        len(q) < n,
        "Много запросов. Повторите через минуту или обратитесь в регистратуру.",
        429,
    )
    q.append(time.monotonic())


@app.exception_handler(RequestValidationError)
async def validation(req, exc):
    return JSONResponse({"detail": "Проверьте значения и длину полей"}, 422)


@app.middleware("http")
async def protect(req: Request, call_next):
    length = req.headers.get("content-length", "0")
    if req.method == "POST" and (
        req.headers.get("sec-fetch-site") == "cross-site"
        or "application/json" not in req.headers.get("content-type", "")
        or not length.isdecimal()
        or len(length) > 6
        or int(length) > 60000
        or req.headers.get("transfer-encoding")
        or (
            req.headers.get("origin")
            and req.headers.get("origin") != str(req.base_url).rstrip("/")
        )
    ):
        return JSONResponse({"detail": "Запрос отклонён"}, 403)
    r = await call_next(req)
    r.headers.update(
        {
            "Cache-Control": "no-store",
            "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        }
    )
    return r


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Login(Strict):
    login: str = Field(max_length=16)
    password: str = Field(max_length=64)


class Start(Strict):
    mode: Literal["manual", "single", "multi"]
    localModels: bool = False
    example: bool = False
    consent: bool
    ai: bool


class Input(Strict):
    v: int = Field(ge=1)
    key: str = Field(min_length=5, max_length=80)
    answers: Answers | None = None
    text: str = Field(default="", max_length=500)
    profile: str = Field(default="", max_length=60)
    slot: str = Field(default="", max_length=60)
    fault: Literal[
        "",
        "delay",
        "delivery",
        "invalid",
        "tamper",
        "timeout",
        "json",
        "source",
        "omit",
        "empty",
        "kb",
        "full",
    ] = ""
    manual: bool = False
    fact: int | None = Field(default=None, ge=0, lt=100)
    correction: str = Field(default="", max_length=300)
    reviewSummary: bool = False
    resume: Literal[
        "", "text", "zones", "injury", "duration", "note", "edit", "mismatch", "summary"
    ] = ""
    confirm: bool = False
    password: str = Field(default="", max_length=64)


class Common(BaseModel):
    id: str
    v: int
    state: str
    created: str
    delivery: str
    booking: str
    slot: str
    issue: bool
    escalated: bool
    overdue: bool
    history: list
    failure: bool = False
    waitingMinutes: int = 0


class Patient(Common):
    localModels: bool = False
    mode: str
    example: bool
    answers: Answers
    summary: dict
    doc: dict | None
    doctor: str
    dialogue: list
    instruction: str
    valid: bool
    confirmed: bool
    providers: list
    resume: str = ""
    confirmations: list = []


class Doctor(Patient):
    versions: list
    docs: list
    canSign: bool
    patient: str
    review: str
    analyses: list
    edits: list = []
    signMethod: str | None = None
    recheck: bool = False
    chosenProfile: str = ""
    signErrors: list = []
    reason: str = ""


def uid():
    return secrets.token_hex(8)


@app.get("/health")
def health():
    with db() as s:
        return {"ok": s.one("SELECT MAX(v) FROM migrations") == 3}


@app.post(P + "/sessions")
def login(x: Login):
    rate("login", 90)
    with db(True) as s:
        check(
            hmac.compare_digest(
                s.one("SELECT pin FROM users WHERE uid=?", x.login) or "-",
                pin(x.login, x.password),
            ),
            "Неверный код или логин",
            401,
        )
        token = secrets.token_urlsafe(32)
        s.sql("DELETE FROM sessions WHERE expires<?", now())
        s.sql(
            "INSERT INTO sessions VALUES(?,?,?)",
            digest(token),
            x.login,
            (datetime.now(timezone.utc) + timedelta(hours=6)).isoformat(),
        )
        return {"token": token}


def auth(authorization: str = Header("")):
    check(authorization.startswith("Bearer "), "Войдите заново", 401)
    with db() as s:
        users = s.all(
            "SELECT info FROM users JOIN sessions USING(uid) WHERE token=? AND expires>?",
            digest(authorization.removeprefix("Bearer ")),
            now(),
        )
        check(users, "Войдите заново", 401)
        return users[0]


@app.post(P + "/logout")
def logout(authorization: str = Header(""), u=Depends(auth)):
    with db(True) as s:
        s.sql(
            "DELETE FROM sessions WHERE token=?",
            digest(authorization.removeprefix("Bearer ")),
        )
    return {"ok": True}


def allowed(c, u):
    if c["org"] != u["org"]:
        return False
    if u["role"] == "patient":
        return c["owner"] == u["id"]
    if u["role"] == "staff":
        return c["delivery"] != "none"
    return c["delivery"] == "ok" and c["assigned"] in ("", u["id"])


def get(s, cid, u):
    rows = s.all("SELECT body FROM cases WHERE id=?", cid)
    check(rows and allowed(rows[0], u), "Карточка недоступна", 404)
    return rows[0]


def visible(s, c, u):
    role = u["role"]
    sla = int(os.getenv("SLA_MIN", "30")) * 60
    due = (
        c["state"] in ("queued", "review", "question", "answered", "draftDoc", "ready")
        and (
            datetime.now(timezone.utc) - datetime.fromisoformat(c["changed"])
        ).total_seconds()
        > sla
    )
    failures = s.sql(
        "SELECT occurred,cause,resolved FROM sign_failures WHERE cid=? ORDER BY occurred DESC",
        c["id"],
    ).fetchall()
    fields = dict(
        c,
        overdue=due,
        waitingMinutes=max(
            0,
            int(
                (
                    datetime.now(timezone.utc) - datetime.fromisoformat(c["changed"])
                ).total_seconds()
                // 60
            ),
        ),
        failure=any(not f[2] for f in failures)
        or c["delivery"] in ("pending", "failed"),
    )
    if role == "staff":
        return Common(**fields).model_dump()
    d = c["docs"][-1] if c["docs"] else None
    good = c["state"] in ("signed", "visited") and valid(s, c, d)
    method = route(s, c) if role == "doctor" else None
    ready = c["state"] == "ready" and role == "doctor" and c["assigned"] == u["id"]
    intact = draft_ok(s, c, d) if ready else False
    fields.update(
        doc=(public_document(d) if good else None) if role == "patient" else d,
        valid=good,
        signMethod=method,
        recheck=ready and not intact,
        canSign=bool(ready and intact and method),
        signErrors=[dict(at=f[0], cause=f[1], resolved=bool(f[2])) for f in failures],
        providers=[]
        if c["mode"] == "manual"
        else [
            "local" if c.get("localModels") else settings(k)[0]
            for k in (
                ["interview"]
                if c["mode"] == "single"
                else ["interview", "critic", "analyst"]
            )
        ],
    )
    if role == "patient":
        fields["failure"] = False
        fields["summary"] = {
            k: v
            for k, v in c["summary"].items()
            if k in ("facts", "warnings", "chart", "failed", "question")
        }
        return Patient(**fields).model_dump()
    return Doctor(**fields).model_dump()


def consent(s, u, kind, choice, cid=None):
    s.sql(
        "INSERT INTO consents VALUES(?,?,?)",
        uid(),
        u["id"],
        encode(dict(type=kind, version="1.0", choice=choice, at=now(), cid=cid)),
    )


def save(s, c, u, event, action):
    prev = c["v"]
    c["v"] += 1
    t = now()
    if action not in ("feedback", "escalate", "resolve", "annotate", "route"):
        c["changed"] = t
    entry = dict(at=t, event=event, action=action, v=c["v"], role=u["role"])
    c["history"].append(entry)
    audit = dict(
        entry,
        actor=u["id"],
        id=c["id"],
        agents=c["summary"].get("runs", []) if action in ("answers", "reply") else [],
        assessment=c["summary"].get("v"),
        document=c["docs"][-1]["version"] if c["docs"] else None,
        refs=[r["id"] + "@" + r["version"] for r in c["summary"].get("refs", [])],
        verified=not c["summary"].get("warnings"),
    )
    s.sql("INSERT INTO events VALUES(?,?,?)", uid(), c["id"], encode(audit))
    if prev:
        check(
            s.sql(
                "UPDATE cases SET body=?,v=? WHERE id=? AND v=?",
                encode(c),
                c["v"],
                c["id"],
                prev,
            ).rowcount
            == 1,
            "Обновите карточку",
            409,
        )
    else:
        s.sql(
            "INSERT INTO cases VALUES(?,?,?,?,?)",
            c["id"],
            c["owner"],
            c["org"],
            c["v"],
            encode(c),
        )
    return visible(s, c, u)


@app.post(P + "/consents")
def start(x: Start, u=Depends(auth)):
    check(u["role"] == "patient")
    check((x.mode == "manual") != x.ai, "Подтвердите выбранный режим", 422)
    with db(True) as s:
        cid = uid() if x.consent else None
        consent(s, u, "data", x.consent, cid)
        consent(s, u, "ai", x.ai and x.consent, cid)
        if not x.consent:
            return None
        check(not x.example or u["id"] == "anna")
        c = dict(
            id=cid,
            owner=u["id"],
            org=u["org"],
            patient=u["name"],
            v=0,
            state="draft",
            mode=x.mode,
            localModels=x.localModels and x.ai,
            example=x.example,
            answers=Answers(text=ANNA if x.example else "").model_dump(),
            summary={},
            history=[],
            versions=[],
            docs=[],
            analyses=[],
            doctor="",
            assigned="",
            created=now(),
            delivery="none",
            booking="none",
            slot="",
            issue=False,
            escalated=False,
            dialogue=[],
            instruction="",
            review="",
            confirmed=False,
        )
        result = save(s, c, u, "Начато обращение", "start")
        grant(s, c)
        return result


@app.get(P + "/cases")
@app.get(P + "/queue")
def listing(u=Depends(auth)):
    with db() as s:
        cases = [
            visible(s, c, u)
            for c in s.all("SELECT body FROM cases WHERE org=?", u["org"])
            if allowed(c, u)
        ]
        return dict(
            user=u,
            cases=sorted(cases, key=lambda x: x["history"][-1]["at"], reverse=True)
            if u["role"] == "patient"
            else sorted(cases, key=lambda x: (x["state"] == "visited", x["created"])),
            profiles=PROFILES,
            sla=int(os.getenv("SLA_MIN", "30")),
        )


@app.get(P + "/cases/{cid}")
@app.get(P + "/cases/{cid}/status")
@app.get(P + "/cases/{cid}/summary")
def detail(cid: str, u=Depends(auth)):
    with db() as s:
        return visible(s, get(s, cid, u), u)


@app.get(P + "/schedule")
def schedule(full: bool = False, u=Depends(auth)):
    check(u["role"] == "patient")
    with db() as s:
        return (
            []
            if full
            else [
                x[0]
                for x in s.sql(
                    "SELECT at FROM slots WHERE cid IS NULL AND at>? ORDER BY at", now()
                ).fetchall()
            ]
        )


@app.post(P + "/schedule/{cid}")
def availability(cid: str, full: bool = False, u=Depends(auth)):
    check(u["role"] == "patient")
    with db(True) as s:
        case = get(s, cid, u)
        check(case["state"] == "signed" and valid(s, case, case["docs"][-1]))
        slots = (
            []
            if full
            else [
                row[0]
                for row in s.sql(
                    "SELECT at FROM slots WHERE cid IS NULL AND at>? ORDER BY at", now()
                ).fetchall()
            ]
        )
        kind = "simulation" if full else "available" if slots else "empty"
        s.sql(
            "INSERT INTO schedule_checks VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
            cid,
            case["docs"][-1]["version"],
            kind,
            now(),
        )
        return slots


class Work(Strict):
    elapsed: int = Field(ge=100, le=15000, strict=True)


@app.post(P + "/work/{cid}")
def work(cid: str, x: Work, u=Depends(auth)):
    check(u["role"] == "doctor")
    with db(True) as s:
        case = get(s, cid, u)
        check(case["assigned"] == u["id"])
        # Limit overlapping windows and never include the patient's response time.
        if case["state"] not in ("review", "ready", "draftDoc"):
            return {"tracked": False}
        stamp = now()
        baseline = max(
            s.one("SELECT last_at FROM work_time WHERE cid=?", cid) or case["changed"],
            case["changed"],
        )
        elapsed = max(
            0,
            int(
                1000
                * (
                    datetime.fromisoformat(stamp) - datetime.fromisoformat(baseline)
                ).total_seconds()
            ),
        )
        s.sql(
            "INSERT INTO work_time VALUES(?,?,?) ON CONFLICT(cid) DO UPDATE SET last_at=excluded.last_at,measured_ms=work_time.measured_ms+excluded.measured_ms",
            cid,
            stamp,
            min(elapsed, x.elapsed),
        )
        return {"tracked": True}


@app.get(P + "/audit/{cid}")
def audit(cid: str, u=Depends(auth)):
    with db() as s:
        get(s, cid, u)
        check(u["role"] == "doctor")
        records = s.all("SELECT entry FROM events WHERE cid=?", cid)
        for t, actor, v, cause in s.sql(
            "SELECT occurred,actor,revision,cause FROM sign_failures WHERE cid=?", cid
        ).fetchall():
            records.append(
                dict(
                    at=t,
                    actor=actor,
                    v=v,
                    role="doctor",
                    action="sign_rejected",
                    event=cause,
                    verified=False,
                )
            )
        return sorted(records, key=lambda e: e["at"])


@app.get(P + "/metrics")
def report(u=Depends(auth)):
    check(u["role"] == "staff")
    with db() as s:
        runs = s.all("SELECT report FROM evaluations")
        cases = [
            c
            for c in s.all("SELECT body FROM cases WHERE org=?", u["org"])
            if allowed(c, u)
        ]
        return dict(
            events=metrics(
                cases,
                s.sql("SELECT cid,kind FROM schedule_checks").fetchall(),
                dict(s.sql("SELECT cid,measured_ms FROM work_time").fetchall()),
            ),
            privacy=illustration(),
            run=max(runs, key=lambda r: r["at"]) if runs else None,
        )


@app.post(P + "/metrics/run")
async def run(local: bool = False, u=Depends(auth)):
    check(u["role"] == "staff")
    rate("run", 5)
    result = await compare(local=local)
    with db(True) as s:
        s.sql("INSERT INTO evaluations VALUES(?,?)", uid(), encode(result))
    return result


def deliver(c, fault):
    if fault in ("delivery", "delay"):
        c.update(delivery="pending" if fault == "delay" else "failed", state="pending")
        return "Ожидаем подтверждения" if fault == "delay" else "Не удалось доставить"
    c.update(delivery="ok", state="queued")
    return "Получено поликлиникой"


def doctor(c, x, u, action, s):
    state = c["state"]
    if action == "exam_done":
        check(state == "exam" and c["assigned"] == u["id"] and x.confirm)
        c.update(state="review", instruction="")
        return "Очный осмотр состоялся в симуляторе"
    if action == "take":
        check(
            state in ("queued", "answered", "review") and c["assigned"] in ("", u["id"])
        )
        c.update(assigned=u["id"], doctor=u["name"], state="review")
        return "Терапевт рассматривает обращение"
    check(c["assigned"] == u["id"])
    if action == "correct":
        check(state == "signed" and x.text and c["booking"] in ("none", "cancelled"))
        c.update(state="review", review=x.text, reason=x.text, instruction="")
        return "Начата повторная проверка"
    if action == "return":
        check(state in ("draftDoc", "ready") and x.text)
        c.update(state="review", review=x.text, reason=x.text)
        return "Проект возвращён на доработку"
    if action == "annotate":
        check(state == "review")
        facts = c["summary"]["facts"]
        check(
            x.fact is not None and x.fact < len(facts) and x.correction and x.text,
            "Выберите факт, введите правку и основание",
            422,
        )
        f = facts[x.fact]
        c.setdefault("edits", []).append(
            dict(
                source=f["source"],
                key=f["key"],
                original=f["value"],
                value=x.correction,
                reason=x.text,
                author=u["name"],
                at=now(),
                v=c["v"] + 1,
                sourceVersion=f["v"],
            )
        )
        return "Врач уточнил резюме"
    if action in ("question", "exam", "referral", "route"):
        check(state == "review", "Этот этап уже завершён. Используйте новую версию")
        check(x.text, "Заполните основание или вопрос", 422)
        if action == "question":
            c["dialogue"].append(dict(question=x.text, reply="", at=now()))
            c.update(state="question")
            return "Нужен ответ пациента"
        if action == "exam":
            c.update(state="exam", instruction=x.text)
            return "Врач приглашает на очный осмотр"
        if action == "route":
            check(x.profile in PROFILES, "Выберите новый профиль", 422)
            c.update(review=x.profile + " · " + x.text, chosenProfile=x.profile)
            return "Маршрут пересмотрен врачом"
        check(x.profile in PROFILES, "Выберите профиль", 422)
        c["docs"].append(
            dict(
                id=c["id"],
                version=len(c["docs"]) + 1,
                author=u["name"],
                signer=u["id"],
                org="Учебная поликлиника № 1",
                profile=x.profile,
                basis=x.text,
                date=now(),
                reason=c.get("reason", c["review"]),
                binding=bind(c),
                method=route(s, c),
                status="Проект",
            )
        )
        c.update(state="draftDoc", chosenProfile=x.profile)
        return "Проект на проверке"
    check(c["docs"])
    d = c["docs"][-1]
    if action == "decision":
        check(state == "draftDoc" and x.confirm and d["signer"] == u["id"])
        check(
            d.get("binding") == bind(c) and d.get("method") == route(s, c),
            "Запросите доработку документа и повторите проверку",
            409,
        )
        d.update(status="Проверен", decision=now())
        d["sealDraft"] = seal(s, d)
        c.update(state="ready")
        return "Решение проверено врачом"
    check(
        action == "sign"
        and state == "ready"
        and route(s, c) is not None
        and x.confirm
        and d["signer"] == u["id"]
    )
    rate("sign" + u["id"], 25)
    check(
        hmac.compare_digest(
            s.one("SELECT pin FROM users WHERE uid=?", u["id"]),
            pin(u["id"], x.password),
        ),
        "Неверный учебный код",
    )
    if x.fault == "tamper":
        d["basis"] += "!"
    check(draft_ok(s, c, d), "Проект изменился. Подпись отклонена", 409)
    d.pop("sealDraft")
    d.update(status="Подписано в учебном режиме", signed=now())
    d["seal"] = "invalid" if x.fault == "invalid" else seal(s, d)
    check(valid(s, c, d), "Проверка подписи не пройдена", 409)
    s.sql(
        "UPDATE sign_failures SET resolved=? WHERE cid=? AND resolved IS NULL",
        now(),
        c["id"],
    )
    c.update(state="signed", instruction="Выберите время приёма")
    return "Подписано учебное направление"


def book(c, x, action, s):
    check(c["state"] == "signed" and valid(s, c, c["docs"][-1]))
    if action == "cancel":
        check(c["booking"] in ("booked", "waiting"))
        s.sql("UPDATE slots SET cid=NULL WHERE cid=?", c["id"])
        c.update(slot="", booking="cancelled")
        return "Запись отменена"
    if action == "wait":
        check(c["booking"] != "booked")
        c.update(booking="waiting")
        return "В листе ожидания"
    check(x.slot > now() and x.slot != c["slot"], "Выберите другое время", 409)
    s.sql("UPDATE slots SET cid=NULL WHERE cid=?", c["id"])
    check(
        s.sql(
            "UPDATE slots SET cid=? WHERE at=? AND cid IS NULL", c["id"], x.slot
        ).rowcount
        == 1,
        "Время занято. Обновите список",
        409,
    )
    event = "Запись перенесена" if c["slot"] else "Запись подтверждена"
    c.update(slot=x.slot, booking="booked")
    return event


Action = Literal[
    "answers",
    "checkpoint",
    "resolve",
    "annotate",
    "manual",
    "send",
    "retry",
    "reply",
    "feedback",
    "take",
    "question",
    "exam",
    "exam_done",
    "route",
    "referral",
    "return",
    "decision",
    "sign",
    "correct",
    "book",
    "wait",
    "cancel",
    "visit",
    "escalate",
    "alarm",
]


@app.post(P + "/cases/{cid}/{action}")
async def update(cid: str, action: Action, x: Input, u=Depends(auth)):
    role = u["role"]
    request_id = digest(u["id"] + ":" + x.key)
    fingerprint = digest(encode([cid, action, x.model_dump(exclude={"password"})]))

    def load(s):
        c = get(s, cid, u)
        prev = s.one("SELECT bodyhash FROM requests WHERE id=?", request_id)
        if prev:
            check(prev == fingerprint, "Повторите действие с новым ключом", 409)
        else:
            check(x.v == c["v"], "Карточка изменилась. Обновите страницу", 409)
        return c, prev

    analysis = None
    if action in ("answers", "reply", "manual", "checkpoint"):
        check(role == "patient" and x.answers)
        with db() as s:
            old, prev = load(s)
            if prev:
                return visible(s, old, u)
            check(old["state"] == ("question" if action == "reply" else "draft"))
            if action == "reply":
                check(bool(x.answers.text), "Нужен текст жалобы", 422)
            chart = s.all("SELECT entries FROM charts WHERE uid=?", u["id"])
        data = x.answers.model_dump()
        if action == "reply" and not alarm(data):
            check(x.answers.reply, "Добавьте ответ", 422)
        if action == "checkpoint" and not alarm(data):
            analysis = {}
        elif not alarm(data):
            mode = (
                "manual"
                if action == "manual" or (action == "reply" and x.manual)
                else old["mode"]
            )
            if mode != "manual":
                rate("ai" + u["id"], 60)
            analysis = await analyze(
                data,
                mode,
                x.v + 1,
                x.fault,
                chart[0] if chart else [],
                local=old.get("localModels", False),
            )
    with db(True) as s:
        c, prev = load(s)
        if prev:
            return visible(s, c, u)
        if action == "alarm" or (
            action in ("answers", "reply", "manual", "checkpoint") and analysis is None
        ):
            check(role == "patient" and c["state"] in ("draft", "question"))
            c.update(state="alarm")
            event = "Учебная тревога • опрос остановлен"
        elif action == "checkpoint":
            check(x.resume and x.resume != "summary", "Недопустимый этап опроса", 422)
            if c["summary"]:
                c["versions"].append(
                    dict(
                        answers=c["answers"], v=c["summary"]["v"], at=c["summary"]["at"]
                    )
                )
                c["analyses"].append(dict(c["summary"], stale=True))
            c.update(answers=data, summary={}, resume=x.resume, confirmed=False)
            event = "Сохранён черновик"
        elif action in ("answers", "reply", "manual"):
            if action == "manual" or (action == "reply" and x.manual):
                check(x.confirm or action == "reply")
                consent(s, u, "ai", False, cid)
                c["mode"] = "manual"
                c["localModels"] = False
            if c["summary"]:
                c["versions"].append(
                    dict(
                        answers=c["answers"], v=c["summary"]["v"], at=c["summary"]["at"]
                    )
                )
                c["analyses"].append(dict(c["summary"], stale=True))
            previous = c["answers"]
            if (
                (x.reviewSummary or action == "reply")
                and c["summary"]
                and data != previous
            ):
                c.setdefault("revisions", []).append(
                    dict(
                        at=now(),
                        v=c["v"] + 1,
                        fields=[
                            k
                            for k in data
                            if k != "reply" and previous.get(k) != data[k]
                        ],
                    )
                )
            c.update(answers=data, summary=analysis, confirmed=False, resume=x.resume)
            if action == "answers":
                q = analysis["question"]
                flow = ["text", "zones", "duration", "injury", "note"]
                if not data["mismatch"] and any(
                    "различаются" in w for w in analysis["warnings"]
                ):
                    c["resume"] = "mismatch"
                elif (
                    c["mode"] == "manual"
                    or x.resume == "edit"
                    or q == "done"
                    or (x.resume in flow and flow.index(q) <= flow.index(x.resume))
                ):
                    c["resume"] = "summary"
                else:
                    c["resume"] = q
            if action == "manual":
                c["resume"] = "text"
            event = "Ответы сохранены"
            if action == "reply":
                c["dialogue"][-1].update(reply=x.answers.reply, answered=now())
                c.update(state="answered", confirmed=True)
                c.setdefault("confirmations", []).append(
                    dict(v=analysis["v"], at=now(), by=u["id"])
                )
                event = "Получен ответ на уточнение"
        elif action == "send":
            check(
                role == "patient"
                and c["state"] == "draft"
                and x.confirm
                and c["summary"]
                and c["answers"]["text"]
            )
            c["confirmed"] = True
            c.setdefault("confirmations", []).append(
                dict(v=c["summary"]["v"], at=now(), by=u["id"])
            )
            event = deliver(c, x.fault)
        elif action == "retry":
            check(role in ("staff", "patient") and c["state"] == "pending")
            event = deliver(c, "")
        elif action == "feedback":
            check(role == "patient" and c["delivery"] == "ok")
            c["issue"] = True
            c["escalated"] = False
            event = (
                "Запрошено повторное рассмотрение"
                if x.confirm
                else "Сообщение об ошибке"
            )
        elif action == "resolve":
            check(role == "staff" and c["issue"] and c["escalated"] and x.confirm)
            c.update(issue=False, escalated=False)
            event = "Координатор подтвердил разбор обращения"
        elif action in ("book", "wait", "cancel"):
            check(role == "patient")
            event = book(c, x, action, s)
        elif action == "visit":
            check(
                role == "staff"
                and c["state"] == "signed"
                and c["booking"] == "booked"
                and valid(s, c, c["docs"][-1])
                and s.one("SELECT cid FROM slots WHERE at=?", c["slot"]) == cid
                and x.confirm
            )
            c.update(
                state="visited",
                booking="visited",
                instruction="Учебный маршрут завершён",
            )
            event = "Приём состоялся"
        elif action == "escalate":
            check(role == "staff")
            c["escalated"] = True
            event = "Передано старшему координатору"
        else:
            check(role == "doctor")
            try:
                event = doctor(c, x, u, action, s)
            except HTTPException as error:
                if (
                    action != "sign"
                    or c["assigned"] != u["id"]
                    or c["state"] != "ready"
                ):
                    raise
                # Failed verification never writes back the modified in-memory document.
                s.sql(
                    "INSERT INTO sign_failures VALUES(?,?,?,?,?,?,NULL)",
                    uid(),
                    cid,
                    now(),
                    u["id"],
                    c["v"],
                    str(error.detail),
                )
                return JSONResponse({"detail": error.detail}, error.status_code)
        s.sql("INSERT INTO requests VALUES(?,?,?)", request_id, cid, fingerprint)
        return save(s, c, u, event, action)


app.mount(
    "/", StaticFiles(directory="frontend/dist", html=True, check_dir=False), name="ui"
)
