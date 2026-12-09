import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
import { criarTerceiroCom, listarCadastrosCom, salvarCartaoCom, salvarContaCom } from "@/dados/cadastros";
import { criarLancamentoCom } from "@/dados/lancamentos";
import { registrarRecebimentoCom, resumoTerceirosCom } from "@/dados/receber";
import { saldosDasContasCom } from "@/dados/contas";
import { todosLancamentosCom } from "@/dados/consultas";
import { receitasDoMes } from "@/dominio/indicadores";
import { indiceMes } from "@/dominio/datas";

let u: { id: string; cliente: SupabaseClient };
let casa: string;
let membroId: string;
let conta: string;
let mae: string;
const HOJE = "2026-12-20";

beforeAll(async () => {
  u = await usuarioDeTeste("receber");
  casa = (await u.cliente.rpc("criar_casa", { nome_casa: "Casa R", nome_membro: "Ana" })).data;
  membroId = (await u.cliente.from("membros").select("id").single()).data!.id;
  conta = (await salvarContaCom(u.cliente, casa, { nome: "Inter", tipo: "corrente", saldoInicial: 0, donoMembroId: membroId, principal: true })).id;
  const cartao = (await salvarCartaoCom(u.cliente, casa, { nome: "Nubank", diaFechamento: 3, diaVencimento: 10, limite: 500000, cor: "#8a05be", contaPagadoraId: conta })).id;
  mae = (await criarTerceiroCom(u.cliente, casa, "Mãe")).id;
  const cad = await listarCadastrosCom(u.cliente);
  const presentes = cad.categorias.find((c) => c.nome === "Presentes")!.id;
  // R$ 130 no Pix (já vencido) + R$ 300 em 3x no crédito (1ª vence 10/01, futura em 20/12)
  await criarLancamentoCom(u.cliente, { casaId: casa, membroId }, { valorTexto: "130", forma: "pix", contaId: conta, categoriaId: presentes, data: "2026-12-15", descricao: "Tênis", terceiroId: mae }, cad, HOJE);
  await criarLancamentoCom(u.cliente, { casaId: casa, membroId }, { valorTexto: "300", forma: "credito", cartaoId: cartao, parcelas: 3, categoriaId: presentes, data: "2026-12-15", descricao: "Celular", terceiroId: mae }, cad, HOJE);
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

test("receber da Mãe baixa o em aberto, sobe a conta e não vira receita", async () => {
  let r = (await resumoTerceirosCom(u.cliente, HOJE)).find((x) => x.terceiro.id === mae)!;
  expect(r.saldo).toEqual({ emAberto: 13000, futuro: 30000, recebido: 0 });
  expect(r.compras.map((c) => c.descricao).sort()).toEqual(["Celular", "Celular", "Celular", "Tênis"]);
  const saldoAntes = (await saldosDasContasCom(u.cliente, HOJE)).find((s) => s.conta.id === conta)!.saldo;
  const receitasAntes = receitasDoMes(await todosLancamentosCom(u.cliente), indiceMes(HOJE)).length;

  await registrarRecebimentoCom(u.cliente, { terceiroId: mae, valorTexto: "130", contaId: conta, membroId }, HOJE);

  r = (await resumoTerceirosCom(u.cliente, HOJE)).find((x) => x.terceiro.id === mae)!;
  expect(r.saldo.emAberto).toBe(0);
  expect(r.saldo.recebido).toBe(13000);
  expect((await saldosDasContasCom(u.cliente, HOJE)).find((s) => s.conta.id === conta)!.saldo).toBe(saldoAntes + 13000);
  const l = await todosLancamentosCom(u.cliente);
  expect(receitasDoMes(l, indiceMes(HOJE)).length).toBe(receitasAntes);
  expect(l.find((x) => x.tipo === "recebimento_terceiro")).toMatchObject({ terceiroId: mae, contaDestinoId: conta, valor: 13000 });
});

test("recebimento parcial e valor inválido", async () => {
  await registrarRecebimentoCom(u.cliente, { terceiroId: mae, valorTexto: "50", contaId: conta, membroId }, "2027-01-15");
  const r = (await resumoTerceirosCom(u.cliente, "2027-01-15")).find((x) => x.terceiro.id === mae)!;
  expect(r.saldo.emAberto).toBe(10000 - 5000); // 1ª parcela venceu (10/01), recebeu 50
  await expect(registrarRecebimentoCom(u.cliente, { terceiroId: mae, valorTexto: "0", contaId: conta, membroId }, HOJE)).rejects.toThrow("Valor inválido");
});
