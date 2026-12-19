import { test, expect, Page } from "@playwright/test";
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
const shot = async (p: Page, name: string) => {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: "docs/screenshots/" + name + ".png",
    fullPage: true,
  });
};
async function login(p: Page, user: string) {
  await p.goto("/");
  await p.locator(".role").filter({ hasText: "Анна" }).click();
  await p.locator("dialog select").selectOption(user);
  await p.locator("dialog input").fill(user === "staff" ? "3333" : "2222");
  await click(p, "Войти");
  await expect(p.locator(".role")).toContainText(
    user === "staff" ? "Мария" : "Елена",
  );
}
async function begin(p: Page, name = "Попробовать на примере Анны") {
  await p.goto("/");
  await p.getByRole("button", { name }).click();
  for (const box of await p.getByRole("checkbox").all()) await box.check();
  await click(p, "Продолжить");
  await expect(p.getByLabel("Жалобы")).toBeVisible();
}
test("Анна • три сеанса и уточнение", async ({ browser, page: p }) => {
  await p.goto("/");
  await expect(p.locator(".hero")).toBeVisible();
  for (const width of [360, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 940 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if ([390, 1440].includes(width) && (await p.locator(".empty").count()))
      await shot(p, "home-" + width);
  }
  await begin(p);
  await click(p, "Далее");
  await p.locator(".map select").selectOption({ label: "Правое колено" });
  await p.getByRole("slider").press("ArrowRight");
  await expect(p.getByText("Интенсивность · 6 из 10")).toBeVisible();
  await shot(p, "map");
  await p.locator(".map").screenshot({path:"docs/screenshots/zones.png"});
  await click(p, "Далее");
  await click(p, "Не помню");
  await expect(p.locator("h2")).toHaveText("Что ещё важно знать врачу?");
  await click(p, "Пропустить");
  await expect(p.getByText("Проверьте ответы")).toBeVisible();
  await click(p, "Передать терапевту");
  await expect(
    p.getByRole("heading", { name: "Получено поликлиникой" }),
  ).toBeVisible();
  const id = (await p.evaluate(() => sessionStorage.cid)).slice(0, 6);
  const d = await browser.newPage();
  const s = await browser.newPage();
  await login(d, "doctor");
  await d.locator(".row").filter({ hasText: id }).click();
  await click(d, "Взять в работу");
  await d.locator("textarea").fill("При ходьбе тоже?");
  await click(d, "Запросить уточнение");
  await expect(d.getByText("При ходьбе тоже?")).toBeVisible();
  await p.reload();
  await p
    .getByLabel("Жалобы · можно исправить")
    .fill("Уже неделю болит правое колено при ходьбе");
  await p.getByLabel("Ответ врачу").fill("Да, при ходьбе тоже");
  await click(p, "Отправить ответ");
  await expect(p.locator("h2")).toHaveText("Ответ получен");
  await d.reload();
  await expect(d.getByText("Ответ · Да, при ходьбе тоже")).toBeVisible();
  await click(d, "Взять в работу");
  await d
    .getByLabel("Профиль специалиста")
    .selectOption({ label: "Травматолог-ортопед" });
  await d
    .locator("textarea")
    .fill("Учебный пример. Обращение по поводу боли в колене");
  await shot(d, "doctor");
  await d.locator(".columns .card").last().screenshot({path:"docs/screenshots/decision.png"});
  await click(d, "Подготовить направление");
  await click(d, "Подтвердить решение");
  await d.locator("input[type=password]").fill("2222");
  await click(d, "Подписать учебное направление");
  await expect(d.locator(".document")).toContainText("целостность проверена");
  await p.reload();
  await p.locator(".slots button").first().click();
  await click(p, "Записаться");
  await expect(p.locator("h2")).toHaveText("Запись подтверждена");
  await shot(p, "booked");
  await p.locator(".document").screenshot({path:"docs/screenshots/referral.png"});
  await login(s, "staff");
  await s.locator(".row").filter({ hasText: id }).click();
  await click(s, "Симулятор · Приём состоялся");
  await expect(s.locator("h2")).toHaveText("Приём состоялся");
  await p.reload();
  await expect(p.locator("h2")).toHaveText("Приём состоялся");
  await click(s, "Показатели");
  await click(s, "Запустить сравнение");
  await expect(s.locator(".results")).toBeVisible();
  await d.close();
  await s.close();
});
test("Обычная форма и тревога", async ({ page: p }) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await begin(p, "Обратиться без ИИ");
  await p.getByLabel("Жалобы").fill("Усталость");
  await click(p, "Проверить");
  await expect(p.locator("h2")).toHaveText("Проверьте ответы");
  await click(p, "Передать терапевту");
  await expect(p.locator("h2")).toHaveText("Получено поликлиникой");
  await click(p, "В кабинет");
  await begin(p, "Начать с помощником");
  await p.getByLabel("Жалобы").fill("учебная тревога");
  await expect(
    p.getByRole("heading", { name: "Экстренная помощь" }),
  ).toBeVisible();
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
});
