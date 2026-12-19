"""Teaching permissions and document checks. No clinical criteria here."""

import hmac
from .store import encode, digest, now

SCENARIO = "anna-demo-v1"
SCENARIOS = {("anna", 1): SCENARIO}


def grant(s, c):
    scenario = SCENARIOS.get((c["owner"], c["org"]))
    if c["example"] and scenario:
        s.sql(
            "INSERT INTO grants VALUES(?,?,?,?,?)",
            c["id"],
            c["org"],
            c["owner"],
            scenario,
            now(),
        )


def route(s, c):
    # A recorded in-person examination overrides the remote demo workflow.
    if any(e["action"] == "exam_done" and e["role"] == "doctor" for e in c["history"]):
        return "onsite"
    permission = s.one(
        "SELECT scenario FROM grants WHERE cid=? AND org=? AND patient=?",
        c["id"],
        c["org"],
        c["owner"],
    )
    if (
        permission == SCENARIO
        and c["example"]
        and SCENARIOS.get((c["owner"], c["org"])) == permission
    ):
        return "remote"
    return None


def bind(c):
    return digest(
        encode(
            [
                c["id"],
                c["owner"],
                c["org"],
                c["answers"],
                c["summary"].get("v"),
                c.get("edits", []),
            ]
        )
    )


def seal(s, d):
    return hmac.digest(
        s.one("SELECT value FROM settings WHERE k='sign'").encode(),
        encode({k: v for k, v in d.items() if k != "seal"}).encode(),
        "sha256",
    ).hex()


def matches(actual, expected):
    return (
        isinstance(actual, str)
        and actual.isascii()
        and hmac.compare_digest(actual, expected)
    )


def valid(s, c, d):
    if not d or d.get("id") != c["id"] or d.get("version") != len(c["docs"]):
        return False
    if "binding" in d and not matches(d["binding"], bind(c)):
        return False
    return d.get("signer") == c["assigned"] and matches(d.get("seal"), seal(s, d))


def draft_ok(s, c, d):
    return bool(
        d
        and d.get("signer") == c["assigned"]
        and d.get("version") == len(c["docs"])
        and d.get("id") == c["id"]
        and matches(d.get("binding"), bind(c))
        and d.get("method") == route(s, c)
        and matches(
            d.get("sealDraft"),
            seal(s, {k: v for k, v in d.items() if k != "sealDraft"}),
        )
    )


def public_document(d):
    # Never include internal reasons, changes or key material in the patient view.
    return {
        k: d[k]
        for k in (
            "id",
            "version",
            "author",
            "org",
            "profile",
            "basis",
            "date",
            "status",
            "decision",
            "signed",
            "method",
        )
        if k in d
    }
