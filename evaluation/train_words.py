"""Reproduce the three teaching classifiers with NumPy. No patient data or APIs."""

import json
from pathlib import Path
import numpy as np
from backend.app.wordnet import NAMES, features

vocab = {
    "other": "я у меня мне до занятия час особенно на лестнице пришел работаю много шаг ногавая болит ноет долго уже чуть сильно утром вечером вчерашний слабость усталость сил мало плохо сплю хочу обратиться врачу вопрос не знаю травма травмы нет было с после ходьбе нагрузке появились боль стало лучше только при как тяжело без правки права правильно управление направление оформление леваясторона легче ходить бегаю урок школе еще весь очень каждый первый второй во работе за сегодняже спорт время назад иногда помню сам пожалуйста повторно травму немного затруднение движения что есть только появляется ничего слабее больше меньше второй раз от лестницы сильно периодически постоянно бывает снаружи внутри",
    "right": "правый правая правое правом правых правую правой правого правым правому правыми справа",
    "left": "левый левая левое левом левых левую левой левого левым левому левыми слева",
    "area": "колено коленке коленка коленном коленом колене колени коленях колена плечо плече плеча плечи плечом спина спине спины спину голова голову голове головой живот живота животе рука руки руке рук руку ноге нога ноги ногу шея шею шее локоть локте локтя кисть кисти грудь груди поясница поясницу пояснице бедро бедра бедре голень голени стопа стопу стопы стопе затылок затылка затылке",
    "duration": "неделя недели недель неделю неделе дней дня день месяц месяца месяцев вчера сегодня год года лет часов часа сутки суток минут минуты",
}


def train(role, n, seed):
    labels = list(vocab)
    examples = [
        (features(w, role), i) for i, k in enumerate(labels) for w in vocab[k].split()
    ]
    keys = sorted(set().union(*(s for s, _ in examples)))
    x = np.array([[k in s for k in keys] for s, _ in examples], float)
    y = np.eye(len(labels))[[i for _, i in examples]]
    rng = np.random.default_rng(seed)
    W = rng.normal(0, 0.12, (len(keys), n))
    V = rng.normal(0, 0.15, (n, len(labels)))
    b = np.zeros(n)
    a = np.zeros(len(labels))
    for _ in range(520):
        h = np.tanh(x @ W + b)
        p = np.exp(h @ V + a)
        e = (p / p.sum(axis=1, keepdims=True) - y) / len(x)
        delta = (e @ V.T) * (1 - h * h)
        V -= 0.45 * (h.T @ e)
        a -= 0.45 * e.sum(axis=0)
        W -= 0.45 * (x.T @ delta)
        b -= 0.45 * delta.sum(axis=0)
    weights = dict(
        labels=labels,
        hidden=dict(zip(keys, W.round(6).tolist())),
        bias=b.round(6).tolist(),
        out=V.T.round(6).tolist(),
        out_bias=a.round(6).tolist(),
    )
    out = Path("data/models", NAMES[role] + ".json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(weights, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(role, len(keys), n, len(examples))


if __name__ == "__main__":
    for role, n, seed in [
        ("interview", 12, 81),
        ("critic", 18, 204),
        ("analyst", 16, 971),
    ]:
        train(role, n, seed)
