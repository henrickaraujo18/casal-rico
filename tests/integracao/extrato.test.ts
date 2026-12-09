import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarCartaoCom } from "@/dados/cadastros";
import { criarLancamentoCom } from "@/dados/lancamentos";
import { editarLancamentoCom, excluirLancamentoCom, listarLancamentosCom } from "@/dados/extrato";
import { indiceMes } from "@/dominio/datas";

let u: { id: string; cliente: SupabaseClient };
let casa: string;
let membroId: string;
let cartao: string;
let mercado: string;
let lazer: string;

beforeAll(async () => {
  u = await usuarioDeTeste("ext");
  casa = (await u.cliente.rpc("criar_casa", { nome_casa: "Casa E", nome_membro: "Ana" })).data;
  membroId = (await u.cliente.from("membros").select("id").single()).data!.id;
  cartao = (await salvarCartaoCom(u.cliente, casa, { nome: "Inter", diaFechamento: 25, diaVencimento: 5, limite: 0, cor: "#ff7a00" })).id;
  const cats = (await u.cliente.from("categorias").select("id, nome")).data!;
  mercado = cats.find((c) => c.nome === "Mercado")!.id;
  lazer = cats.find((c) => c.nome === "Lazer")!.id;
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

async function compra3x(descricao: string) {
  const cad = await listarCadastrosCom(u.cliente);
  await criarLancamentoCom(u.cliente, { casaId: casa, membroId }, {
    valorTexto: "300", forma: "credito", cartaoId: cartao, categoriaId: mercado, data: "2026-12-10", parcelas: 3, descricao,
  }, cad);
  const { data } = await u.cliente.from("lancamentos").select("id, parcela_numero").eq("descricao", descricao).order("parcela_numero");
  return data!.map((x) => x.id);
}

test("excluir só esta parcela e depois todas", async () => {
  const [p1, p2] = await compra3x("TV");
  await excluirLancamentoCom(u.cliente, p2, "esta");
  expect((await u.cliente.from("lancamentos").select("id").eq("descricao", "TV")).data).toHaveLength(2);
  await excluirLancamentoCom(u.cliente, p1, "todas");
  expect((await u.cliente.from("lancamentos").select("id").eq("descricao", "TV")).data).toHaveLength(0);
});

test("editar categoria de todas as parcelas", async () => {
  const [, p2] = await compra3x("Sofá");
  await editarLancamentoCom(u.cliente, p2, { categoriaId: lazer }, "todas");
  const { data } = await u.cliente.from("lancamentos").select("categoria_id").eq("descricao", "Sofá");
  expect(data!.map((x) => x.categoria_id)).toEqual([lazer, lazer, lazer]);
  await editarLancamentoCom(u.cliente, p2, { descricao: "Sofá novo", valorTexto: "120,00" }, "esta");
  const p = (await u.cliente.from("lancamentos").select("descricao, valor").eq("id", p2).single()).data!;
  expect(p).toEqual({ descricao: "Sofá novo", valor: 12000 });
  await expect(editarLancamentoCom(u.cliente, p2, { valorTexto: "0" }, "esta")).rejects.toThrow("Valor inválido");
});

test("listar o mês com filtros, mais recente primeiro", async () => {
  const cad = await listarCadastrosCom(u.cliente);
  for (const [d, desc] of [["2026-12-01", "Padaria"], ["2026-12-15", "Feira"]])
    await criarLancamentoCom(u.cliente, { casaId: casa, membroId }, { valorTexto: "10", forma: "pix", categoriaId: mercado, data: d, descricao: desc }, cad);
  const l = await listarLancamentosCom(u.cliente, { mes: indiceMes("2026-12-01"), forma: "pix" });
  expect(l.map((x) => x.descricao)).toEqual(["Feira", "Padaria"]);
  const busca = await listarLancamentosCom(u.cliente, { mes: indiceMes("2026-12-01"), busca: "feir" });
  expect(busca.map((x) => x.descricao)).toEqual(["Feira"]);
  const porCategoria = await listarLancamentosCom(u.cliente, { mes: indiceMes("2026-12-01"), busca: "lazer" });
  expect(porCategoria.every((x) => x.categoria === "Lazer")).toBe(true);
});
