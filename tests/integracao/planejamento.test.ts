import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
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

let u: { id: string; cliente: SupabaseClient };
let casa: string;
let membroId: string;
let conta: string;

beforeAll(async () => {
  u = await usuarioDeTeste("plan");
  casa = (await u.cliente.rpc("criar_casa", { nome_casa: "Casa P", nome_membro: "Ana" })).data;
  membroId = (await u.cliente.from("membros").select("id").single()).data!.id;
  conta = (await salvarContaCom(u.cliente, casa, { nome: "Inter", tipo: "corrente", saldoInicial: 0, donoMembroId: membroId, principal: true })).id;
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

test("recorrências geram uma única vez e receita pede confirmação", async () => {
  const cad = await listarCadastrosCom(u.cliente);
  const salario = cad.categorias.find((c) => c.nome === "Salário")!.id;
  const internet = cad.categorias.find((c) => c.nome === "Moradia")!.id;
  await salvarRecorrenciaCom(u.cliente, casa, { tipo: "receita", descricao: "Salário", valorTexto: "5.000", categoriaId: salario, membroId, contaId: conta, forma: "pix", dia: 5 }, "2027-01-02");
  await salvarRecorrenciaCom(u.cliente, casa, { tipo: "despesa", descricao: "Internet", valorTexto: "120", categoriaId: internet, membroId, contaId: conta, forma: "debito", dia: 31 }, "2027-01-15");

  const n1 = await gerarRecorrenciasPendentesCom(u.cliente, "2027-03-05");
  const n2 = await gerarRecorrenciasPendentesCom(u.cliente, "2027-03-05");
  expect(n1).toBe(5); // salário jan, fev, mar + internet jan, fev
  expect(n2).toBe(0);
  const l = await todosLancamentosCom(u.cliente);
  const sal = l.filter((x) => x.tipo === "receita").sort((a, b) => a.data.localeCompare(b.data));
  expect(sal.map((x) => x.data)).toEqual(["2027-01-05", "2027-02-05", "2027-03-05"]);
  expect(sal[0]).toMatchObject({ descricao: "Salário (confirmar valor)", valor: 500000, recorrenciaId: expect.any(String) });
  expect(l.filter((x) => x.tipo === "despesa").map((x) => x.data).sort()).toEqual(["2027-01-31", "2027-02-28"]);
  expect(l.find((x) => x.tipo === "despesa")!.descricao).toBe("Internet");

  await confirmarValorCom(u.cliente, sal[2].id, "5.230,00");
  const conf = (await todosLancamentosCom(u.cliente)).find((x) => x.id === sal[2].id)!;
  expect(conf).toMatchObject({ descricao: "Salário", valor: 523000 });
});

test("pagar parcela de dívida cria despesa em Dívidas e reduz o saldo devedor", async () => {
  const d = await salvarDividaCom(u.cliente, casa, { nome: "Financiamento carro", saldoTexto: "18.690,00", parcelaTexto: "890,00", dataFinal: "2028-09-10" });
  await pagarParcelaDividaCom(u.cliente, { dividaId: d.id, contaId: conta, membroId }, "2027-03-05");
  const dados = await dadosPlanejamentoCom(u.cliente, "2027-03-05");
  expect(dados.dividas.find((x) => x.id === d.id)!.saldo).toBe(1780000);
  const pago = (await todosLancamentosCom(u.cliente)).find((x) => x.descricao === "Parcela Financiamento carro")!;
  expect(pago).toMatchObject({ tipo: "despesa", valor: 89000, categoria: "Dívidas", contaId: conta });
});

test("limites e objetivos", async () => {
  const cad = await listarCadastrosCom(u.cliente);
  const mercado = cad.categorias.find((c) => c.nome === "Mercado")!.id;
  await salvarLimiteCom(u.cliente, casa, mercado, "1.200");
  await salvarLimiteCom(u.cliente, casa, mercado, "1.500");
  const o = await salvarObjetivoCom(u.cliente, casa, { nome: "Reserva de emergência", alvoTexto: "10.000", prazo: "2027-06-30" });
  await aportarObjetivoCom(u.cliente, o.id, "4.000");
  const dados = await dadosPlanejamentoCom(u.cliente, "2027-01-10");
  expect(dados.limites).toEqual([expect.objectContaining({ categoriaId: mercado, categoria: "Mercado", limite: 150000 })]);
  expect(dados.objetivos[0]).toMatchObject({ nome: "Reserva de emergência", alvo: 1000000, aportes: 400000, guardarPorMes: 100000 });
  await salvarLimiteCom(u.cliente, casa, mercado, "");
  expect((await dadosPlanejamentoCom(u.cliente, "2027-01-10")).limites).toEqual([]);
});

test("aportes simultâneos dos dois não se perdem", async () => {
  const o = await salvarObjetivoCom(u.cliente, casa, { nome: "Viagem", alvoTexto: "5.000", prazo: null });
  await Promise.all(Array.from({ length: 8 }, () => aportarObjetivoCom(u.cliente, o.id, "100")));
  const d = await dadosPlanejamentoCom(u.cliente, "2027-01-10");
  expect(d.objetivos.find((x) => x.id === o.id)!.aportes).toBe(80000);
});
