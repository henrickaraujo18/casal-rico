import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarCartaoCom, salvarContaCom, criarTerceiroCom } from "@/dados/cadastros";
import { criarLancamentoCom } from "@/dados/lancamentos";

let u: { id: string; cliente: SupabaseClient };
let casa: string;
let membroId: string;
let nubank: string;
let mercado: string;

beforeAll(async () => {
  u = await usuarioDeTeste("lan");
  casa = (await u.cliente.rpc("criar_casa", { nome_casa: "Casa L", nome_membro: "Ana" })).data;
  membroId = (await u.cliente.from("membros").select("id").single()).data!.id;
  nubank = (await salvarCartaoCom(u.cliente, casa, { nome: "Nubank", diaFechamento: 3, diaVencimento: 10, limite: 0, cor: "#8a05be" })).id;
  await salvarContaCom(u.cliente, casa, { nome: "Conta Nubank", tipo: "corrente", saldoInicial: 0, donoMembroId: membroId, principal: true });
  mercado = (await u.cliente.from("categorias").select("id").eq("nome", "Mercado").single()).data!.id;
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

const criar = async (e: Parameters<typeof criarLancamentoCom>[2]) =>
  criarLancamentoCom(u.cliente, { casaId: casa, membroId }, e, await listarCadastrosCom(u.cliente));

test("crédito 3x cria 3 parcelas no mesmo grupo, nas faturas certas", async () => {
  const r = await criar({ valorTexto: "250", forma: "credito", cartaoId: nubank, categoriaId: mercado, data: "2026-12-28", parcelas: 3 });
  expect(r).toEqual({ ok: true, mensagem: "Salvo. 3 parcelas, a primeira na fatura Nubank que vence 10/jan." });
  const { data } = await u.cliente
    .from("lancamentos")
    .select("valor, grupo_parcelas_id, parcela_numero, parcelas_total, mes_competencia, fatura:faturas(fechamento)")
    .eq("cartao_id", nubank)
    .order("parcela_numero");
  expect(data).toHaveLength(3);
  expect(new Set(data!.map((x) => x.grupo_parcelas_id)).size).toBe(1);
  expect(data!.map((x) => (x.fatura as unknown as { fechamento: string }).fechamento)).toEqual([
    "2027-01-03", "2027-02-03", "2027-03-03",
  ]);
  expect(data!.map((x) => x.valor)).toEqual([8334, 8333, 8333]);
});

test("Pix sem conta usa a principal do membro", async () => {
  const r = await criar({ valorTexto: "12,50", forma: "pix", categoriaId: mercado });
  expect(r).toEqual({ ok: true, mensagem: "Salvo. Saiu de Conta Nubank." });
});

test("valor zero não cria nada", async () => {
  const antes = (await u.cliente.from("lancamentos").select("id")).data!.length;
  expect(await criar({ valorTexto: "0", forma: "pix", categoriaId: mercado })).toEqual({
    ok: false, erro: "Digite o valor do gasto.",
  });
  expect((await u.cliente.from("lancamentos").select("id")).data!.length).toBe(antes);
});

test("sem categoria", async () => {
  expect(await criar({ valorTexto: "10", forma: "pix", categoriaId: "" })).toEqual({ ok: false, erro: "Escolha uma categoria." });
});

test("compra de terceiro avisa onde fica", async () => {
  const mae = await criarTerceiroCom(u.cliente, casa, "Mãe");
  const r = await criar({ valorTexto: "130", forma: "credito", cartaoId: nubank, categoriaId: mercado, terceiroId: mae.id, data: "2026-12-02" });
  expect(r.ok).toBe(true);
  expect(r.ok && r.mensagem).toBe('Salvo. Na fatura Nubank que vence 10/dez. Fica em "A receber" de Mãe.');
});
