import { expect, test } from "@playwright/test";
import { apagarSessao, entrarComo, type Sessao } from "./ajuda";

let sessao: Sessao | undefined;
test.beforeEach(async ({ context }) => {
  sessao = await entrarComo(context);
});
test.afterEach(async () => apagarSessao(sessao));

test("cadastra cartão e gera convite", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/configuracoes");
  const novo = page.locator("section", { hasText: "Cartões" });
  await novo.getByLabel("Nome do cartão").fill("Nubank Ana");
  await novo.getByLabel("Dia de fechamento").fill("3");
  await novo.getByLabel("Dia de vencimento").fill("10");
  await novo.getByLabel("Limite (R$)").fill("5.000,00");
  await novo.getByRole("button", { name: "Adicionar cartão" }).click();
  await expect(novo.getByText("fecha dia 3 · vence dia 10")).toBeVisible();

  await page.getByLabel("E-mail do cônjuge").fill("conjuge@teste.local");
  await page.getByRole("button", { name: "Gerar convite" }).click();
  await expect(page.getByLabel("Link do convite")).toHaveValue(/\/convite\/[0-9a-f]+$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
