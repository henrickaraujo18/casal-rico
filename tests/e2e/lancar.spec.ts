import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";
import { db } from "./banco-e2e";

let sessao: Sessao | undefined;
test.beforeEach(async ({ context }) => {
  sessao = await entrarComo(context);
  await admin.from("cartoes").insert({ casa_id: sessao.casaId, nome: "Nubank", dia_fechamento: 3, dia_vencimento: 10 });
});
test.afterEach(async () => apagarSessao(sessao));

test("lança no crédito em 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/lancar");
  await page.getByLabel("Valor").fill("87,50");
  await page.getByRole("button", { name: "Nubank" }).click();
  await page.getByRole("button", { name: "Mercado" }).click();
  const aviso = page.locator(".hint");
  await expect(aviso).toContainText("fecha");
  await expect(aviso).toContainText("vence");
  await page.getByRole("button", { name: "Salvar gasto" }).click();
  await expect(page.locator(".toast")).toContainText("Salvo.");
  await expect(page.getByLabel("Valor")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Nubank" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  const { data } = await admin.from("lancamentos").select("valor, forma").eq("casa_id", sessao!.casaId!);
  expect(data).toEqual([{ valor: 8750, forma: "credito" }]);
});

test("valor vazio mostra erro e não salva", async ({ page }) => {
  await page.goto("/lancar");
  await page.getByRole("button", { name: "Mercado" }).click();
  await page.getByRole("button", { name: "Salvar gasto" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Digite o valor do gasto." })).toBeVisible();
});

test("nome de nova pessoa digitado conta mesmo sem tocar em Adicionar", async ({ page }) => {
  const eu = (await admin.from("membros").select("id").eq("casa_id", sessao!.casaId!).single()).data!.id;
  await admin.from("contas").insert({ casa_id: sessao!.casaId, nome: "Inter conta", tipo: "corrente", dono_membro_id: eu, saldo_inicial: 0, principal: true });
  await page.goto("/lancar");
  await page.getByLabel("Valor").fill("50");
  await page.getByRole("button", { name: "Pix" }).click();
  await page.getByRole("button", { name: "Saúde" }).click();
  await page.getByLabel("É de terceiro?").selectOption("+");
  await page.getByLabel("Nome da nova pessoa").fill("Mãe");
  await page.getByRole("button", { name: "Salvar gasto" }).click();
  await expect(page.locator(".toast")).toContainText('Fica em "A receber" de Mãe');
  const r = await (await db()).prepare("select t.nome from lancamentos l join terceiros t on t.id = l.terceiro_id where l.casa_id = ?").bind(sessao!.casaId!).all();
  expect(r.results).toEqual([{ nome: "Mãe" }]);
});

test("sem cartão cadastrado, Lançar leva ao cadastro do cartão", async ({ page, context }) => {
  const s = await entrarComo(context);
  try {
    await page.goto("/lancar");
    await page.getByRole("link", { name: "+ Cartão de crédito" }).click();
    await expect(page).toHaveURL(/\/configuracoes#s-cartoes/);
    await expect(page.getByRole("heading", { name: "Cartões" })).toBeVisible();
  } finally {
    await apagarSessao(s);
  }
});
