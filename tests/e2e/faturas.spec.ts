import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";
import { faturaDaCompra } from "../../src/dominio/fatura";
import { hojeSP, indiceMes } from "../../src/dominio/datas";

let s: Sessao | undefined;
test.afterEach(async () => apagarSessao(s));

test("paga fatura fechada em duas vezes e move compra de fatura", async ({ page, context }) => {
  s = await entrarComo(context, { nome: "Henrique" });
  const casa = s.casaId!;
  const eu = (await admin.from("membros").select("id").eq("casa_id", casa).single()).data!.id;
  await admin.from("contas").insert({ casa_id: casa, nome: "Inter conta", tipo: "corrente", dono_membro_id: eu, saldo_inicial: 500000, principal: true });
  const hoje = hojeSP();
  // dias do cartão em que a fatura anterior já fechou mas ainda não venceu hoje (o teste roda em qualquer data)
  const [df, dv] = (() => {
    for (let f = 1; f <= 28; f++)
      for (let v = 1; v <= 28; v++) {
        const ant = faturaDaCompra({ id: "x", diaFechamento: f, diaVencimento: v }, hoje, -1);
        if (ant.fechamento < hoje && ant.vencimento > hoje) return [f, v];
      }
    throw new Error("sem dias");
  })();
  const cartao = (await admin.from("cartoes").insert({ casa_id: casa, nome: "Nubank", dia_fechamento: df, dia_vencimento: dv, limite: 500000, dono_membro_id: eu, cor: "#8a05be" }).select("id").single()).data!.id;
  const regra = { id: cartao, diaFechamento: df, diaVencimento: dv };
  const compra = async (desloc: number, valor: number, descricao: string) => {
    const f = faturaDaCompra(regra, hoje, desloc);
    const fatura = (await admin.rpc("obter_ou_criar_fatura", { cartao, fechamento: f.fechamento, vencimento: f.vencimento })).data;
    await admin.from("lancamentos").insert({ casa_id: casa, tipo: "despesa", valor, data: hoje, mes_competencia: indiceMes(hoje), forma: "credito", membro_id: eu, cartao_id: cartao, fatura_id: fatura, descricao });
  };
  await compra(-1, 20000, "Farmácia");
  await compra(0, 5000, "Padaria");

  await page.goto("/faturas");
  const card = page.getByRole("region", { name: "Cartão Nubank" });
  await expect(card.locator(".hint")).toContainText("R$ 200,00");
  await card.getByLabel("Valor do pagamento").fill("120,00");
  await card.getByRole("button", { name: "Pagar com Inter conta" }).click();
  await expect(card.getByRole("status")).toHaveText("Pagamento registrado. Faltam R$ 80,00.");
  await expect(card.getByLabel("Valor do pagamento")).toHaveValue("80,00");
  await card.getByRole("button", { name: "Pagar com Inter conta" }).click();
  await expect(card.locator(".hint")).toHaveCount(0);
  await expect(card.getByRole("status")).toContainText("paga (R$ 200,00)");

  await expect(card.locator(".cc b")).toHaveText("R$ 50,00");
  await card.getByText("Compras da fatura aberta (1)").click();
  await card.getByRole("button", { name: "Mover para a próxima" }).click();
  await expect(card.locator(".cc b")).toHaveText("R$ 0,00");
});
