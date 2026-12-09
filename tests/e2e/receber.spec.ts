import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";
import { hojeSP, indiceMes } from "../../src/dominio/datas";

let s: Sessao | undefined;
test.afterEach(async () => apagarSessao(s));

test("nova pessoa, recebimento parcial e total", async ({ page, context }) => {
  s = await entrarComo(context, { nome: "Henrique" });
  const casa = s.casaId!;
  const eu = (await admin.from("membros").select("id").eq("casa_id", casa).single()).data!.id;
  const conta = (await admin.from("contas").insert({ casa_id: casa, nome: "Inter conta", tipo: "corrente", dono_membro_id: eu, saldo_inicial: 0, principal: true }).select("id").single()).data!.id;
  const mae = (await admin.from("terceiros").insert({ casa_id: casa, nome: "Mãe" }).select("id").single()).data!.id;
  const hoje = hojeSP();
  await admin.from("lancamentos").insert({ casa_id: casa, tipo: "despesa", valor: 13000, data: hoje, mes_competencia: indiceMes(hoje), forma: "pix", membro_id: eu, conta_id: conta, terceiro_id: mae, descricao: "Tênis" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/receber");
  await page.getByLabel("Nova pessoa").fill("Irmão");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByRole("region", { name: "A receber de Irmão" })).toBeVisible();

  const m = page.getByRole("region", { name: "A receber de Mãe" });
  await expect(m.locator(".emaberto")).toHaveText("R$ 130,00");
  await m.getByLabel("Valor recebido de Mãe").fill("50");
  await m.getByRole("button", { name: "Recebi R$ 50,00" }).click();
  await expect(m.locator(".emaberto")).toHaveText("R$ 80,00");
  await expect(m).toContainText("já recebeu R$ 50,00");
  await m.getByRole("button", { name: "Recebi R$ 80,00" }).click();
  await expect(m.locator(".emaberto")).toHaveText("R$ 0,00");
  await expect(m.getByRole("button", { name: /Recebi/ })).toHaveCount(0);

  await page.goto("/contas");
  await expect(page.getByRole("group", { name: "Conta Inter conta" }).locator(".val")).toHaveText("R$ 0,00");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("pode receber adiantado o que ainda vai vencer", async ({ page, context }) => {
  s = await entrarComo(context, { nome: "Henrique" });
  const casa = s.casaId!;
  const eu = (await admin.from("membros").select("id").eq("casa_id", casa).single()).data!.id;
  await admin.from("contas").insert({ casa_id: casa, nome: "Inter conta", tipo: "corrente", dono_membro_id: eu, saldo_inicial: 0, principal: true });
  const mae = (await admin.from("terceiros").insert({ casa_id: casa, nome: "Mãe" }).select("id").single()).data!.id;
  const hoje = hojeSP();
  const futuro = `${Number(hoje.slice(0, 4)) + 1}-01-10`;
  await admin.from("lancamentos").insert({ casa_id: casa, tipo: "despesa", valor: 9000, data: futuro, mes_competencia: indiceMes(futuro), forma: "pix", membro_id: eu, terceiro_id: mae, descricao: "Parcela" });
  await page.goto("/receber");
  const m = page.getByRole("region", { name: "A receber de Mãe" });
  await expect(m).toContainText("mais R$ 90,00 em parcelas futuras");
  await m.getByRole("button", { name: "Recebi R$ 90,00" }).click();
  await expect(m).toContainText("recebeu R$ 90,00 a mais (adiantado)");
  await expect(m.getByRole("button", { name: /Recebi/ })).toHaveCount(0);
});
