import { beforeAll, expect, test } from "vitest";
import { casaDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarContaCom } from "@/dados/cadastros";
import { confirmarValorCom, gerarRecorrenciasPendentesCom, salvarRecorrenciaCom } from "@/dados/recorrencias";
import {
  aportarObjetivoCom,
  dadosPlanejamentoCom,
  pagarParcelaDividaCom,
  salvarDividaCom,
  salvarLimiteCom,
  salvarObjetivoCom,
} from "@/dados/planejamento";
import { todosLancamentosCom } from "@/dados/consultas";

let u: Awaited<ReturnType<typeof casaDeTeste>>;
let membroId: string;
let conta: string;

beforeAll(async () => {
  u = await casaDeTeste("plan");
  membroId = u.membroId;
  conta = (await salvarContaCom(u.ctx, { nome: "Inter", tipo: "corrente", saldoInicial: 0, donoMembroId: membroId, principal: true })).id;
});

test("recorrências geram uma única vez e receita pede confirmação", async () => {
  const cad = await listarCadastrosCom(u.ctx);
  const salario = cad.categorias.find((c) => c.nome === "Salário")!.id;
  const internet = cad.categorias.find((c) => c.nome === "Moradia")!.id;
  await salvarRecorrenciaCom(u.ctx, { tipo: "receita", descricao: "Salário", valorTexto: "5.000", categoriaId: salario, membroId, contaId: conta, forma: "pix", dia: 5 }, "2027-01-02");
  await salvarRecorrenciaCom(u.ctx, { tipo: "despesa", descricao: "Internet", valorTexto: "120", categoriaId: internet, membroId, contaId: conta, forma: "debito", dia: 31 }, "2027-01-15");

  const n1 = await gerarRecorrenciasPendentesCom(u.ctx, "2027-03-05");
  const n2 = await gerarRecorrenciasPendentesCom(u.ctx, "2027-03-05");
  expect(n1).toBe(5); // salário jan, fev, mar + internet jan, fev
  expect(n2).toBe(0);
  const l = await todosLancamentosCom(u.ctx);
  const sal = l.filter((x) => x.tipo === "receita").sort((a, b) => a.data.localeCompare(b.data));
  expect(sal.map((x) => x.data)).toEqual(["2027-01-05", "2027-02-05", "2027-03-05"]);
  expect(sal[0]).toMatchObject({ descricao: "Salário (confirmar valor)", valor: 500000, recorrenciaId: expect.any(String) });
  expect(l.filter((x) => x.tipo === "despesa").map((x) => x.data).sort()).toEqual(["2027-01-31", "2027-02-28"]);
  expect(l.find((x) => x.tipo === "despesa")!.descricao).toBe("Internet");

  await confirmarValorCom(u.ctx, sal[2].id, "5.230,00");
  const conf = (await todosLancamentosCom(u.ctx)).find((x) => x.id === sal[2].id)!;
  expect(conf).toMatchObject({ descricao: "Salário", valor: 523000 });
});

test("pagar parcela de dívida cria despesa em Dívidas e reduz o saldo devedor", async () => {
  const d = await salvarDividaCom(u.ctx, { nome: "Financiamento carro", saldoTexto: "18.690,00", parcelaTexto: "890,00", dataFinal: "2028-09-10" });
  await pagarParcelaDividaCom(u.ctx, { dividaId: d.id, contaId: conta, membroId }, "2027-03-05");
  const dados = await dadosPlanejamentoCom(u.ctx, "2027-03-05");
  expect(dados.dividas.find((x) => x.id === d.id)!.saldo).toBe(1780000);
  const pago = (await todosLancamentosCom(u.ctx)).find((x) => x.descricao === "Parcela Financiamento carro")!;
  expect(pago).toMatchObject({ tipo: "despesa", valor: 89000, categoria: "Dívidas", contaId: conta });
});

test("limites e objetivos", async () => {
  const cad = await listarCadastrosCom(u.ctx);
  const mercado = cad.categorias.find((c) => c.nome === "Mercado")!.id;
  await salvarLimiteCom(u.ctx, mercado, "1.200");
  await salvarLimiteCom(u.ctx, mercado, "1.500");
  const o = await salvarObjetivoCom(u.ctx, { nome: "Reserva de emergência", alvoTexto: "10.000", prazo: "2027-06-30" });
  await aportarObjetivoCom(u.ctx, o.id, "4.000");
  const dados = await dadosPlanejamentoCom(u.ctx, "2027-01-10");
  expect(dados.limites).toEqual([expect.objectContaining({ categoriaId: mercado, categoria: "Mercado", limite: 150000 })]);
  expect(dados.objetivos[0]).toMatchObject({ nome: "Reserva de emergência", alvo: 1000000, aportes: 400000, guardarPorMes: 100000 });
  await salvarLimiteCom(u.ctx, mercado, "");
  expect((await dadosPlanejamentoCom(u.ctx, "2027-01-10")).limites).toEqual([]);
});

test("aportes simultâneos dos dois não se perdem", async () => {
  const o = await salvarObjetivoCom(u.ctx, { nome: "Viagem", alvoTexto: "5.000", prazo: null });
  await Promise.all(Array.from({ length: 8 }, () => aportarObjetivoCom(u.ctx, o.id, "100")));
  const d = await dadosPlanejamentoCom(u.ctx, "2027-01-10");
  expect(d.objetivos.find((x) => x.id === o.id)!.aportes).toBe(80000);
});
