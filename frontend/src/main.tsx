import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  UserRound,
  Stethoscope,
  ClipboardList,
  CalendarDays,
  Clock3,
  ShieldCheck,
  Plus,
  HeartPulse,
  Sparkles,
  FileText,
  PhoneCall,
  GraduationCap,
  RefreshCw,
  History,
  Printer,
  LockKeyhole,
  TriangleAlert,
  BookOpen,
  X,
} from "lucide-react";
import { Body, type Zone } from "./body";
import "./style.css";

type Data = Record<string, any>;
type Change = (action: string, data?: Data) => Promise<Data>;
const labels: Record<string, string> = {
  draft: "Черновик",
  pending: "Не доставлено",
  queued: "Получено поликлиникой",
  review: "На проверке у врача",
  question: "Нужно уточнение",
  answered: "Ответ получен",
  exam: "Приглашение на осмотр",
  ready: "Ожидает подписи",
  draftDoc: "Врач проверяет проект",
  signed: "Направление подписано",
  booked: "Запись подтверждена",
  visited: "Приём состоялся",
  waiting: "В листе ожидания",
  alarm: "Учебная тревога",
  manual: "Без ИИ",
  single: "Один агент",
  multi: "Несколько агентов",
  patient: "Пациент",
  doctor: "Терапевт",
  staff: "Координатор",
};
function status(c: Data) {
  return labels[
    c.state === "signed" && ["booked", "waiting"].includes(c.booking)
      ? c.booking
      : c.state
  ];
}
const date = (v: string) =>
  v
    ? new Date(v).toLocaleString("ru-RU", {
        timeZone: "Asia/Yekaterinburg",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "нет данных";
const accounts = [
  ["anna", "Анна · пациент", "1111"],
  ["doctor", "Елена · терапевт", "2222"],
  ["staff", "Мария · координатор", "3333"],
  ["ivan", "Иван · пациент", "1122"],
  ["second", "Илья · терапевт", "2233"],
];
async function api(url: string, body?: Data) {
  const token = sessionStorage.token;
  const r = await fetch("/api/v1/" + url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + sessionStorage.token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (token !== sessionStorage.token) throw Error("Сеанс изменился");
  if (r.status === 401) sessionStorage.removeItem("token");
  if (!r.ok) throw Error((await r.json()).detail);
  return r.json();
}
function Emergency() {
  return (
    <section className="warning">
      <h2>
        <PhoneCall /> Экстренная помощь
      </h2>
      <p>
        Если вам нужна экстренная помощь, немедленно позвоните <b>112</b> или{" "}
        <b>103</b>. Не ждите ответа в приложении.
      </p>
      Автоматического вызова нет. Учебная проверка не оценивает безопасность
      состояния.
    </section>
  );
}
function Login({ done }: { done: () => void }) {
  const [id, set] = useState("doctor"),
    [pass, pwd] = useState("");
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        sessionStorage.token = (
          await api("sessions", { login: id, password: pass })
        ).token;
        done();
      }}
    >
      <h2>Учебный вход</h2>
      <p>Для разных ролей используйте отдельные вкладки.</p>
      <label>
        Участник
        <select
          value={id}
          onChange={(e) => {
            set(e.target.value);
            pwd("");
          }}
        >
          {accounts.map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label>
        Код доступа
        <input
          type="password"
          autoComplete="off"
          required
          value={pass}
          onChange={(e) => pwd(e.target.value)}
        />
      </label>
      <p>Учебный код · {accounts.find((a) => a[0] === id)?.[2]}</p>
      <button className="primary">
        Войти <ArrowRight />
      </button>
    </form>
  );
}
function Home({
  start,
  anna,
  help,
}: {
  start: (m: string) => void;
  anna: boolean;
  help: () => void;
}) {
  return (
    <>
      <section className="hero">
        <div className="copy">
          <div className="eyebrow">
            <HeartPulse /> НОВОЕ ОБРАЩЕНИЕ
          </div>
          <h1>Что вас беспокоит?</h1>
          <p>
            Опишите свои жалобы. Помощник соберёт ответы в короткое резюме, а
            терапевт определит следующий шаг.
          </p>
          <div className="buttons">
            <button className="primary" onClick={() => start("multi")}>
              <Sparkles />
              Начать с помощником
            </button>
            <button onClick={() => start("manual")}>
              <FileText />
              Обратиться без ИИ
            </button>
          </div>
        </div>
        <img src="/ax26.jpg" alt="Аксолотль со стетоскопом" />
      </section>
      <div className="twins">
        {anna && (
          <button className="example" onClick={() => start("example")}>
            <span className="tile">
              <BookOpen />
            </span>
            <span>
              <b>Попробовать на примере Анны</b>
              <small>Пройти учебный путь от жалобы до записи</small>
            </span>
            <ChevronRight />
          </button>
        )}
        <button className="urgent" onClick={help}>
          <span className="tile">
            <PhoneCall />
          </span>
          <span>
            <b>Как получить экстренную помощь</b>
            <small>Когда нельзя ждать ответа в кабинете</small>
          </span>
          <ChevronRight />
        </button>
      </div>
    </>
  );
}
function Consent({
  initial,
  done,
}: {
  initial: string;
  done: (c: Data | null) => void;
}) {
  const [mode, set] = useState(initial === "example" ? "multi" : initial),
    [ai, toggle] = useState(false),
    [consent, agree] = useState(false);
  const send = async (accept: boolean) =>
    done(
      await api("consents", {
        mode: mode === "local" ? "multi" : mode,
        localModels: mode === "local",
        example: initial === "example",
        consent: accept,
        ai: mode !== "manual",
      }),
    );
  return (
    <section className="card narrow">
      <img className="thumb" src="/ax28.jpg" alt="" />
      <h2>{initial === "example" ? "Пример Анны" : "Перед началом"}</h2>
      <p>
        Для обращения через сотрудника обратитесь в регистратуру поликлиники.
        Отказ от ИИ не меняет очередь.
      </p>
      <p>
        Используйте только вымышленный пример. Не вводите имена, контакты и
        номера документов. После вашей проверки ответы получит терапевт учебной
        поликлиники № 1.
      </p>
      <label>
        Как заполнить обращение
        <select
          value={mode}
          onChange={(e) => {
            set(e.target.value);
            toggle(false);
          }}
        >
          {["manual", "single", "multi"].map((m) => (
            <option key={m} value={m}>
              {labels[m]}
            </option>
          ))}
          <option value="local">Три локальные сети · разбор слов</option>
        </select>
      </label>
      {mode === "local" && (
        <aside>
          Три небольшие сети проверяют слова о стороне, области и сроке. Обучены
          на учебном словаре. Все вычисления выполняются на этом компьютере.
        </aside>
      )}
      {mode !== "manual" && (
        <label className="check">
          <input
            type="checkbox"
            checked={ai}
            onChange={(e) => toggle(e.target.checked)}
          />
          Я понимаю, что ИИ только помогает собрать сведения, может ошибиться и
          не ставит диагноз. Решение принимает врач.
        </label>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => agree(e.target.checked)}
        />
        Согласен на сохранение и обработку вымышленных ответов в локальной
        учебной базе для рассмотрения обращения.
      </label>
      <button
        className="primary"
        disabled={!consent || (!ai && mode !== "manual")}
        onClick={() => send(true)}
      >
        Продолжить <ArrowRight />
      </button>{" "}
      <button className="link" onClick={() => send(false)}>
        Отказаться от обработки
      </button>
    </section>
  );
}
function Summary({ c }: { c: Data }) {
  const s = c.summary;
  return (
    <>
      <h3>
        <ClipboardList /> Резюме обращения
      </h3>
      {s.warnings?.map((w: string) => (
        <div className="notice" key={w}>
          {w}
        </div>
      ))}
      {s.facts?.map((f: Data, i: number) => (
        <details key={i}>
          <summary>
            {f.key} <b>{f.value}</b>
          </summary>
          <p>
            {f.status} · версия {f.v} · {date(f.at)}
          </p>
          {f.source?.startsWith("zones")
            ? "Схема пациента · " + f.value
            : f.source
              ? "Ответ пациента · " + c.answers[f.source]
              : "Источник отсутствует"}
        </details>
      ))}
      <h3>Из учебной карты</h3>
      {s.chart?.length ? (
        s.chart.map((h: Data) => (
          <aside key={h.id}>
            {h.date} · {h.id}
            <br />
            {h.text}
          </aside>
        ))
      ) : (
        <p>Нет подходящих записей</p>
      )}
    </>
  );
}
function Mode({ c }: { c: Data }) {
  return (
    <span className="badge">
      <Sparkles />
      {c.mode === "manual"
        ? "Без ИИ"
        : c.summary.failed
          ? "ИИ недоступен"
          : c.localModels
            ? "Три локальные сети · разбор слов"
            : c.providers.every((p: string) => p === "mock")
              ? "Учебный симулятор ИИ · " + labels[c.mode]
              : c.providers.join(" / ")}
    </span>
  );
}
function Intake({ c, act, back }: { c: Data; act: Change; back: () => void }) {
  const [a, set] = useState<Data>(c.answers),
    [step, go] = useState(
      c.resume || (c.summary.facts && c.answers.text ? "summary" : "text"),
    ),
    [path, trail] = useState<string[]>([]),
    [fault, fail] = useState(""),
    [stop, quit] = useState(false);
  const manual = c.mode === "manual";
  function edit(k: string, v: unknown) {
    set({ ...a, [k]: v });
    if (JSON.stringify(v).toLowerCase().includes("учебная тревога"))
      void act("alarm");
  }
  function next(k: string) {
    trail([...path, step]);
    go(k);
    window.scrollTo(0, 0);
  }
  async function save(override?: Data) {
    const answers = override || a;
    const res = await act("answers", {
      answers,
      fault,
      resume: step,
      reviewSummary: step === "edit",
    });
    if (!res) return;
    set(answers);
    next(res.resume || "summary");
  }
  const titles: Data = {
    text: "Что вас беспокоит?",
    zones: "Где и насколько болит?",
    duration: "Как давно это началось?",
    injury: "Была ли травма?",
    note: "Что ещё важно знать врачу?",
    mismatch: "Помогите уточнить ответ",
    summary: "Проверьте ответы",
    edit: "Исправить ответы",
  };
  const input = (
    key: string,
    name: string,
    placeholder = "",
    maxLength = 200,
  ) => (
    <label>
      {name}
      <textarea
        rows={key === "text" ? 4 : 2}
        value={a[key]}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => edit(key, e.target.value)}
      />
    </label>
  );
  const field = (k: string) =>
    k === "text" ? (
      input("text", "Жалобы", "Опишите вымышленный пример своими словами", 1000)
    ) : k === "zones" ? (
      <Body zones={a.zones} onChange={(v: Zone[]) => edit("zones", v)} />
    ) : k === "mismatch" ? (
      <>
        <p>
          В ответах есть различия. Вы можете исправить запись или оставить обе
          версии для терапевта.
        </p>
        <p>
          {a.text} · {a.zones.map((z: Zone) => z.name).join(", ")}
        </p>
        {input(k, "Ваше пояснение")}
      </>
    ) : (
      input(
        k,
        (
          {
            injury: "Травма",
            duration: "Длительность",
            note: "Дополнение",
          } as Data
        )[k],
        "Введите ответ",
        k === "duration" ? 80 : 200,
      )
    );
  const full = step === "edit" || (manual && step === "text");
  return (
    <div className="card narrow" key={step}>
      <Mode c={c} />
      {c.example && (
        <p>Анна · разрешена учебная подпись после проверки врачом</p>
      )}
      <h2>{titles[step]}</h2>
      {c.summary.failed && step !== "summary" && (
        <aside>
          Помощник недоступен. Ответы сохранены. Можно продолжить без ИИ или
          обратиться в регистратуру.
        </aside>
      )}
      {step === "summary" ? (
        <>
          <Summary c={c} />
          <div className="buttons">
            <button onClick={() => next("edit")}>Исправить</button>
            <button
              className="primary"
              onClick={() => act("send", { confirm: true, fault })}
            >
              Передать терапевту <ArrowRight />
            </button>
          </div>
        </>
      ) : (
        <>
          {full ? (
            <>
              {field("text")}
              {field("duration")}
              {field("injury")}
              {field("note")}
              <details open={a.zones.length > 0}>
                <summary>Карта боли · по желанию</summary>
                {field("zones")}
              </details>
            </>
          ) : (
            field(step)
          )}
          <div className="buttons">
            {!full &&
              !["text", "zones"].includes(step) &&
              [
                ...(step === "injury" ? ["Да", "Нет", "Не помню"] : []),
                "Не знаю",
                "Пропустить",
              ].map((s) => (
                <button key={s} onClick={() => save({ ...a, [step]: s })}>
                  {s}
                </button>
              ))}
            {step === "zones" && !a.zones.length && (
              <button onClick={() => save({ ...a, skipMap: true })}>
                Пропустить
              </button>
            )}
            {step === "mismatch" && (
              <button onClick={() => next("edit")}>Исправить</button>
            )}
            <button
              className="primary"
              disabled={
                !a.text.trim() ||
                (!full && step !== "zones" && !a[step]?.trim())
              }
              onClick={() => save()}
            >
              {full ? "Проверить" : "Далее"}
              <ArrowRight />
            </button>
          </div>
        </>
      )}
      <div className="buttons">
        {path.length > 0 && (
          <button
            className="link"
            onClick={() => {
              go(path[path.length - 1]);
              trail(path.slice(0, -1));
            }}
          >
            <ArrowLeft />
            Назад
          </button>
        )}
        {!manual && (
          <button className="link" onClick={() => quit(true)}>
            Продолжить без ИИ
          </button>
        )}
        <button
          className="link"
          onClick={async () => {
            if (step !== "summary")
              await act("checkpoint", { answers: a, resume: step });
            back();
          }}
        >
          {step === "summary"
            ? "Выйти из опроса"
            : "Сохранить и выйти из опроса"}
        </button>
      </div>
      {stop && (
        <dialog
          open
          ref={(e) => {
            if (e && !e.matches(":modal")) {
              e.close();
              e.showModal();
            }
          }}
          onCancel={() => quit(false)}
        >
          Перенести ответы в обычную форму? Будущие вызовы ИИ прекратятся.
          <div className="buttons">
            {[true, false].map((t) => (
              <button
                key={String(t)}
                onClick={async () => {
                  const r = await act("manual", {
                    answers: t ? a : {},
                    confirm: true,
                  });
                  if (r) {
                    set(r.answers);
                    go("text");
                    trail([]);
                    quit(false);
                  }
                }}
              >
                {t ? "Перенести" : "Начать заново"}
              </button>
            ))}
            <button onClick={() => quit(false)}>Отмена</button>
          </div>
        </dialog>
      )}
      <details>
        <summary>Учебные проверки</summary>
        <select
          aria-label="Сценарий сбоя"
          value={fault}
          onChange={(e) => fail(e.target.value)}
        >
          {Object.entries({
            "": "Без сбоя",
            delivery: "Сбой доставки",
            delay: "Задержка доставки",
            timeout: "Модель недоступна",
            json: "Ошибка структуры",
            omit: "Пропуск факта",
            source: "Выдуманный источник",
            kb: "Нет базы знаний",
          }).map(([v, n]) => (
            <option
              key={v}
              value={v}
              disabled={
                (manual || c.localModels) &&
                ["timeout", "json", "omit", "source"].includes(v)
              }
            >
              {n}
            </option>
          ))}
        </select>
        <button onClick={() => act("alarm")}>Учебная тревога</button>
      </details>
    </div>
  );
}

function DocumentView({ d, valid }: { d: Data; valid: boolean }) {
  return (
    <section className="document">
      <b>УЧЕБНЫЙ ОБРАЗЕЦ · ЮРИДИЧЕСКОЙ СИЛЫ НЕ ИМЕЕТ</b>
      <h3>Направление · {d.profile}</h3>
      <p>
        № {d.id} · версия {d.version} · {date(d.date)} ·{" "}
        {new Date(d.date).getFullYear()}
      </p>
      <p>
        {d.org} · {d.author}
      </p>
      Основание · {d.basis}
      {d.signed && (
        <p>
          {d.method === "onsite"
            ? "После осмотра"
            : d.method === "remote"
              ? "Дистанционно · пример Анны"
              : "Учебная подпись"}{" "}
          · {date(d.signed)}
        </p>
      )}
      <p>
        <ShieldCheck /> {d.status}
        {valid
          ? " · целостность проверена"
          : d.seal
            ? " · подпись недействительна"
            : ""}
      </p>
      {valid && (
        <button onClick={() => window.print()}>
          <Printer /> Печать
        </button>
      )}
    </section>
  );
}
function Timeline({ c }: { c: Data }) {
  return (
    <>
      <h3>
        <History /> История
      </h3>
      {[...c.history].reverse().map((e) => (
        <div key={e.v} className="line">
          <small>{date(e.at)}</small>
          {e.event}
        </div>
      ))}
    </>
  );
}
function Dialogue({ c }: { c: Data }) {
  return (
    <>
      {c.dialogue.map((x: Data) => (
        <aside key={x.at}>
          <b>Терапевт · {date(x.at)}</b>
          <p>{x.question}</p>
          {x.reply && <>Ответ · {x.reply}</>}
        </aside>
      ))}
    </>
  );
}
function Schedule({ c, act }: { c: Data; act: Change }) {
  const [slots, set] = useState<string[]>([]),
    [loaded, mark] = useState(false),
    [active, pick] = useState(""),
    [full, simulate] = useState(false);
  const load = () =>
    api("schedule/" + c.id + "?full=" + full, {}).then((s) => {
      set(s);
      mark(true);
      pick("");
    });
  useEffect(() => {
    void load();
  }, [full, c.v]);
  return (
    <>
      <h3>
        <CalendarDays /> {c.slot ? "Перенести запись" : "Выберите время"}{" "}
        <button className="link" onClick={load}>
          <RefreshCw />
          Обновить
        </button>
      </h3>
      <p>Учебная поликлиника № 1 · Екатеринбург</p>
      {!loaded ? (
        "Загрузка…"
      ) : slots.length ? (
        <>
          <div className="slots">
            {slots.map((t) => (
              <button
                key={t}
                aria-pressed={t === active}
                onClick={() => pick(t)}
              >
                {date(t)}
              </button>
            ))}
          </div>
          <button
            className="primary"
            disabled={!active}
            onClick={async () => {
              try {
                await act("book", { slot: active });
              } catch (e) {
                void load();
                throw e;
              }
            }}
          >
            {c.slot ? "Подтвердить перенос" : "Записаться"}
          </button>
        </>
      ) : (
        <aside>
          Свободных мест нет.{" "}
          {!c.slot && c.booking !== "waiting" && (
            <button onClick={() => act("wait")}>В лист ожидания</button>
          )}
        </aside>
      )}
      {["waiting", "booked"].includes(c.booking) && (
        <button className="link" onClick={() => act("cancel")}>
          Отменить запись
        </button>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={full}
          onChange={(e) => simulate(e.target.checked)}
        />
        Симуляция отсутствия мест
      </label>
    </>
  );
}
function PatientCase({ c, act }: { c: Data; act: Change }) {
  const [reply, set] = useState(""),
    [text, edit] = useState(c.answers.text),
    [manual, noAI] = useState(false);
  const guide: Data = {
    pending: "Доставка не подтверждена. Ответы сохранены.",
    queued: "Дождитесь ответа терапевта в этом кабинете.",
    review: "Терапевт проверяет ваши ответы.",
    answered: "Ответ передан терапевту.",
    draftDoc: "Врач проверяет документ.",
    ready: "Дождитесь решения врача.",
    question: "Ответьте на вопрос врача.",
  };
  return (
    <div className="columns">
      <section className="card">
        <img className="thumb" src="/ax31.jpg" alt="" />
        <h2>{status(c)}</h2>
        <p>{c.doctor ? "Врач · " + c.doctor : "Учебная поликлиника № 1"}</p>
        <p>{c.slot ? date(c.slot) : guide[c.state] || c.instruction}</p>
        {c.state === "pending" && (
          <button className="primary" onClick={() => act("retry")}>
            Повторить отправку
          </button>
        )}
        <Dialogue c={c} />
        {c.state === "question" && (
          <>
            <label>
              Жалобы · можно исправить
              <textarea
                value={text}
                onChange={(e) => {
                  edit(e.target.value);
                  if (e.target.value.toLowerCase().includes("учебная тревога"))
                    void act("alarm");
                }}
              />
            </label>
            <label>
              Ответ врачу
              <textarea
                value={reply}
                maxLength={500}
                onChange={(e) => {
                  set(e.target.value);
                  if (e.target.value.toLowerCase().includes("учебная тревога"))
                    void act("alarm");
                }}
              />
            </label>
            {c.mode !== "manual" && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={manual}
                  onChange={(e) => noAI(e.target.checked)}
                />
                Передать введённые ответы врачу и продолжить без ИИ
              </label>
            )}
            <button
              className="primary"
              disabled={!text.trim() || !reply.trim()}
              onClick={() =>
                act("reply", { manual, answers: { ...c.answers, text, reply } })
              }
            >
              Отправить ответ
            </button>
          </>
        )}
        {c.state === "signed" && !c.valid && (
          <aside>
            Подпись не прошла проверку. Сообщите об ошибке координатору.
          </aside>
        )}
        {c.state === "signed" && c.valid && <Schedule c={c} act={act} />}
        {c.doc && <DocumentView d={c.doc} valid={c.valid} />}
        <details>
          <summary>Посмотреть свои сведения</summary>
          <Summary c={c} />
        </details>
      </section>
      <section className="card">
        <Timeline c={c} />
        {c.delivery === "ok" &&
          (c.issue ? (
            <aside>Обращение у координатора</aside>
          ) : (
            <div className="buttons">
              <button onClick={() => act("feedback")}>
                Сообщить об ошибке
              </button>
              <button onClick={() => act("feedback", { confirm: true })}>
                Запросить пересмотр
              </button>
            </div>
          ))}
      </section>
    </div>
  );
}
function Decision({
  c,
  act,
  profiles,
}: {
  c: Data;
  act: Change;
  profiles: string[];
}) {
  const [text, set] = useState(""),
    [profile, pick] = useState(c.chosenProfile || ""),
    [pass, pwd] = useState(""),
    [fault, fail] = useState("");
  const send = (a: string) => act(a, { text, profile });
  return (
    <section className="card">
      <h3>
        <Stethoscope /> Действия врача
      </h3>
      {c.state === "exam" && (
        <button onClick={() => act("exam_done", { confirm: true })}>
          Симулятор · Осмотр состоялся
        </button>
      )}
      {c.state === "review" && (
        <>
          <label>
            Профиль специалиста
            <select value={profile} onChange={(e) => pick(e.target.value)}>
              <option value="">Выберите после проверки</option>
              {profiles.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Вопрос, приглашение или основание
            <textarea
              value={text}
              maxLength={500}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <div className="buttons">
            {Object.entries({
              question: "Запросить уточнение",
              exam: "Пригласить на осмотр",
              route: "Изменить маршрут",
              referral: "Подготовить направление",
            }).map(([k, n]) => (
              <button
                key={k}
                className={k === "referral" ? "primary" : ""}
                disabled={
                  !text.trim() ||
                  (["referral", "route"].includes(k) && !profile)
                }
                onClick={() => send(k)}
              >
                {n}
              </button>
            ))}
          </div>
        </>
      )}
      {["queued", "answered"].includes(c.state) && (
        <button className="primary" onClick={() => act("take")}>
          Взять в работу
        </button>
      )}
      {c.review && <aside>Правка врача · {c.review}</aside>}
      {c.doc && <DocumentView d={c.doc} valid={c.valid} />}
      {c.state === "draftDoc" && (
        <button
          className="primary"
          onClick={() => act("decision", { confirm: true })}
        >
          Подтвердить решение
        </button>
      )}
      {c.signMethod === "onsite" && !c.valid && (
        <aside>
          Очный осмотр отмечен. После проверки доступна учебная подпись.
        </aside>
      )}
      {c.recheck && (
        <aside>
          Проект требует повторной проверки. Верните его на доработку.
        </aside>
      )}
      {c.signErrors.length > 0 && (
        <details>
          <summary>Отклонённые подписи · {c.signErrors.length}</summary>
          {c.signErrors.map((x: Data) => (
            <p key={x.at}>
              {date(x.at)} · {x.cause} {x.resolved ? "· устранено" : ""}
            </p>
          ))}
        </details>
      )}
      {c.canSign ? (
        <>
          <label>
            Повторите учебный код врача
            <input
              type="password"
              autoComplete="off"
              value={pass}
              onChange={(e) => pwd(e.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={!pass}
            onClick={() =>
              act("sign", { confirm: true, password: pass, fault })
            }
          >
            <LockKeyhole /> Подписать учебное направление
          </button>
          <details>
            <summary>Проверка подписи</summary>
            <select
              aria-label="Сценарий подписи"
              onChange={(e) => fail(e.target.value)}
              value={fault}
            >
              <option value="">Без сбоя</option>
              <option value="invalid">Недействительная подпись</option>
              <option value="tamper">Изменение документа</option>
            </select>
          </details>
        </>
      ) : (
        !c.signMethod &&
        !c.valid && (
          <aside>Дистанционная подпись отключена. Доступен очный осмотр.</aside>
        )
      )}
      {(["draftDoc", "ready"].includes(c.state) ||
        (c.state === "signed" && !c.slot && c.booking !== "waiting")) && (
        <>
          <label>
            Причина исправления
            <input value={text} onChange={(e) => set(e.target.value)} />
          </label>
          <button
            disabled={!text.trim()}
            onClick={() => send(c.state === "signed" ? "correct" : "return")}
          >
            {c.state === "signed"
              ? "Создать новую версию"
              : "Вернуть проект на доработку"}
          </button>
        </>
      )}
      {c.docs.length > 1 && (
        <details>
          <summary>Предыдущие версии</summary>
          {c.docs.slice(0, -1).map((d: Data) => (
            <p key={d.version}>
              №{d.version} · {d.profile} · {d.basis} · {d.status}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
function ReviewTools({ c, act }: { c: Data; act: Change }) {
  const [fact, select] = useState(""),
    [correction, write] = useState(""),
    [reason, justify] = useState(""),
    [audit, records] = useState<Data[]>([]);
  return (
    <>
      {c.confirmations.slice(-1).map((x: Data) => (
        <small key={x.at}>
          Пациент подтвердил версию {x.v} · {date(x.at)}
        </small>
      ))}
      {c.summary.missing?.length > 0 && (
        <aside>Нужно уточнить · {c.summary.missing.join(", ")}</aside>
      )}
      {c.edits.map((x: Data) => (
        <aside key={x.v}>
          <b>
            {x.key} · {x.original} → {x.value}
          </b>
          <p>{x.reason}</p>
          <small>
            {x.author} · {date(x.at)} ·{" "}
            {x.sourceVersion === c.summary.v
              ? "Текущая версия"
              : "Архивная версия " + x.sourceVersion}
          </small>
        </aside>
      ))}
      {c.state === "review" && c.summary.facts.length > 0 && (
        <details>
          <summary>Уточнить факт в резюме</summary>
          <label>
            Факт из ответов
            <select value={fact} onChange={(e) => select(e.target.value)}>
              <option value="">Выберите факт</option>
              {c.summary.facts.map((x: Data, i: number) => (
                <option value={i} key={i}>
                  {x.key} · {x.value}
                </option>
              ))}
            </select>
          </label>
          <label>
            Формулировка врача
            <input
              maxLength={300}
              value={correction}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <label>
            Основание правки
            <input
              maxLength={500}
              value={reason}
              onChange={(e) => justify(e.target.value)}
            />
          </label>
          <button
            disabled={!fact || !correction.trim() || !reason.trim()}
            onClick={() =>
              act("annotate", { fact: Number(fact), correction, text: reason })
            }
          >
            Сохранить правку
          </button>
        </details>
      )}
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) void api("audit/" + c.id).then(records);
        }}
      >
        <summary>Журнал действий</summary>
        {audit.map((x, i) => (
          <p key={i}>
            {date(x.at)} · {x.actor} · v{x.v} · {x.event}
          </p>
        ))}
      </details>
    </>
  );
}
function useWorkTime(c: Data) {
  const flush = useRef<() => Promise<unknown>>(async () => {});
  useEffect(() => {
    if (!["review", "draftDoc", "ready"].includes(c.state)) return;
    let start = performance.now(),
      last = start,
      active = !document.hidden;
    const tick = async () => {
      const now = performance.now(),
        elapsed = Math.floor(Math.min(now, last + 30000) - start);
      start = now;
      if (active && elapsed >= 100)
        await api("work/" + c.id, { elapsed: Math.min(15000, elapsed) }).catch(
          () => {},
        );
    };
    function touch() {
      const now = performance.now();
      if (now - last > 30000) start = now;
      last = now;
    }
    function visibility() {
      void tick();
      active = !document.hidden;
      touch();
    }
    flush.current = tick;
    const timer = window.setInterval(tick, 5000);
    document.addEventListener("visibilitychange", visibility);
    const inputs = ["pointerdown", "keydown", "scroll"];
    inputs.forEach((k) => window.addEventListener(k, touch));
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      inputs.forEach((k) => window.removeEventListener(k, touch));
      flush.current = async () => {};
    };
  }, [c.id, c.state]);
  return flush;
}
function DoctorCase({
  c,
  act,
  profiles,
}: {
  c: Data;
  act: Change;
  profiles: string[];
}) {
  const s = c.summary;
  const flush = useWorkTime(c);
  const submit: Change = async (action, options) => {
    await flush.current();
    return act(action, options);
  };
  return (
    <>
      <h2>
        {c.patient} · {status(c)}
      </h2>
      <div className="columns">
        <div>
          <section className="card">
            <h3>Исходные ответы</h3>
            <p className="quote">{c.answers.text}</p>
            {c.answers.zones.length > 0 && <Body zones={c.answers.zones} />}
            {["duration", "injury", "note", "mismatch"].map((k, i) => (
              <p key={k}>
                {["Срок", "Травма", "Дополнение", "Уточнение"][i]} ·{" "}
                {c.answers[k] || "—"}
              </p>
            ))}
            <Dialogue c={c} />
            {c.versions.length > 0 && (
              <details>
                <summary>Версии ответов и изменения</summary>
                {[...c.versions].reverse().map((v) => (
                  <div key={v.v}>
                    <b>
                      Версия {v.v} · {date(v.at)}
                    </b>
                    {Object.keys(v.answers).map(
                      (k, i) =>
                        JSON.stringify(v.answers[k]) !==
                          JSON.stringify(c.answers[k]) && (
                          <p key={i}>
                            {k === "zones"
                              ? "Карта · " +
                                v.answers[k]
                                  .map(
                                    (z: Zone) => z.name + " " + z.level + "/10",
                                  )
                                  .join(", ")
                              : v.answers[k] || "—"}{" "}
                            →{" "}
                            {k === "zones" ? "см. текущую карту" : c.answers[k]}
                          </p>
                        ),
                    )}
                  </div>
                ))}
              </details>
            )}
            <Timeline c={c} />
          </section>
        </div>
        <div>
          <section className="card">
            <Mode c={c} />
            <Summary c={c} />
            <ReviewTools key={c.v} c={c} act={submit} />
            <h3>Предварительный маршрут</h3>
            {s.hypothesis}
            <p>
              Только для врача. Учебное правило не определяет клинические
              показания.
            </p>
            {s.refs.length === 0 && <small>Нет источников</small>}
            {s.refs.map((r: Data) => (
              <details key={r.id}>
                <summary>
                  {r.title} · {r.status}
                </summary>
                {r.origin} · {r.type} · {r.date} · v{r.version} · § {r.section}
                <p>{r.text}</p>
              </details>
            ))}
            {s.votes?.length > 0 && (
              <details>
                <summary>Сверка фактов тремя агентами</summary>
                <p>
                  Голоса за включение факта. При расхождении решает врач. Роли
                  на одной модели зависимы.
                </p>
                {s.votes.map((x: Data, i: number) => (
                  <p key={i}>
                    {x.key} · {x.count} из 3 ·{" "}
                    {x.passed
                      ? "проверить по источнику"
                      : "нужна ручная сверка"}
                  </p>
                ))}
              </details>
            )}
            <details>
              <summary>Журнал агентов · {s.runs.length}</summary>
              {s.runs.map((r: Data) => (
                <p key={r.agent}>
                  {r.agent} · {r.provider}/{r.model} · {r.ms} мс · {r.status}
                </p>
              ))}
            </details>
          </section>
          <Decision key={c.state} c={c} act={submit} profiles={profiles} />
        </div>
      </div>
    </>
  );
}
function Metrics() {
  const [local, choose] = useState(false);
  const [info, set] = useState<Data>(),
    [busy, wait] = useState(false);
  const load = () => api("metrics").then(set);
  useEffect(() => {
    void load();
  }, []);
  if (!info) return <>Загрузка…</>;
  const e = info.events,
    r = info.run;
  const min = (x: number | null) => (x == null ? "нет данных" : x + " мин");
  return (
    <section className="card">
      <h2>Учебные маршруты</h2>
      <p>
        События стенда · {date(e.start)} — {date(e.end)} · {e.done} из {e.n}{" "}
        визитов состоялись
      </p>
      <h3>От обращения до приёма · медиана {min(e.main)}</h3>
      <p>
        Незавершённые ·{" "}
        {e.n ? Math.round((100 * e.open) / e.n) + "%" : "нет данных"} · текущая
        медиана {min(e.pending)}
      </p>
      <p>
        До подписи · {min(e.signed)} / После подписи · {min(e.after)} / На
        рассмотрении · {min(e.review)}
      </p>
      <div className="measures">
        {[
          [
            "Активное время врача",
            min(e.work),
            "Медиана · " + e.workCount + " замеров по обращениям",
          ],
          [
            "Исправления резюме",
            e.corrected + " из " + e.reviewed,
            "После проверки ответов",
          ],
          [
            "Без свободных мест",
            e.observed ? e.full + " из " + e.observed : "Нет данных",
            "Симуляций отдельно · " + e.simulated,
          ],
          [
            "Лист ожидания",
            e.wait,
            "Уточнений · " +
              e.questions +
              " · Осмотров · " +
              (e.visits ?? "нет данных"),
          ],
        ].map(([label, value, hint]) => (
          <aside key={label}>
            {label}
            <h3>{value}</h3>
            <small>{hint}</small>
          </aside>
        ))}
      </div>
      <details>
        <summary>Как защитить сводную статистику</summary>
        <p>
          Эксперимент на отдельном наборе из {info.privacy.n} вымышленных
          ответов без связи с обращениями. Для демонстрации MPC число делится на
          две случайные доли. Сумма после объединения · {info.privacy.joined}.
          Обе стороны имитируются в одном процессе.
        </p>
        <p>
          Локальная дифференциальная приватность · с вероятностью ¼ меняем
          каждый ответ на обратный. При ε = ln 3 за один ответ получили{" "}
          {info.privacy.reported} положительных. Оценка с поправкой ·{" "}
          {info.privacy.estimate} из 100. Повторный запуск меняет результат. Для
          рабочей статистики защита не включена.
        </p>
      </details>
      <hr />
      <h2>Сравнение режимов</h2>
      <p>
        Отдельный синтетический набор. Не доказывает клиническую эффективность.
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={local}
          onChange={(e) => choose(e.target.checked)}
        />
        Использовать локальные сети для разбора слов
      </label>
      <button
        disabled={busy}
        onClick={async () => {
          wait(true);
          try {
            await api("metrics/run?local=" + local, {});
            await load();
          } finally {
            wait(false);
          }
        }}
      >
        {busy ? "Выполняется…" : "Запустить сравнение"}
      </button>
      {r && (
        <>
          <p>
            Набор v{r.version} · {r.n} примеров · {date(r.at)} · стоимость
            неизвестна
          </p>
          <div className="results">
            {r.rows.map((v: Data) => (
              <aside key={v.mode}>
                <b>{labels[v.mode]}</b>
                <p>
                  {v.models.join(", ") || "Правила"} · {v.calls} выз. · {v.ms}{" "}
                  мс
                </p>
                Ошибок · {v.errors}
                <br />
                Пропуски · {v.missing}/{v.total}
                <br />
                Без подтверждения · {v.unsupported}
                <br />
                Сторона / отрицание · {v.side} / {v.neg}
                <br />
                Ссылки · {v.facts ? v.links + "/" + v.facts : "не рассчитано"}
                <br />
                Пропуск тревоги / ложная · {v.miss} / {v.fp}
                <br />
                Передано человеку · {v.hand}/{v.incomplete ?? 4}
              </aside>
            ))}
          </div>
          <aside>
            Два пути с 1 января. Подпись 2 и 5 января, приём 8 января. Выигрыш
            по оформлению · {r.counter.form} дн. По визиту · {r.counter.visit}{" "}
            дн.
          </aside>
        </>
      )}
    </section>
  );
}

function App() {
  const [info, set] = useState<Data>(),
    [page, view] = useState("home"),
    [modal, show] = useState(""),
    [id, pick] = useState(sessionStorage.cid || ""),
    [filter, choose] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const retry = useRef({ data: "", key: "" });
  const [alarm, signal] = useState("");
  const user = info?.user,
    patient = user?.role === "patient",
    staff = user?.role === "staff",
    c = info?.cases.find((o: Data) => o.id === id);
  function open(cid = "", p = "home") {
    retry.current = { data: "", key: "" };
    signal("");
    sessionStorage.cid = cid;
    pick(cid);
    view(p);
    warn("");
    choose("");
    window.scrollTo(0, 0);
  }
  async function load() {
    set(await api("cases"));
  }
  function problem(e: Error) {
    warn(
      e.message === "Failed to fetch"
        ? "Нет связи с сервером. Ввод сохранён на экране. Повторите действие."
        : e.message,
    );
    if (!sessionStorage.token) {
      set(undefined);
      show("login");
    }
  }
  useEffect(() => {
    const catchError = (e: PromiseRejectionEvent) => {
      problem(e.reason);
      e.preventDefault();
    };
    window.addEventListener("unhandledrejection", catchError);
    async function init() {
      if (!sessionStorage.token)
        sessionStorage.token = (
          await api("sessions", { login: "anna", password: "1111" })
        ).token;
      await load();
    }
    void init();
    return () => window.removeEventListener("unhandledrejection", catchError);
  }, []);
  const act: Change = async (action, options = {}) => {
    if (action === "alarm") signal(id);
    const data = JSON.stringify([
      id,
      c.v,
      action,
      { ...options, password: undefined },
    ]);
    if (retry.current.data !== data)
      retry.current = { data, key: crypto.randomUUID() };
    wait(true);
    warn("");
    try {
      const result = await api("cases/" + id + "/" + action, {
        v: c.v,
        key: retry.current.key,
        ...options,
      });
      set({
        ...info,
        cases: info!.cases.map((x: Data) => (x.id === id ? result : x)),
      });
      return result;
    } finally {
      wait(false);
    }
  };
  async function home() {
    open();
    await load();
  }
  const help = () => show("help");
  const list = info?.cases.filter(
    (o: Data) =>
      !filter ||
      filter === o.state ||
      (filter === "warn" && o.summary?.warnings?.length) ||
      (filter === "time" && o.overdue) ||
      (filter === "failure" && o.failure) ||
      (filter === "issue" && o.issue) ||
      (filter === "empty" && o.state === "signed" && !o.slot),
  );
  const main = (p: string) => !id && page === p;
  return (
    <>
      <header>
        <nav>
          <button className="logo" onClick={home}>
            <span className="mark">
              <HeartPulse />
            </span>
            МедГарант
          </button>
          <div className="navlinks">
            <button aria-current={main("home")} onClick={home}>
              {patient ? "Главная" : staff ? "Обращения" : "Очередь"}
            </button>
            {(patient || staff) && (
              <button
                aria-current={main("all")}
                onClick={() => {
                  open("", "all");
                  void load();
                }}
              >
                {patient ? "Мои обращения" : "Показатели"}
              </button>
            )}
          </div>
          <button className="role" onClick={() => show("login")}>
            <span className="round">
              <UserRound />
            </span>
            {user
              ? labels[user.role] + " · " + user.name.split(" ")[0]
              : "Вход"}{" "}
            <ChevronDown />
          </button>
        </nav>
      </header>
      <main>
        <div className="bar">
          <span>
            <GraduationCap /> Учебный режим · Только вымышленные данные
          </span>
          <button className="link danger" onClick={help}>
            <PhoneCall />
            Экстренная помощь
          </button>
        </div>
        {busy && (
          <div role="status" className="toast">
            Сохраняем…
          </div>
        )}
        {error && (
          <div className="toast" role="alert">
            <TriangleAlert />
            {error}
            <button
              onClick={() => {
                warn("");
                void load();
              }}
            >
              Обновить
            </button>
            <button aria-label="Закрыть" onClick={() => warn("")}>
              <X />
            </button>
          </div>
        )}
        {(id || !["home", "all"].includes(page)) && (
          <button className="link back" onClick={home}>
            <ArrowLeft /> {patient ? "В кабинет" : "К списку"}
          </button>
        )}
        <div inert={busy}>
          {!info ? (
            <p>Загрузка кабинета…</p>
          ) : c ? (
            <>
              <div className="bar">
                <span>
                  Обращение № {id.slice(0, 6)} · {date(c.created)}
                </span>
                <button className="link" onClick={load}>
                  <RefreshCw />
                  Обновить
                </button>
              </div>
              {c.state === "alarm" || alarm === c.id ? (
                <Emergency />
              ) : patient ? (
                c.state === "draft" ? (
                  <Intake key={c.id} c={c} act={act} back={home} />
                ) : (
                  <PatientCase c={c} act={act} />
                )
              ) : staff ? (
                <section className="card">
                  <h2>{status(c)}</h2>
                  {c.slot && <p>{date(c.slot)} · учебное расписание</p>}
                  {c.issue && (
                    <aside>Запрос на проверку ошибки или пересмотр</aside>
                  )}
                  <div className="buttons">
                    {c.issue && c.escalated && (
                      <button onClick={() => act("resolve", { confirm: true })}>
                        Подтвердить разбор ошибки
                      </button>
                    )}
                    {c.state === "pending" && (
                      <button onClick={() => act("retry")}>
                        Повторить доставку
                      </button>
                    )}
                    {c.booking === "booked" && (
                      <button
                        className="primary"
                        onClick={() => act("visit", { confirm: true })}
                      >
                        Симулятор · Приём состоялся
                      </button>
                    )}
                    <button
                      disabled={c.escalated}
                      onClick={() => act("escalate")}
                    >
                      {c.escalated
                        ? "Передано старшему координатору"
                        : "Передать ответственному"}
                    </button>
                  </div>
                  <Timeline c={c} />
                </section>
              ) : (
                <DoctorCase c={c} act={act} profiles={info.profiles} />
              )}
            </>
          ) : page === "declined" ? (
            <div className="card narrow">
              <h2>Обращение через сотрудника</h2>Для обычного обращения
              обратитесь в регистратуру своей поликлиники. Медицинский текст не
              сохранён. Участие ИИ не обязательно.
            </div>
          ) : !["home", "all"].includes(page) ? (
            <Consent
              initial={page}
              done={async (result) => {
                await load();
                open(result?.id, result ? "home" : "declined");
              }}
            />
          ) : staff && page === "all" ? (
            <Metrics />
          ) : (
            <>
              {patient && page === "home" && (
                <Home
                  anna={user.id === "anna"}
                  start={(v) => open("", v)}
                  help={help}
                />
              )}
              <div className="bar heading">
                <h2>
                  {patient
                    ? "Мои обращения"
                    : staff
                      ? "Контроль обращений"
                      : "Очередь терапевта"}
                </h2>
                <button className="link" onClick={load}>
                  <RefreshCw /> Обновить
                </button>
              </div>
              {!patient && (
                <div className="bar">
                  <label>
                    Фильтр
                    <select
                      value={filter}
                      onChange={(e) => choose(e.target.value)}
                    >
                      <option value="">Все обращения</option>
                      {[
                        ...new Set<string>(
                          info.cases.map((o: Data) => o.state),
                        ),
                      ].map((k) => (
                        <option key={k} value={k}>
                          {labels[k]}
                        </option>
                      ))}
                      <option value="time">
                        Ожидание более {info.sla} мин
                      </option>
                      <option value="failure">Сбой доставки или подписи</option>
                      {staff ? (
                        <>
                          <option value="issue">Сообщения об ошибках</option>
                          <option value="empty">Без записи</option>
                        </>
                      ) : (
                        <option value="warn">Расхождения</option>
                      )}
                    </select>
                  </label>
                </div>
              )}
              <section className="list">
                {!list.length ? (
                  <div className="empty">
                    <span className="tile">
                      <ClipboardList />
                    </span>
                    <div>
                      <b>
                        {patient
                          ? "Пока нет обращений"
                          : "Нет подходящих обращений"}
                      </b>
                      <small>
                        {patient
                          ? "Здесь появятся ответы терапевта, направления и записи на приём."
                          : "Обновите список или измените фильтр."}
                      </small>
                    </div>
                  </div>
                ) : (
                  list.map((o: Data) => (
                    <button
                      className="row"
                      key={o.id}
                      onClick={() => open(o.id)}
                    >
                      <span className="tile">
                        <FileText />
                      </span>
                      <span>
                        <b>
                          {o.patient ? o.patient + " · " : ""}Обращение №{" "}
                          {o.id.slice(0, 6)}
                        </b>
                        <small>
                          {date(o.created)}{" "}
                          {!patient && o.failure ? " · Сбой" : ""}
                          {!patient && o.overdue
                            ? " · " + o.waitingMinutes + " мин"
                            : ""}
                          {o.issue ? " · Проверка ошибки" : ""}{" "}
                          {o.overdue ? " · Превышен срок" : ""}{" "}
                          {o.summary?.warnings?.length
                            ? " · Проверить ответы"
                            : ""}
                        </small>
                      </span>
                      <span className="badge">
                        <Clock3 />
                        {status(o)}
                      </span>
                      <ChevronRight />
                    </button>
                  ))
                )}
              </section>
              {patient && page === "all" && (
                <button className="primary" onClick={() => open("", "multi")}>
                  <Plus />
                  Новое обращение
                </button>
              )}
            </>
          )}
        </div>
        <footer>
          <span>
            <ShieldCheck /> Учебная поликлиника № 1
          </span>
          <span>Екатеринбург · UTC+5</span>
        </footer>
      </main>
      {modal && (
        <dialog
          open
          ref={(e) => {
            if (e && !e.matches(":modal")) {
              e.close();
              e.showModal();
            }
          }}
          onCancel={() => show("")}
        >
          <button
            className="close"
            aria-label="Закрыть окно"
            onClick={() => show("")}
          >
            <X />
          </button>
          {modal === "help" ? (
            <Emergency />
          ) : (
            <>
              <Login
                done={() => {
                  show("");
                  void home();
                }}
              />
              {error && <p role="alert">{error}</p>}
              <button
                className="link"
                onClick={async () => {
                  if (sessionStorage.token) await api("logout", {});
                  sessionStorage.clear();
                  set(undefined);
                  warn("");
                }}
              >
                Завершить сеанс
              </button>
            </>
          )}
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
