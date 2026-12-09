import { expect, test } from "@playwright/test";
import { apagarSessao, entrarComo, type Sessao } from "./ajuda";

let sessao: Sessao | undefined;
test.beforeEach(async ({ context }) => {
  sessao = await entrarComo(context);
});
test.afterEach(async () => apagarSessao(sessao));

test("celular: 5 links, botão Mais e sem rolagem lateral", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/painel");
  await expect(page.locator("nav a:visible")).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Mais" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("computador: navegação à esquerda", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/painel");
  const left = await page.locator("nav").evaluate((n) => n.getBoundingClientRect().left);
  expect(left).toBeLessThan(50);
});

test("sem login vai para /entrar", async ({ browser }) => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto("/painel");
  await expect(p).toHaveURL(/\/entrar\?volta=%2Fpainel/);
  await ctx.close();
});
