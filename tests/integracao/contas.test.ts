import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarContaCom } from "@/dados/cadastros";
import { criarLancamentoCom } from "@/dados/lancamentos";
import { conferirSaldoCom, saldosDasContasCom, transferirCom } from "@/dados/contas";
import { todosLancamentosCom } from "@/dados/consultas";
import { gastosDoMes } from "@/dominio/indicadores";
import { indiceMes } from "@/dominio/datas";

let u: { id: string; cliente: SupabaseClient };
let casa: string;
let membroId: string;
let conta: string;
let poupanca: string;
const HOJE = "2026-12-09";

beforeAll(async () => {
  u = await usuarioDeTeste("contas");
  casa = (await u.cliente.rpc("criar_casa", { nome_casa: "Casa C", nome_membro: "Ana" })).data;
  membroId = (await u.cliente.from("membros").select("id").single()).data!.id;
  conta = (await salvarContaCom(u.cliente, casa, { nome: "Inter", tipo: "corrente", saldoInicial: 150000, donoMembroId: membroId, principal: true })).id;
  poupanca = (await salvarContaCom(u.cliente, casa, { nome: "Reserva", tipo: "poupanca", saldoInicial: 0, donoMembroId: null, principal: false })).id;
  const cad = await listarCadastrosCom(u.cliente);
  const mercado = cad.categorias.find((c) => c.nome === "Mercado")!.id;
  // saldo calculado: 1500 − 300 = 1200
  await criarLancamentoCom(u.cliente, { casaId: casa, membroId }, { valorTexto: "300", forma: "pix", contaId: conta, categoriaId: mercado, data: "2026-12-02" }, cad, HOJE);
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

const saldoDe = async (id: string) => (await saldosDasContasCom(u.cliente, HOJE)).find((s) => s.conta.id === id)!.saldo;

test("conferir saldo cria ajuste com a diferença e não mexe nos gastos", async () => {
  expect(await saldoDe(conta)).toBe(120000);
  const soma = (xs: { valor: number }[]) => xs.reduce((s, x) => s + x.valor, 0);
  const antes = soma(gastosDoMes(await todosLancamentosCom(u.cliente), indiceMes(HOJE)));
  const r = await conferirSaldoCom(u.cliente, { contaId: conta, saldoRealTexto: "1.180,00", membroId }, HOJE);
  expect(r).toEqual({ ajuste: -2000 });
  const l = await todosLancamentosCom(u.cliente);
  const aj = l.find((x) => x.tipo === "ajuste")!;
  expect(aj).toMatchObject({ valor: -2000, descricao: "Ajuste de saldo", membroId, contaId: conta });
  expect(await saldoDe(conta)).toBe(118000);
  expect(soma(gastosDoMes(l, indiceMes(HOJE)))).toBe(antes);
  expect(antes).toBe(30000);
});

test("conferir com o mesmo saldo não cria nada", async () => {
  const n = (await todosLancamentosCom(u.cliente)).length;
  expect(await conferirSaldoCom(u.cliente, { contaId: conta, saldoRealTexto: "1180", membroId }, HOJE)).toEqual({ ajuste: null });
  expect((await todosLancamentosCom(u.cliente)).length).toBe(n);
});

test("transferir move saldo entre contas", async () => {
  await transferirCom(u.cliente, { origemId: conta, destinoId: poupanca, valorTexto: "200", membroId }, HOJE);
  expect(await saldoDe(conta)).toBe(98000);
  expect(await saldoDe(poupanca)).toBe(20000);
  await expect(transferirCom(u.cliente, { origemId: conta, destinoId: conta, valorTexto: "10", membroId }, HOJE)).rejects.toThrow("Escolha contas diferentes");
  await expect(transferirCom(u.cliente, { origemId: conta, destinoId: poupanca, valorTexto: "abc", membroId }, HOJE)).rejects.toThrow("Valor inválido");
});
