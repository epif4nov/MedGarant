import { test, expect } from "@playwright/test";
test("Переход без ИИ, сбой доставки и очный осмотр", async ({
  page: p,
  browser,
}) => {
  await p.setViewportSize({ width: 390, height: 850 });
  await p.goto("/");
  const click = async (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await click("Начать с помощником");
  for (const box of await p.getByRole("checkbox").all()) await box.check();
  await click("Продолжить");
  await p.getByLabel("Жалобы").fill("Болит правое колено");
  await click("Далее");
  await p.locator(".map select").selectOption({ label: "Левое колено" });
  await click("Далее");
  await expect(p.getByText("Помогите уточнить ответ")).toBeVisible();
  await p.getByLabel("Ваше пояснение").fill("Проверить при встрече");
  await click("Продолжить без ИИ");
  await click("Перенести");
  await expect(p.getByLabel("Жалобы")).toHaveValue("Болит правое колено");
  await click("Проверить");
  await p.getByText("Учебные проверки").click();
  await p.getByLabel("Сценарий сбоя").selectOption("delivery");
  await click("Передать терапевту");
  await expect(p.locator("h2")).toHaveText("Не доставлено");
  await click("Повторить отправку");
  await expect(p.locator("h2")).toHaveText("Получено поликлиникой");
  const id = (await p.evaluate(() => sessionStorage.cid)).slice(0, 6);
  const doc = await browser.newPage();
  await doc.goto("/");
  await doc.locator(".role").filter({ hasText: "Анна" }).click();
  await doc.locator("dialog input").fill("2222");
  await doc.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(doc.locator(".role")).toContainText("Елена");
  await doc.locator(".row").filter({ hasText: id }).click();
  await expect(
    doc.getByText("Дистанционная подпись отключена.", { exact: false }),
  ).toBeVisible();
  await expect(doc.getByText("Подписать учебное направление")).toHaveCount(0);
  await doc.getByText("Взять в работу").click();
  await doc
    .locator("textarea")
    .fill("Согласуйте время осмотра с регистратурой");
  await doc.getByText("Пригласить на осмотр").click();
  await expect(doc.locator("h2")).toContainText("Приглашение на осмотр");
  await p.reload();
  await expect(p.locator("h2")).toHaveText("Приглашение на осмотр");
  await doc.getByText("Симулятор · Осмотр состоялся").click();
  await doc.getByText("Уточнить факт в резюме").click();
  await doc.getByLabel("Факт из ответов").selectOption("0");
  await doc.getByLabel("Формулировка врача").fill("Сторона требует сверки");
  await doc.getByLabel("Основание правки").fill("Различия со схемой");
  await doc.getByText("Сохранить правку").click();
  await expect(doc.getByText("Различия со схемой")).toBeVisible();
  await doc.getByLabel("Профиль специалиста").selectOption({ index: 1 });
  await doc.locator("textarea").fill("Осмотр на стенде");
  await doc.getByText("Подготовить направление").click();
  await doc.getByText("Подтвердить решение").click();
  await doc.locator("input[type=password]").fill("2222");
  await doc.getByText("Подписать учебное направление").click();
  await expect(doc.locator(".document")).toContainText("целостность проверена");
  await p.reload();
  await expect(p.locator(".document")).toContainText("После осмотра");
  await p.getByLabel("Симуляция отсутствия мест").check();
  await click("В лист ожидания");
  await expect(p.locator("h2")).toContainText("В листе ожидания");
  await doc.close();
});
