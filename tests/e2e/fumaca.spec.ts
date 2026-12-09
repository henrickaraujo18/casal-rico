import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";
import { faturaDaCompra } from "../../src/dominio/fatura";
import { hojeSP, indiceMes } from "../../src/dominio/datas";

let s: Sessao | undefined;
test.afterEach(async () => apagarSessao(s));

const ROTAS = ["/painel", "/extrato", "/lancar", "/faturas", "/faturas/importar", "/receber", "/contas", "/planejamento", "/configuracoes"];

test("fumaça: o fluxo inteiro do casal", async ({ page, context }) => {
  test.setTimeout(120_000);
  const erros: string[] = [];
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  page.on("pageerror", (e) => erros.push(e.message));

  s = await entrarComo(context, { nome: "Henrique" });
  const casa = s.casaId!;
  const eu = (await admin.from("membros").select("id").eq("casa_id", casa).single()).data!.id;
  const conta = (await admin.from("contas").insert({ casa_id: casa, nome: "Inter conta", tipo: "corrente", dono_membro_id: eu, saldo_inicial: 300000, principal: true }).select("id").single()).data!.id;
  const cartao = (await admin.from("cartoes").insert({ casa_id: casa, nome: "Nubank", dia_fechamento: 3, dia_vencimento: 10, limite: 500000, dono_membro_id: eu, cor: "#8a05be", conta_pagadora_id: conta }).select("id").single()).data!.id;
  // uma compra numa fatura já fechada, para pagar
  const hoje = hojeSP();
  const ant = faturaDaCompra({ id: cartao, diaFechamento: 3, diaVencimento: 10 }, hoje, -1);
  const fid = (await admin.rpc("obter_ou_criar_fatura", { cartao, fechamento: ant.fechamento, vencimento: ant.vencimento })).data;
  await admin.from("lancamentos").insert({ casa_id: casa, tipo: "despesa", valor: 40000, data: hoje, mes_competencia: indiceMes(hoje), forma: "credito", membro_id: eu, cartao_id: cartao, fatura_id: fid, descricao: "Farmácia" });

  await page.setViewportSize({ width: 390, height: 844 });

  // 1. Pix para a Mãe (terceiro novo) e crédito parcelado nosso
  await page.goto("/lancar");
  await page.getByLabel("Valor").fill("50");
  await page.getByRole("button", { name: "Pix" }).click();
  await page.getByRole("button", { name: "Saúde" }).click();
  await page.getByPlaceholder("Ex.: Padaria").fill("Remédio da mãe");
  await page.getByLabel("É de terceiro?").selectOption("+");
  await page.getByLabel("Nome da nova pessoa").fill("Mãe");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.getByRole("button", { name: "Salvar gasto" }).click();
  await expect(page.locator(".toast")).toContainText("Salvo.");

  await page.getByLabel("Valor").fill("300");
  await page.getByRole("button", { name: "Nubank" }).click();
  await page.getByRole("button", { name: "Moradia" }).click();
  await page.getByPlaceholder("Ex.: Padaria").fill("Geladeira");
  await page.getByRole("button", { name: "Mais parcelas" }).click();
  await page.getByRole("button", { name: "Mais parcelas" }).click();
  await page.getByRole("button", { name: "Salvar gasto" }).click();
  await expect(page.locator(".toast")).toContainText("3 parcelas");

  // 2. Extrato mostra os dois
  await page.goto("/extrato");
  await expect(page.getByText("Remédio da mãe")).toBeVisible();
  await expect(page.getByText("Geladeira (1/3)")).toBeVisible();

  // 3. Painel atualizado (compra da Mãe fica fora)
  await page.goto("/painel");
  await expect(page.locator(".row", { hasText: "A receber de terceiros" })).toContainText("R$ 50,00");
  await expect(page.getByTestId("saiu")).toContainText("R$ 500,00"); // farmácia 400 + 1ª parcela 100

  // 4. Pagar a fatura fechada
  await page.goto("/faturas");
  const nubank = page.getByRole("region", { name: "Cartão Nubank" });
  await nubank.getByRole("button", { name: "Pagar com Inter conta" }).click();
  await expect(nubank.locator(".hint")).toHaveCount(0);

  // 5. Conferir saldo: 3000 − 50 − 400 = 2550; banco mostra 2540
  await page.goto("/contas");
  const inter = page.getByRole("group", { name: "Conta Inter conta" });
  await expect(inter.locator(".val")).toHaveText("R$ 2.550,00");
  await inter.getByRole("button", { name: "Conferir saldo" }).click();
  await page.getByRole("dialog").getByLabel("Saldo real (R$)").fill("2.540,00");
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar saldo" }).click();
  await expect(inter.locator(".val")).toHaveText("R$ 2.540,00");

  // 6. Recebimento da Mãe
  await page.goto("/receber");
  const mae = page.getByRole("region", { name: "A receber de Mãe" });
  await mae.getByRole("button", { name: "Recebi R$ 50,00" }).click();
  await expect(mae).toContainText("já recebeu R$ 50,00");

  // 7. Importar o CSV do fixture com revisão
  await page.goto("/faturas/importar");
  await page.getByLabel("Arquivo da fatura").setInputFiles("tests/fixtures/fatura-exemplo.csv");
  await expect(page.getByRole("heading", { name: "Revise antes de salvar" })).toBeVisible();
  for (const sel of await page.locator("select[aria-label^='Categoria de']").all()) await sel.selectOption({ label: "Outros" });
  await page.getByRole("button", { name: /^Salvar \d+ lançamentos$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "salvos" })).toContainText("salvos no Nubank");

  // 8. Nenhuma rota rola de lado em 390px
  for (const r of ROTAS) {
    await page.goto(r);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth), r).toBeLessThanOrEqual(390);
  }
  expect(erros).toEqual([]);
});

test("instalável: manifesto e ícones abertos sem login", async ({ browser }) => {
  const ctx = await browser.newContext();
  const r = await ctx.request.get("/manifest.webmanifest");
  expect(r.ok()).toBe(true);
  const m = await r.json();
  expect(m).toMatchObject({ name: "Finanças do Casal", short_name: "Finanças", start_url: "/lancar", display: "standalone", lang: "pt-BR" });
  for (const i of m.icons) expect((await ctx.request.get(i.src)).headers()["content-type"]).toBe("image/png");
  const p = await ctx.newPage();
  await p.goto("/entrar");
  await expect(p.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(p.locator('meta[name="theme-color"]').first()).toHaveAttribute("content", "#eaf4f1");
  await ctx.close();
});
