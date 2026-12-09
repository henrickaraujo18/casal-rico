import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarCartaoCom, salvarContaCom } from "@/dados/cadastros";
import { analisarFaturaCom, confirmarImportacaoCom } from "@/dados/importacao";
import { todosLancamentosCom } from "@/dados/consultas";

let u: { id: string; cliente: SupabaseClient };
let casa: string;
let membroId: string;
let cartao: string;
let transporte: string;
let casaCat: string;

const CSV = `date,title,amount
2026-10-20,Loja de Moveis 03/10,189.00
2026-12-15,Aplicativo de transporte,25.90
2026-12-18,Estorno Padaria,-12.50
`;

beforeAll(async () => {
  u = await usuarioDeTeste("importar");
  casa = (await u.cliente.rpc("criar_casa", { nome_casa: "Casa I", nome_membro: "Ana" })).data;
  membroId = (await u.cliente.from("membros").select("id").single()).data!.id;
  const conta = (await salvarContaCom(u.cliente, casa, { nome: "Inter", tipo: "corrente", saldoInicial: 0, donoMembroId: membroId, principal: true })).id;
  cartao = (await salvarCartaoCom(u.cliente, casa, { nome: "Nubank", diaFechamento: 3, diaVencimento: 10, limite: 500000, cor: "#8a05be", donoMembroId: membroId, contaPagadoraId: conta })).id;
  const cad = await listarCadastrosCom(u.cliente);
  transporte = cad.categorias.find((c) => c.nome === "Transporte/Carro")!.id;
  casaCat = cad.categorias.find((c) => c.nome === "Moradia")!.id;
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

test("PDF ainda não é lido", async () => {
  await expect(analisarFaturaCom(u.cliente, { cartaoId: cartao, nomeArquivo: "fatura.pdf", conteudo: "" })).rejects.toThrow(
    "Leitura de PDF ainda não ativada; use CSV ou OFX",
  );
});

test("importa parcelamento em andamento, nova e estorno; reimportar não duplica; aprende a categoria", async () => {
  const a = await analisarFaturaCom(u.cliente, { cartaoId: cartao, nomeArquivo: "nubank.csv", conteudo: CSV });
  expect(a.linhas.map((x) => x.status)).toEqual(["parcelamento_em_andamento", "nova", "nova"]);
  expect(a.linhas[1]).toMatchObject({ categoriaSugerida: null, membroSugerido: membroId });

  const n = await confirmarImportacaoCom(u.cliente, {
    cartaoId: cartao,
    fatura: a.fatura,
    linhas: a.linhas.map((x, i) => ({
      linha: x.linha,
      status: x.status,
      incluir: true,
      categoriaId: i === 1 ? transporte : casaCat,
      membroId,
      terceiroId: null,
    })),
  });
  expect(n).toBe(10); // 8 parcelas + 1 nova + 1 estorno

  const l = await todosLancamentosCom(u.cliente);
  const moveis = l.filter((x) => x.parcela?.total === 10);
  expect(moveis).toHaveLength(8);
  expect(new Set(moveis.map((x) => x.parcela!.grupoId)).size).toBe(1);
  const p3 = moveis.find((x) => x.parcela!.numero === 3)!;
  const { data: f3 } = await u.cliente.from("faturas").select("fechamento").eq("id", p3.faturaId!).single();
  expect(f3!.fechamento).toBe("2027-01-03");
  expect(p3.valor).toBe(18900);
  const { data: origens } = await u.cliente.from("lancamentos").select("origem, lote_importacao_id");
  expect(new Set(origens!.map((o) => o.origem))).toEqual(new Set(["importacao"]));
  expect(new Set(origens!.map((o) => o.lote_importacao_id)).size).toBe(1);
  const estorno = l.find((x) => x.valor < 0)!;
  expect(estorno).toMatchObject({ tipo: "ajuste", valor: -1250, cartaoId: cartao });

  const b = await analisarFaturaCom(u.cliente, { cartaoId: cartao, nomeArquivo: "nubank.csv", conteudo: CSV });
  expect(b.linhas.map((x) => x.status)).toEqual(["ja_lancada", "ja_lancada", "ja_lancada"]);
  expect(b.linhas[1].categoriaSugerida).toBe(transporte);
});

test("confirmar sem nenhuma linha incluída não salva nada", async () => {
  await expect(confirmarImportacaoCom(u.cliente, { cartaoId: cartao, fatura: { linhas: [], fechamento: null, vencimento: null, total: null }, linhas: [] })).rejects.toThrow(
    "Nada para salvar",
  );
});
