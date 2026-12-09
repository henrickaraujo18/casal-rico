import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarContaCom } from "@/dados/cadastros";
import { saldosDasContasCom } from "@/dados/lancamentos";

let u: { id: string; cliente: SupabaseClient };
let casa: string;
let conta: string;
beforeAll(async () => {
  u = await usuarioDeTeste("saldos");
  casa = (await u.cliente.rpc("criar_casa", { nome_casa: "Casa S", nome_membro: "Ana" })).data;
  const membro = (await u.cliente.from("membros").select("id").single()).data!.id;
  conta = (await salvarContaCom(u.cliente, casa, { nome: "Inter", tipo: "corrente", saldoInicial: 0, donoMembroId: membro, principal: true })).id;
  const linhas = Array.from({ length: 1200 }, () => ({ casa_id: casa, tipo: "despesa", valor: 100, data: "2026-11-10", mes_competencia: 2026 * 12 + 10, forma: "pix", membro_id: membro, conta_id: conta }));
  await admin.from("lancamentos").insert(linhas);
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

test("saldo do Lançar conta todos os lançamentos, mesmo acima de 1000", async () => {
  const cad = await listarCadastrosCom(u.cliente);
  expect((await saldosDasContasCom(u.cliente, cad.contas, "2026-12-09"))[conta]).toBe(-120000);
});
