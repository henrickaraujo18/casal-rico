import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";

let s: Sessao | undefined;
test.afterEach(async () => apagarSessao(s));

const CSV = `date,title,amount
2026-10-20,Loja de Moveis 03/10,189.00
2026-12-15,Aplicativo de transporte,25.90
2026-12-18,Estorno Padaria,-12.50
2026-12-19,Pagamento recebido,-500.00
`;

test("importa CSV com revisão; PDF mostra aviso", async ({ page, context }) => {
  s = await entrarComo(context, { nome: "Henrique" });
  const eu = (await admin.from("membros").select("id").eq("casa_id", s.casaId!).single()).data!.id;
  await admin.from("cartoes").insert({ casa_id: s.casaId, nome: "Nubank", dia_fechamento: 3, dia_vencimento: 10, limite: 500000, dono_membro_id: eu, cor: "#8a05be" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/faturas");
  await page.getByRole("link", { name: "Importar fatura" }).click();
  await expect(page).toHaveURL(/\/faturas\/importar/);

  await page.getByLabel("Arquivo da fatura").setInputFiles({ name: "fatura.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.getByRole("alert").filter({ hasText: "PDF" })).toHaveText("Leitura de PDF ainda não ativada; use CSV ou OFX.");

  await page.getByLabel("Arquivo da fatura").setInputFiles({ name: "nubank.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
  await expect(page.getByRole("heading", { name: "Revise antes de salvar" })).toBeVisible();
  await expect(page.getByTestId("conferencia")).toContainText("Soma das linhas");
  const moveis = page.getByRole("group", { name: "Loja de Moveis" });
  await expect(moveis).toContainText("cria as parcelas 3 a 10");
  await expect(page.getByRole("group", { name: "Pagamento recebido" }).getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByRole("button", { name: /^Salvar/ })).toBeDisabled(); // falta categoria

  await page.getByLabel("Categoria de Loja de Moveis").selectOption({ label: "Moradia" });
  await page.getByLabel("Categoria de Aplicativo de transporte").selectOption({ label: "Transporte/Carro" });
  await page.getByRole("button", { name: "Salvar 10 lançamentos" }).click();
  await expect(page.getByRole("status").filter({ hasText: "salvos" })).toHaveText("10 lançamentos salvos no Nubank.");

  await page.getByRole("button", { name: "Importar outra" }).click();
  await page.getByLabel("Arquivo da fatura").setInputFiles({ name: "nubank.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
  await expect(page.getByTestId("conferencia")).toContainText("3 já lançadas · 1 nova");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
