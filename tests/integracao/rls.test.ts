import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";

let a: { id: string; cliente: SupabaseClient };
let b: { id: string; cliente: SupabaseClient };
let casaA: string;
let casaB: string;

beforeAll(async () => {
  a = await usuarioDeTeste("a");
  b = await usuarioDeTeste("b");
  const ra = await a.cliente.rpc("criar_casa", { nome_casa: "Casa A", nome_membro: "Ana" });
  const rb = await b.cliente.rpc("criar_casa", { nome_casa: "Casa B", nome_membro: "Beto" });
  if (ra.error) throw ra.error;
  if (rb.error) throw rb.error;
  casaA = ra.data;
  casaB = rb.data;
});

afterAll(async () => {
  for (const casa of [casaA, casaB]) if (casa) await admin.from("casas").delete().eq("id", casa);
  for (const u of [a, b]) if (u) await admin.auth.admin.deleteUser(u.id);
});

async function lancarComo(c: SupabaseClient, casa: string) {
  const membro = await c.from("membros").select("id").single();
  const cat = await c.from("categorias").select("id").eq("nome", "Mercado").single();
  return c.from("lancamentos").insert({
    casa_id: casa,
    tipo: "despesa",
    valor: 1000,
    data: "2026-12-10",
    mes_competencia: 2026 * 12 + 11,
    forma: "pix",
    categoria_id: cat.data?.id,
    membro_id: membro.data?.id,
    origem: "manual",
  });
}

test("A não vê os lançamentos de B", async () => {
  expect((await lancarComo(b.cliente, casaB)).error).toBeNull();
  expect((await lancarComo(a.cliente, casaA)).error).toBeNull();
  const { data, error } = await a.cliente.from("lancamentos").select("*");
  expect(error).toBeNull();
  expect(data!.length).toBe(1);
  expect(data!.every((l) => l.casa_id === casaA)).toBe(true);
});

test("A não insere lançamento na casa de B", async () => {
  const membro = await a.cliente.from("membros").select("id").single();
  const { error } = await a.cliente.from("lancamentos").insert({
    casa_id: casaB,
    tipo: "despesa",
    valor: 1000,
    data: "2026-12-10",
    mes_competencia: 2026 * 12 + 11,
    forma: "pix",
    membro_id: membro.data?.id,
    origem: "manual",
  });
  expect(error).not.toBeNull();
});

test("criar_casa cria 18 categorias padrão e a Carteira", async () => {
  const { data: cats } = await a.cliente.from("categorias").select("nome, tipo");
  expect(cats!.filter((c) => c.tipo === "despesa")).toHaveLength(14);
  expect(cats!.filter((c) => c.tipo === "receita")).toHaveLength(4);
  expect(cats!.filter((c) => c.nome === "Outros")).toHaveLength(2);
  expect(cats!.map((c) => c.nome)).toEqual(expect.arrayContaining(["Dívidas", "Juros e tarifas"]));
  const { data: contas } = await a.cliente.from("contas").select("nome, tipo");
  expect(contas).toEqual([{ nome: "Carteira", tipo: "dinheiro" }]);
});

test("A não vê membros nem categorias de B", async () => {
  const { data } = await a.cliente.from("membros").select("casa_id");
  expect(data!.map((m) => m.casa_id)).toEqual([casaA]);
});

test("obter_ou_criar_fatura devolve a mesma fatura na segunda chamada", async () => {
  const cartao = await a.cliente
    .from("cartoes")
    .insert({ casa_id: casaA, nome: "Nubank", dia_fechamento: 3, dia_vencimento: 10 })
    .select("id")
    .single();
  expect(cartao.error).toBeNull();
  const args = { cartao: cartao.data!.id, fechamento: "2027-01-03", vencimento: "2027-01-10" };
  const f1 = await a.cliente.rpc("obter_ou_criar_fatura", args);
  const f2 = await a.cliente.rpc("obter_ou_criar_fatura", args);
  expect(f1.error).toBeNull();
  expect(f2.data).toBe(f1.data);
  const outroLado = await b.cliente.rpc("obter_ou_criar_fatura", args);
  expect(outroLado.error).not.toBeNull();
});

test("convite: só o e-mail convidado entra, uma vez, e passa a ver a casa", async () => {
  const c = await usuarioDeTeste("c");
  try {
    const conv = await a.cliente.from("convites").insert({ casa_id: casaA, email: c.email }).select("token").single();
    expect(conv.error).toBeNull();
    const token = conv.data!.token;
    expect((await b.cliente.rpc("aceitar_convite", { token, nome_membro: "Intruso" })).error).not.toBeNull();
    const ok = await c.cliente.rpc("aceitar_convite", { token, nome_membro: "Carla" });
    expect(ok.error).toBeNull();
    expect(ok.data).toBe(casaA);
    const { data: membros } = await c.cliente.from("membros").select("nome").order("nome");
    expect(membros!.map((m) => m.nome)).toEqual(["Ana", "Carla"]);
    const { data: contas } = await c.cliente.from("contas").select("nome");
    expect(contas).toHaveLength(2);
    expect((await c.cliente.rpc("aceitar_convite", { token, nome_membro: "De novo" })).error).not.toBeNull();
  } finally {
    await admin.auth.admin.deleteUser(c.id);
  }
});
