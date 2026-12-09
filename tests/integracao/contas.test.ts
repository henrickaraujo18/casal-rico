import { beforeAll, expect, test } from "vitest";
import { casaDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarContaCom } from "@/dados/cadastros";
import { criarLancamentoCom } from "@/dados/lancamentos";
import { conferirSaldoCom, saldosDasContasCom, transferirCom } from "@/dados/contas";
import { todosLancamentosCom } from "@/dados/consultas";
import { gastosDoMes } from "@/dominio/indicadores";
import { indiceMes } from "@/dominio/datas";

let u: Awaited<ReturnType<typeof casaDeTeste>>;
let membroId: string;
let conta: string;
let poupanca: string;
const HOJE = "2026-12-09";

beforeAll(async () => {
  u = await casaDeTeste("contas");
  membroId = u.membroId;
  conta = (await salvarContaCom(u.ctx, { nome: "Inter", tipo: "corrente", saldoInicial: 150000, donoMembroId: membroId, principal: true })).id;
  poupanca = (await salvarContaCom(u.ctx, { nome: "Reserva", tipo: "poupanca", saldoInicial: 0, donoMembroId: null, principal: false })).id;
  const cad = await listarCadastrosCom(u.ctx);
  const mercado = cad.categorias.find((c) => c.nome === "Mercado")!.id;
  // saldo calculado: 1500 − 300 = 1200
  await criarLancamentoCom(u.ctx, { membroId }, { valorTexto: "300", forma: "pix", contaId: conta, categoriaId: mercado, data: "2026-12-02" }, cad, HOJE);
});

const saldoDe = async (id: string) => (await saldosDasContasCom(u.ctx, HOJE)).find((s) => s.conta.id === id)!.saldo;

test("conferir saldo cria ajuste com a diferença e não mexe nos gastos", async () => {
  expect(await saldoDe(conta)).toBe(120000);
  const soma = (xs: { valor: number }[]) => xs.reduce((s, x) => s + x.valor, 0);
  const antes = soma(gastosDoMes(await todosLancamentosCom(u.ctx), indiceMes(HOJE)));
  const r = await conferirSaldoCom(u.ctx, { contaId: conta, saldoRealTexto: "1.180,00", membroId }, HOJE);
  expect(r).toEqual({ ajuste: -2000 });
  const l = await todosLancamentosCom(u.ctx);
  const aj = l.find((x) => x.tipo === "ajuste")!;
  expect(aj).toMatchObject({ valor: -2000, descricao: "Ajuste de saldo", membroId, contaId: conta });
  expect(await saldoDe(conta)).toBe(118000);
  expect(soma(gastosDoMes(l, indiceMes(HOJE)))).toBe(antes);
  expect(antes).toBe(30000);
});

test("conferir com o mesmo saldo não cria nada", async () => {
  const n = (await todosLancamentosCom(u.ctx)).length;
  expect(await conferirSaldoCom(u.ctx, { contaId: conta, saldoRealTexto: "1180", membroId }, HOJE)).toEqual({ ajuste: null });
  expect((await todosLancamentosCom(u.ctx)).length).toBe(n);
});

test("transferir move saldo entre contas", async () => {
  await transferirCom(u.ctx, { origemId: conta, destinoId: poupanca, valorTexto: "200", membroId }, HOJE);
  expect(await saldoDe(conta)).toBe(98000);
  expect(await saldoDe(poupanca)).toBe(20000);
  await expect(transferirCom(u.ctx, { origemId: conta, destinoId: conta, valorTexto: "10", membroId }, HOJE)).rejects.toThrow("Escolha contas diferentes");
  await expect(transferirCom(u.ctx, { origemId: conta, destinoId: poupanca, valorTexto: "abc", membroId }, HOJE)).rejects.toThrow("Valor inválido");
});
