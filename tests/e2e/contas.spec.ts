import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";

let s: Sessao | undefined;
test.afterEach(async () => apagarSessao(s));

test("confere saldo mostrando a diferença e transfere", async ({ page, context }) => {
  s = await entrarComo(context, { nome: "Henrique" });
  const casa = s.casaId!;
  const eu = (await admin.from("membros").select("id").eq("casa_id", casa).single()).data!.id;
  await admin.from("contas").insert([
    { casa_id: casa, nome: "Inter conta", tipo: "corrente", dono_membro_id: eu, saldo_inicial: 120000, principal: true },
    { casa_id: casa, nome: "Reserva", tipo: "poupanca", dono_membro_id: null, saldo_inicial: 0, principal: false },
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/contas");
  const inter = page.getByRole("group", { name: "Conta Inter conta" });
  await expect(inter.locator(".val")).toHaveText("R$ 1.200,00");

  await inter.getByRole("button", { name: "Conferir saldo" }).click();
  const folha = page.getByRole("dialog");
  await folha.getByLabel("Saldo real (R$)").fill("1.180,00");
  await expect(folha.getByTestId("diferenca")).toContainText("−R$ 20,00");
  await folha.getByRole("button", { name: "Confirmar saldo" }).click();
  await expect(folha.getByRole("status")).toHaveText("Saldo conferido. Ajuste de −R$ 20,00.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(inter.locator(".val")).toHaveText("R$ 1.180,00");

  await inter.getByRole("button", { name: "Transferir" }).click();
  await page.getByRole("dialog").getByLabel("Para").selectOption({ label: "Reserva" });
  await page.getByRole("dialog").getByLabel("Valor (R$)").fill("100");
  await page.getByRole("dialog").getByRole("button", { name: "Transferir" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Conta Reserva" }).locator(".val")).toHaveText("R$ 100,00");
  await expect(inter.locator(".val")).toHaveText("R$ 1.080,00");

  await page.getByRole("button", { name: "Mais" }).click();
  await expect(page.getByRole("menuitem", { name: "Planejamento" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Configurações" }).click();
  await expect(page).toHaveURL(/configuracoes/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
