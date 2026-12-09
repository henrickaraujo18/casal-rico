import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
import {
  criarConviteCom,
  criarTerceiroCom,
  listarCadastrosCom,
  salvarCartaoCom,
  salvarCategoriaCom,
  salvarContaCom,
} from "@/dados/cadastros";

let u: { id: string; cliente: SupabaseClient };
let casa: string;

beforeAll(async () => {
  u = await usuarioDeTeste("cad");
  const r = await u.cliente.rpc("criar_casa", { nome_casa: "Casa Cad", nome_membro: "Ana" });
  casa = r.data;
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

test("cartão com fechamento 32 é recusado", async () => {
  await expect(
    salvarCartaoCom(u.cliente, casa, { nome: "Nubank", diaFechamento: 32, diaVencimento: 10, limite: 0, cor: "#8a05be" }),
  ).rejects.toThrow("Dia de fechamento deve ser de 1 a 31");
  await expect(
    salvarCartaoCom(u.cliente, casa, { nome: "Nubank", diaFechamento: 3, diaVencimento: 0, limite: 0, cor: "#8a05be" }),
  ).rejects.toThrow("Dia de vencimento deve ser de 1 a 31");
});

test("criarTerceiro duas vezes devolve o mesmo id", async () => {
  const t1 = await criarTerceiroCom(u.cliente, casa, "Mãe");
  const t2 = await criarTerceiroCom(u.cliente, casa, "  Mãe ");
  expect(t2.id).toBe(t1.id);
  const { data } = await u.cliente.from("terceiros").select("id").eq("nome", "Mãe");
  expect(data).toHaveLength(1);
});

test("salvar e listar cadastros", async () => {
  const conta = await salvarContaCom(u.cliente, casa, { nome: "Nubank conta", tipo: "corrente", saldoInicial: 150000, donoMembroId: null, principal: true });
  const cartao = await salvarCartaoCom(u.cliente, casa, {
    nome: "Inter", diaFechamento: 25, diaVencimento: 5, limite: 500000, cor: "#ff7a00", contaPagadoraId: conta.id,
  });
  await salvarCategoriaCom(u.cliente, casa, { nome: "Farmácia", tipo: "despesa", cor: "#ef4444" });
  await salvarCartaoCom(u.cliente, casa, { id: cartao.id, nome: "Inter Black", diaFechamento: 25, diaVencimento: 5, limite: 600000, cor: "#ff7a00", contaPagadoraId: conta.id });

  const c = await listarCadastrosCom(u.cliente);
  expect(c.contas.map((x) => x.nome).sort()).toEqual(["Carteira", "Nubank conta"]);
  expect(c.cartoes).toEqual([
    { id: cartao.id, nome: "Inter Black", diaFechamento: 25, diaVencimento: 5, limite: 600000, cor: "#ff7a00", donoMembroId: null, contaPagadoraId: conta.id },
  ]);
  expect(c.categorias).toHaveLength(19);
  expect(c.membros.map((m) => m.nome)).toEqual(["Ana"]);
  expect(c.terceiros.map((t) => t.nome)).toEqual(["Mãe"]);
});

test("criarConvite devolve token de convite da casa", async () => {
  const token = await criarConviteCom(u.cliente, casa, "conjuge@teste.local");
  const { data } = await u.cliente.rpc("ver_convite", { token });
  expect(data[0].casa_nome).toBe("Casa Cad");
  await expect(criarConviteCom(u.cliente, casa, "nao-e-email")).rejects.toThrow("E-mail inválido");
});
