import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";
import { hojeSP } from "../../src/dominio/datas";

let s: Sessao | undefined;
test.afterEach(async () => apagarSessao(s));

test("salário recorrente aparece para confirmar no painel; dívida e objetivo", async ({ page, context }) => {
  s = await entrarComo(context, { nome: "Henrique" });
  const eu = (await admin.from("membros").select("id").eq("casa_id", s.casaId!).single()).data!.id;
  await admin.from("contas").insert({ casa_id: s.casaId, nome: "Inter conta", tipo: "corrente", dono_membro_id: eu, saldo_inicial: 0, principal: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/planejamento");

  const rec = page.getByRole("region", { name: /Recorrências/ });
  await rec.getByText("Nova recorrência").click();
  await rec.getByLabel("Tipo").selectOption("receita");
  await rec.getByLabel("Nome").fill("Salário");
  await rec.getByLabel("Valor (R$)").fill("5.000");
  await rec.getByLabel("Todo dia").fill(String(Number(hojeSP().slice(8))));
  await rec.getByLabel("Categoria").selectOption({ label: "Salário (entrada)" });
  await rec.getByRole("button", { name: "Criar recorrência" }).click();
  await expect(rec.getByRole("status")).toContainText("Recorrência criada");
  await expect(rec.getByRole("group", { name: "Recorrência Salário" })).toBeVisible();
  await expect(rec.getByRole("heading")).toContainText("renda base R$ 5.000,00");

  await page.goto("/painel");
  const conf = page.getByRole("region", { name: "Receitas a confirmar" });
  await expect(conf).toContainText("Salário");
  await conf.getByLabel("Valor de Salário").fill("5.230,00");
  await conf.getByRole("button", { name: "Confirmar" }).click();
  await expect(conf).toHaveCount(0);
  await page.goto("/extrato");
  await expect(page.getByText("R$ 5.230,00").first()).toBeVisible();

  await page.goto("/planejamento");
  const div = page.getByRole("region", { name: "Dívidas" });
  await div.getByText("Nova dívida").click();
  await div.getByLabel("Nome").fill("Carro");
  await div.getByLabel("Quanto falta pagar (R$)").fill("18.690,00");
  await div.getByLabel("Parcela (R$)").fill("890");
  await div.getByRole("button", { name: "Cadastrar dívida" }).click();
  const carro = div.getByRole("group", { name: "Dívida Carro" });
  await carro.getByText("Pagar parcela").click();
  await carro.getByRole("button", { name: "Pagar R$ 890,00" }).click();
  await expect(carro.locator(".val")).toHaveText("R$ 17.800,00");

  const obj = page.getByRole("region", { name: "Objetivos" });
  await obj.getByText("Novo objetivo").click();
  await obj.getByLabel("Nome").fill("Viagem");
  await obj.getByLabel("Valor (R$)").fill("2.000");
  await obj.getByRole("button", { name: "Criar objetivo" }).click();
  const viagem = obj.getByRole("group", { name: "Objetivo Viagem" });
  await viagem.getByText("Guardar dinheiro").click();
  await viagem.getByLabel("Quanto (R$)").fill("500");
  await viagem.getByRole("button", { name: "Guardar" }).click();
  await expect(viagem).toContainText("25%");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
