import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";
import { db } from "./banco-e2e";

import type { Page } from "@playwright/test";

/** Toca na linha até a folha abrir (o clique antes da hidratação se perde). */
async function abrir(page: Page) {
  await expect(async () => {
    await page.getByText("Geladeira (1/3)").click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass();
}

let sessao: Sessao | undefined;
test.beforeEach(async ({ context }) => {
  sessao = await entrarComo(context);
});
test.afterEach(async () => apagarSessao(sessao));

test("extrato filtra, edita e exclui parcelas", async ({ page }) => {
  const casa = sessao!.casaId!;
  const cartao = (await admin.from("cartoes").insert({ casa_id: casa, nome: "Inter", dia_fechamento: 25, dia_vencimento: 5 }).select("id").single()).data!.id;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/lancar");
  await page.getByLabel("Valor").fill("300");
  await page.getByRole("button", { name: "Inter" }).click();
  await page.getByRole("button", { name: "Mercado" }).click();
  await page.getByRole("button", { name: "Mais parcelas" }).click();
  await page.getByRole("button", { name: "Mais parcelas" }).click();
  await page.getByPlaceholder("Ex.: Padaria").fill("Geladeira");
  await page.getByRole("button", { name: "Salvar gasto" }).click();
  await expect(page.locator(".toast")).toContainText("3 parcelas");

  const { data: ls } = await admin.from("lancamentos").select("mes_competencia").eq("cartao_id", cartao).order("parcela_numero");
  await page.goto(`/extrato?mes=${ls![0].mes_competencia}`);
  await expect(page.getByText("Geladeira (1/3)")).toBeVisible();
  await abrir(page);
  await page.getByLabel("Categoria").selectOption({ label: "Lazer" });
  await page.getByRole("button", { name: "Todas as parcelas" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const cats = (await (await db()).prepare("select c.nome from lancamentos l join categorias c on c.id = l.categoria_id where l.cartao_id = ?").bind(cartao).all<{ nome: string }>()).results;
  expect(cats.map((c) => c.nome)).toEqual(["Lazer", "Lazer", "Lazer"]);

  page.on("dialog", (d) => d.accept());
  await abrir(page);
  await page.getByRole("button", { name: "Excluir todas" }).click();
  await expect(page.getByText("Nada encontrado com esses filtros.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
