"""Read-only, local section index. No markup is executed or sent to a model."""

from collections import defaultdict
from datetime import date
from pathlib import Path
import re

STOP = {
    "что",
    "если",
    "для",
    "или",
    "это",
    "при",
    "мне",
    "меня",
    "врач",
    "есть",
    "как",
    "было",
    "чтобы",
    "после",
}


def terms(text):
    return {
        w[:5] for w in re.findall("[а-яёa-z]{3,}", text.casefold()) if w not in STOP
    }


class Index:
    def __init__(self, path=Path("data/knowledge_demo")):
        self.problems = []
        self.rows = {}
        self.lookup = defaultdict(set)
        groups = defaultdict(list)
        for file in sorted(path.glob("*.md")):
            try:
                if file.stat().st_size > 150000:
                    raise ValueError()
                header, *parts = (
                    file.read_text(encoding="utf-8-sig").strip().split("\n## ")
                )
                origin, kind, title, v, d, status = [
                    x.strip() for x in header.split("|")
                ]
                date.fromisoformat(d)
                if not all([origin, kind, title, v, status, parts]):
                    raise ValueError()
                parsed = []
                for section in parts:
                    key, text = section.strip().split("\n", 1)
                    if not text.strip() or not key.strip():
                        raise ValueError()
                    parsed.append(
                        dict(
                            id=file.stem + "-" + key,
                            title=title,
                            origin=origin,
                            type=kind,
                            version=v,
                            date=d,
                            section=key,
                            status=status,
                            text=text,
                        )
                    )
                if len({r["id"] for r in parsed}) != len(parsed):
                    raise ValueError()
            except (OSError, ValueError):
                self.problems.append(file.name)
                continue
            for row in parsed:
                self.rows[row["id"]] = row
                groups[(row["type"], row["section"].casefold())].append(row)
                for k in terms(row["title"] + " " + row["section"] + " " + row["text"]):
                    self.lookup[k].add(row["id"])
        for group in groups.values():
            current = [r for r in group if r["status"] == "учебный"]
            if len({r["text"] for r in current}) > 1:
                for r in current:
                    r["status"] = "конфликт"

    def search(self, query):
        words = terms(query)
        scores = defaultdict(int)
        for token in words:
            for uid in self.lookup.get(token, ()):
                row = self.rows[uid]
                scores[uid] += 4 if token in terms(row["section"]) else 1
        return [
            self.rows[uid] for uid in sorted(scores, key=lambda k: (-scores[k], k))[:6]
        ]


KB = Index()
