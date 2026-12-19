"""Small offline classifiers for tokens only. They cannot choose a medical route."""

import json
import math
import re
from functools import lru_cache
from pathlib import Path

NAMES = {"interview": "letters-12", "critic": "trigrams-18", "analyst": "mixed-16"}


def features(word, role):
    token = "^" + word.casefold().replace("ё", "е") + "$"
    sizes = {"interview": (1, 2), "critic": (3,), "analyst": (2, 3)}[role]
    return {token[i : i + k] for k in sizes for i in range(len(token) - k + 1)}


@lru_cache(maxsize=3)
def load(role):
    return json.loads(
        Path("data/models", NAMES[role] + ".json").read_text(encoding="utf-8")
    )


def predict(role, word):
    model = load(role)
    scores = model["bias"].copy()
    for feature in sorted(features(word, role)):
        weights = model["hidden"].get(feature)
        if weights:
            for i, v in enumerate(weights):
                scores[i] += v
    act = [math.tanh(v) for v in scores]
    result = [
        b + sum(v * w for v, w in zip(act, row))
        for b, row in zip(model["out_bias"], model["out"])
    ]
    return model["labels"][result.index(max(result))]


def tag(role, text):
    return [(word, predict(role, word)) for word in re.findall("[А-Яа-яЁё]+", text)]
