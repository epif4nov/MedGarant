from statistics import median
from datetime import datetime
import asyncio
import json
import time
from pathlib import Path
from backend.app.agents import analyze, alarm
from backend.app.store import now


def minutes(a, b):
    return round(
        (datetime.fromisoformat(b) - datetime.fromisoformat(a)).total_seconds() / 60, 2
    )


def metrics(cases, checks=(), work=None):
    work = work or {}
    ids = {c.get("id") for c in cases}
    observed = {cid for cid, kind in checks if cid in ids and kind != "simulation"}
    empty = {cid for cid, kind in checks if cid in ids and kind == "empty"}
    simulated = {cid for cid, kind in checks if cid in ids and kind == "simulation"}
    measured = [v / 60000 for k, v in work.items() if k in ids and v > 0]
    completed = []
    open_age = []
    sign = []
    after = []
    review = []
    questions = corrected = wait = visits = reviewed = 0
    end = now()
    for c in cases:
        events = c["history"]

        def first(action):
            return next((e["at"] for e in events if e["action"] == action), None)

        start = c["created"]
        t = first("visit")
        signed = first("sign")
        if t:
            completed.append(minutes(start, t))
        else:
            open_age.append(minutes(start, end))
        if signed:
            sign.append(minutes(start, signed))
            if t:
                after.append(minutes(signed, t))
        visits += sum(e["action"] == "exam_done" for e in events)
        questions += sum(e["action"] == "question" for e in events)
        reviewed += bool(c.get("confirmed") and c.get("summary"))
        corrected += bool(
            c.get("edits") or any(e.get("fields") for e in c.get("revisions", []))
        )
        wait += bool(first("wait"))
        if first("take") and (first("exam") or signed):
            review.append(minutes(first("take"), first("exam") or signed))

    def mid(x):
        return median(x) if x else None

    return dict(
        n=len(cases),
        done=len(completed),
        main=mid(completed),
        pending=mid(open_age),
        open=len(open_age),
        signed=mid(sign),
        after=mid(after),
        review=mid(review),
        questions=questions,
        corrected=corrected,
        reviewed=reviewed,
        full=len(empty) if observed else None,
        observed=len(observed),
        simulated=len(simulated),
        wait=wait,
        work=round(mid(measured), 3) if measured else None,
        workCount=len(measured),
        visits=visits or None,
        start=min((c["created"] for c in cases), default=None),
        end=end,
    )


def counter():
    def case(day):
        def t(n):
            return f"2026-01-{n:02d}T06:00:00+00:00"

        return metrics(
            [
                dict(
                    created=t(1),
                    history=[
                        dict(action="sign", at=t(day)),
                        dict(action="visit", at=t(8)),
                    ],
                )
            ]
        )

    x, y = case(5), case(2)
    return dict(
        form=(x["signed"] - y["signed"]) / 1440, visit=(x["main"] - y["main"]) / 1440
    )


async def compare(local=False):
    dataset = json.loads(Path("data/synthetic/set.json").read_text(encoding="utf8"))
    rows = []
    incomplete = sum(bool(r.get("incomplete")) for r in dataset)
    for mode in ("manual", "single", "multi"):
        calls = errors = missing = total = unsupported = links = facts = side = neg = (
            miss
        ) = fp = hand = 0
        models = set()
        start = time.perf_counter()
        for row in dataset:
            a = row["input"]
            flag = alarm(a)
            miss += int(row.get("alert", False) and not flag)
            fp += int(flag and not row.get("alert", False))
            if flag:
                continue
            r = await analyze(a, mode, 1, local=local)
            calls += len(r["runs"])
            models.update(x["provider"] + "/" + x["model"] for x in r["runs"])
            errors += int(r["failed"])
            found = {
                (x["key"], x["value"], x["source"])
                for x in r["facts"]
                if x["source"] and x["key"] != "Жалоба"
            }
            gold = {tuple(x) for x in row["gold"]}
            total += len(gold)
            missing += len(gold - found)
            unsupported += len(found - gold)
            facts += len(found)
            links += len(found & gold)
            side += sum(x[0] == "Сторона" for x in found - gold)
            neg += sum(
                "травм" in x[0].lower() and x[1].lower() in ("нет", "травмы не было")
                for x in found - gold
            )
            hand += int(
                row.get("incomplete", False)
                and r["hypothesis"] == "Недостаточно данных"
            )
        rows.append(
            dict(
                mode=mode,
                models=sorted(models),
                ms=round(1000 * (time.perf_counter() - start), 2),
                calls=calls,
                errors=errors,
                missing=missing,
                total=total,
                unsupported=unsupported,
                links=links,
                facts=facts,
                side=side,
                neg=neg,
                miss=miss,
                fp=fp,
                hand=hand,
                incomplete=incomplete,
                cost=None,
            )
        )
    return dict(
        at=now(),
        local=local,
        version="1.0",
        n=len(dataset),
        rows=rows,
        counter=counter(),
    )


if __name__ == "__main__":
    from backend.app.store import migrate, db, encode

    migrate()
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--local", action="store_true")
    result = asyncio.run(compare(local=parser.parse_args().local))
    with db(True) as s:
        s.sql("INSERT INTO evaluations VALUES(?,?)", result["at"], encode(result))
    print(encode(result))
