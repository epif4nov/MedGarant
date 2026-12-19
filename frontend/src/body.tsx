import { useState } from "react";
import { Trash2 } from "lucide-react";
export type Zone = {
  name: string;
  level: number;
  quality: string;
  duration: string;
};
const points: [string, number, number][] = [
  ["Голова", 100, 24],
  ["Шея", 100, 50],
  ["Плечо", 64, 69],
  ["Локоть", 51, 122],
  ["Кисть", 33, 181],
  ["Грудь", 100, 87],
  ["Живот", 100, 132],
  ["Бедро", 79, 203],
  ["Колено", 78, 248],
  ["Голень", 78, 286],
  ["Стопа", 73, 332],
];
function parts(back: boolean) {
  return points.flatMap(([n, x, y]) => {
    if (x === 100)
      return [
        {
          name: back
            ? (
                {
                  Голова: "Затылок",
                  Грудь: "Спина",
                  Живот: "Поясница",
                } as Record<string, string>
              )[n] || n
            : n,
          x,
          y,
        },
      ];
    return [true, false].map((r) => ({
      name:
        (r ? "Прав" : "Лев") +
        (["Локоть"].includes(n)
          ? "ый "
          : ["Бедро", "Колено", "Плечо"].includes(n)
            ? "ое "
            : "ая ") +
        n.toLowerCase(),
      x: r !== back ? x : 200 - x,
      y,
    }));
  });
}
export function Body({
  zones,
  onChange,
}: {
  zones: Zone[];
  onChange?: (z: Zone[]) => void;
}) {
  const [back, turn] = useState(false),
    [selected, select] = useState(zones[0]?.name || "");
  const z = zones.find((o) => o.name === selected);
  function pick(name: string) {
    if (!name) return;
    select(name);
    if (onChange && !zones.some((o) => o.name === name))
      onChange([...zones, { name, level: 5, quality: "", duration: "" }]);
  }
  function edit(value: Partial<Zone>) {
    onChange?.(zones.map((o) => (o === z ? { ...z, ...value } : o)));
  }
  return (
    <div className="map">
      <div>
        <div className="seg">
          {["Спереди", "Сзади"].map((l, i) => (
            <button
              type="button"
              key={l}
              aria-pressed={back === !!i}
              onClick={() => turn(!!i)}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="sides">
          <small>{back ? "Левая" : "Правая"}</small>
          <small>{back ? "Правая" : "Левая"}</small>
        </div>
        <svg viewBox="0 0 200 352" aria-label="Схема тела. Стороны пациента">
          <g fill="#d0e7e8" stroke="#90babe" strokeWidth="1.2">
            <ellipse cx="100" cy="24" rx="18" ry="22" />
            <path d="M90 42 Q94 53 73 57 Q52 59 51 84 L42 125 L26 174 Q19 200 36 193 L48 164 L61 128 L72 98 Q78 130 66 155 Q57 175 66 212 L66 251 Q58 275 69 319 L59 335 Q55 345 81 341 L85 320 L90 274 L89 248 L100 184 L111 248 L110 274 L115 320 L119 341 Q145 345 141 335 L131 319 Q142 275 134 251 L134 212 Q143 175 134 155 Q122 130 128 98 L139 128 L152 164 L164 193 Q181 200 174 174 L158 125 L149 84 Q148 59 127 57 Q106 53 110 42Z" />
          </g>
          {parts(back).map((p) => {
            const a = zones.find((o) => o.name === p.name);
            return (
              <g
                key={p.name}
                onClick={() => pick(p.name)}
                style={{ cursor: "pointer" }}
              >
                <title>{p.name}</title>
                <circle cx={p.x} cy={p.y} r={13} fill="transparent" />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={a ? 11 : 5}
                  fill={
                    a
                      ? ["#107872", "#ab6016", "#bf3950"][
                          a.level < 4 ? 0 : a.level < 8 ? 1 : 2
                        ]
                      : "white"
                  }
                  stroke={a ? "white" : "#509a9c"}
                  strokeWidth={2}
                />
                {a && (
                  <text
                    x={p.x}
                    y={p.y + 4}
                    textAnchor="middle"
                    fill="white"
                    fontSize="12"
                    fontWeight="bold"
                  >
                    {a.level}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div>
        {onChange && (
          <label>
            Зона боли
            <select
              value={z?.name || ""}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Выберите на схеме или здесь</option>
              {[
                ...new Set(
                  [...parts(true), ...parts(false)].map((p) => p.name),
                ),
              ]
                .sort()
                .map((n) => (
                  <option key={n}>{n}</option>
                ))}
            </select>
          </label>
        )}
        {zones.map((o) => (
          <button
            type="button"
            key={o.name}
            className={"zone " + (o === z ? "active" : "")}
            onClick={() => pick(o.name)}
          >
            {o.name} · {o.level}/10
            {!onChange && " " + o.quality + " " + o.duration}
          </button>
        ))}
        {z && onChange && (
          <>
            <label>
              Интенсивность · {z.level} из 10
              <input
                type="range"
                min="0"
                max="10"
                value={z.level}
                onChange={(e) => edit({ level: +e.target.value })}
              />
            </label>
            <div className="sides">
              <small>0 · Нет боли</small>
              <small>10 · Максимальная</small>
            </div>
            <label>
              Характер боли
              <input
                value={z.quality}
                maxLength={60}
                placeholder="Например, ноющая"
                onChange={(e) => edit({ quality: e.target.value })}
              />
            </label>
            <label>
              Как давно болит эта зона?
              <input
                value={z.duration}
                maxLength={60}
                placeholder="Если срок отличается"
                onChange={(e) => edit({ duration: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="link"
              onClick={() => {
                onChange(zones.filter((o) => o !== z));
                select("");
              }}
            >
              <Trash2 />
              Убрать зону
            </button>
          </>
        )}
        {!z && onChange && (
          <p>
            Можно отметить несколько зон и для каждой указать силу боли. Стороны
            указаны относительно вас.
          </p>
        )}
      </div>
    </div>
  );
}
