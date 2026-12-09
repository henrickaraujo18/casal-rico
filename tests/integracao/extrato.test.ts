import { beforeAll, expect, test } from "vitest";
import { casaDeTeste } from "./ajuda";
import { todos, um } from "@/lib/db";
import { listarCadastrosCom, salvarCartaoCom } from "@/dados/cadastros";
import { criarLancamentoCom } from "@/dados/lancamentos";
import { editarLancamentoCom, excluirLancamentoCom, listarLancamentosCom } from "@/dados/extrato";
import { indiceMes } from "@/dominio/datas";

let u: Awaited<ReturnType<typeof casaDeTeste>>;
let membroId: string;
let cartao: string;
let mercado: string;
let lazer: string;

beforeAll(async () => {
  u = await casaDeTeste("ext");
  membroId = u.membroId;
  cartao = (await salvarCartaoCom(u.ctx, { nome: "Inter", diaFechamento: 25, diaVencimento: 5, limite: 0, cor: "#ff7a00" })).id;
  const cats = await todos<{ id: string; nome: string }>(u.db, "select id, nome from categorias where casa_id = ?", u.casaId);
  mercado = cats.find((c) => c.nome === "Mercado")!.id;
  lazer = cats.find((c) => c.nome === "Lazer")!.id;
});

async function compra3x(descricao: string) {
  const cad = await listarCadastrosCom(u.ctx);
  await criarLancamentoCom(u.ctx, { membroId }, {
    valorTexto: "300", forma: "credito", cartaoId: cartao, categoriaId: mercado, data: "2026-12-10", parcelas: 3, descricao,
  }, cad);
  return (await todos<{ id: string }>(u.db, "select id from lancamentos where casa_id = ? and descricao = ? order by parcela_numero", u.casaId, descricao)).map((x) => x.id);
}

test("excluir só esta parcela e depois todas", async () => {
  const [p1, p2] = await compra3x("TV");
  await excluirLancamentoCom(u.ctx, p2, "esta");
  expect(await todos(u.db, "select id from lancamentos where casa_id = ? and descricao = 'TV'", u.casaId)).toHaveLength(2);
  await excluirLancamentoCom(u.ctx, p1, "todas");
  expect(await todos(u.db, "select id from lancamentos where casa_id = ? and descricao = 'TV'", u.casaId)).toHaveLength(0);
});

test("editar categoria de todas as parcelas", async () => {
  const [, p2] = await compra3x("Sofá");
  await editarLancamentoCom(u.ctx, p2, { categoriaId: lazer }, "todas");
  const data = await todos<{ categoria_id: string }>(u.db, "select categoria_id from lancamentos where casa_id = ? and descricao = 'Sofá'", u.casaId);
  expect(data.map((x) => x.categoria_id)).toEqual([lazer, lazer, lazer]);
  await editarLancamentoCom(u.ctx, p2, { descricao: "Sofá novo", valorTexto: "120,00" }, "esta");
  const p = await um(u.db, "select descricao, valor from lancamentos where id = ?", p2);
  expect(p).toEqual({ descricao: "Sofá novo", valor: 12000 });
  await expect(editarLancamentoCom(u.ctx, p2, { valorTexto: "0" }, "esta")).rejects.toThrow("Valor inválido");
});

test("listar o mês com filtros, mais recente primeiro", async () => {
  const cad = await listarCadastrosCom(u.ctx);
  for (const [d, desc] of [["2026-12-01", "Padaria"], ["2026-12-15", "Feira"]])
    await criarLancamentoCom(u.ctx, { membroId }, { valorTexto: "10", forma: "pix", categoriaId: mercado, data: d, descricao: desc }, cad);
  const l = await listarLancamentosCom(u.ctx, { mes: indiceMes("2026-12-01"), forma: "pix" });
  expect(l.map((x) => x.descricao)).toEqual(["Feira", "Padaria"]);
  const busca = await listarLancamentosCom(u.ctx, { mes: indiceMes("2026-12-01"), busca: "feir" });
  expect(busca.map((x) => x.descricao)).toEqual(["Feira"]);
  const porCategoria = await listarLancamentosCom(u.ctx, { mes: indiceMes("2026-12-01"), busca: "lazer" });
  expect(porCategoria.every((x) => x.categoria === "Lazer")).toBe(true);
});
