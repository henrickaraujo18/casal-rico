import { beforeAll, expect, test } from "vitest";
import { casaDeTeste } from "./ajuda";
import { todos, um } from "@/lib/db";
import { listarCadastrosCom, salvarCartaoCom, salvarContaCom, criarTerceiroCom } from "@/dados/cadastros";
import { criarLancamentoCom } from "@/dados/lancamentos";

let u: Awaited<ReturnType<typeof casaDeTeste>>;
let membroId: string;
let nubank: string;
let mercado: string;

beforeAll(async () => {
  u = await casaDeTeste("lan");
  membroId = u.membroId;
  nubank = (await salvarCartaoCom(u.ctx, { nome: "Nubank", diaFechamento: 3, diaVencimento: 10, limite: 0, cor: "#8a05be" })).id;
  await salvarContaCom(u.ctx, { nome: "Conta Nubank", tipo: "corrente", saldoInicial: 0, donoMembroId: membroId, principal: true });
  mercado = (await um<{ id: string }>(u.db, "select id from categorias where casa_id = ? and nome = 'Mercado'", u.casaId))!.id;
});

const criar = async (e: Parameters<typeof criarLancamentoCom>[2]) =>
  criarLancamentoCom(u.ctx, { membroId }, e, await listarCadastrosCom(u.ctx));

test("crédito 3x cria 3 parcelas no mesmo grupo, nas faturas certas", async () => {
  const r = await criar({ valorTexto: "250", forma: "credito", cartaoId: nubank, categoriaId: mercado, data: "2026-12-28", parcelas: 3 });
  expect(r).toEqual({ ok: true, mensagem: "Salvo. 3 parcelas, a primeira na fatura Nubank que vence 10/jan." });
  const data = await todos<{ valor: number; grupo_parcelas_id: string; fechamento: string }>(u.db,
    "select l.valor, l.grupo_parcelas_id, f.fechamento from lancamentos l join faturas f on f.id = l.fatura_id where l.cartao_id = ? order by l.parcela_numero", nubank);
  expect(data).toHaveLength(3);
  expect(new Set(data.map((x) => x.grupo_parcelas_id)).size).toBe(1);
  expect(data.map((x) => x.fechamento)).toEqual([
    "2027-01-03", "2027-02-03", "2027-03-03",
  ]);
  expect(data.map((x) => x.valor)).toEqual([8334, 8333, 8333]);
});

test("Pix sem conta usa a principal do membro", async () => {
  const r = await criar({ valorTexto: "12,50", forma: "pix", categoriaId: mercado });
  expect(r).toEqual({ ok: true, mensagem: "Salvo. Saiu de Conta Nubank." });
});

test("valor zero não cria nada", async () => {
  const conta = async () => (await todos(u.db, "select id from lancamentos where casa_id = ?", u.casaId)).length;
  const antes = await conta();
  expect(await criar({ valorTexto: "0", forma: "pix", categoriaId: mercado })).toEqual({
    ok: false, erro: "Digite o valor do gasto.",
  });
  expect(await conta()).toBe(antes);
});

test("sem categoria", async () => {
  expect(await criar({ valorTexto: "10", forma: "pix", categoriaId: "" })).toEqual({ ok: false, erro: "Escolha uma categoria." });
});

test("compra de terceiro avisa onde fica", async () => {
  const mae = await criarTerceiroCom(u.ctx, "Mãe");
  const r = await criar({ valorTexto: "130", forma: "credito", cartaoId: nubank, categoriaId: mercado, terceiroId: mae.id, data: "2026-12-02" });
  expect(r.ok).toBe(true);
  expect(r.ok && r.mensagem).toBe('Salvo. Na fatura Nubank que vence 10/dez. Fica em "A receber" de Mãe.');
});
