import { expect, test } from "@playwright/test";
import { semear } from "./semente";

let limpar: (() => Promise<void>) | undefined;
test.afterEach(async () => limpar?.());

test("painel com dados semeados", async ({ page, context }) => {
  ({ limpar } = await semear(context));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/painel");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mês pede atenção");
  await expect(page.locator(".why")).toContainText("Mercado passou do limite");
  await expect(page.locator(".kpi")).toHaveCount(9);
  await expect(page.locator(".row", { hasText: "A receber de terceiros" })).toContainText("R$ 130,00");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  const saiu = page.getByTestId("saiu").locator("b");
  const casal = await saiu.textContent();
  await page.getByRole("button", { name: "Você" }).click();
  await expect(page).toHaveURL(/quem=/);
  await expect.poll(async () => saiu.textContent(), { timeout: 5000 }).not.toBe(casal);
});

test("painel vazio mostra frases curtas", async ({ page, context }) => {
  const { entrarComo, apagarSessao } = await import("./ajuda");
  const s = await entrarComo(context);
  limpar = () => apagarSessao(s);
  await page.goto("/painel");
  await expect(page.getByText("Nenhum gasto neste mês.").first()).toBeVisible();
  await expect(page.locator(".kpi")).toHaveCount(9);
});
