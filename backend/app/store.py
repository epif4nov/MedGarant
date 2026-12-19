"""One serialized aggregate per referral pathway. Keep all effects in one transaction."""

import os
import json
import sqlite3
import hashlib
import secrets
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
from pathlib import Path


def now():
    return datetime.now(timezone.utc).isoformat()


def encode(v):
    return json.dumps(v, ensure_ascii=False, sort_keys=True)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def pin(user, password):
    return hashlib.pbkdf2_hmac(
        "sha256", password.encode(), ("demo:" + user).encode(), 120000
    ).hex()


class Store:
    def __init__(self, conn, pg):
        self.conn, self.pg = conn, pg

    def sql(self, s, *args):
        return self.conn.execute(s.replace("?", "%s") if self.pg else s, args)

    def one(self, s, *args):
        row = self.sql(s, *args).fetchone()
        return row[0] if row else None

    def all(self, s, *args):
        return [json.loads(row[0]) for row in self.sql(s, *args).fetchall()]

    def lock(self):
        if self.pg:
            self.sql("SELECT pg_advisory_xact_lock(76123)")


@contextmanager
def db(write=False):
    url = os.getenv("DATABASE_URL", "")
    if url:
        import psycopg

        c = psycopg.connect(url, connect_timeout=4)
    else:
        path = Path(os.getenv("DEMO_DB", "work/local.db"))
        path.parent.mkdir(parents=True, exist_ok=True)
        c = sqlite3.connect(path, timeout=12)
        c.execute("BEGIN IMMEDIATE" if write else "BEGIN")
    try:
        s = Store(c, bool(url))
        if write:
            s.lock()
        yield s
        c.commit()
    finally:
        c.close()


def migrate():
    with db(True) as s:
        backfill = False
        for path in sorted(Path("backend/app").glob("[0-9][0-9][0-9].sql")):
            if path.stem == "002":
                backfill = not s.one("SELECT v FROM migrations WHERE v=2")
            for stmt in path.read_text(encoding="utf8").split(";"):
                if stmt.strip():
                    s.sql(stmt)
        if backfill:
            from .policy import grant

            for case in s.all("SELECT body FROM cases WHERE owner='anna' AND org=1"):
                grant(s, case)
        s.sql(
            "INSERT INTO settings VALUES(?,?) ON CONFLICT DO NOTHING",
            "sign",
            secrets.token_hex(32),
        )
        for uid, pwd, name, role, org in [
            ("anna", "1111", "Анна", "patient", 1),
            ("ivan", "1122", "Иван", "patient", 1),
            ("doctor", "2222", "Елена Орлова", "doctor", 1),
            ("second", "2233", "Илья Миронов", "doctor", 1),
            ("other", "2244", "Ирина Волкова", "doctor", 2),
            ("staff", "3333", "Мария Соколова", "staff", 1),
        ]:
            if not s.one("SELECT uid FROM users WHERE uid=?", uid):
                s.sql(
                    "INSERT INTO users VALUES(?,?,?)",
                    uid,
                    pin(uid, pwd),
                    encode(dict(id=uid, name=name, role=role, org=org)),
                )
        s.sql(
            "INSERT INTO charts VALUES(?,?) ON CONFLICT DO NOTHING",
            "anna",
            encode(
                [
                    dict(
                        id="E17",
                        date="2025-03-04",
                        text="Обращение по поводу дискомфорта в левом колене. Архивная запись.",
                    )
                ]
            ),
        )
        for day in range(1, 6):
            for h in (4, 6, 9, 11):
                t = (
                    (datetime.now(timezone.utc) + timedelta(days=day))
                    .replace(hour=h, minute=30, second=0, microsecond=0)
                    .isoformat()
                )
                s.sql("INSERT INTO slots(at) VALUES(?) ON CONFLICT DO NOTHING", t)
