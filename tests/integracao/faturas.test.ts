import { afterAll, beforeAll, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, usuarioDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarCartaoCom, salvarContaCom } from "@/dados/cadastros";
import { criarLancamentoCom } from "@/dados/lancamentos";
import { moverParaFaturaCom, pagarFaturaCom, resumoCartoesCom, saldoFaturasParciaisCom } from "@/dados/faturas";
import { todosLancamentosCom } from "@/dados/consultas";
import { gastosDoMes } from "@/dominio/indicadores";
import { indiceMes } from "@/dominio/datas";

let u: { id: string; cliente: SupabaseClient };
let casa: string;
let membroId: string;
let cartao: string;
let conta: string;

beforeAll(async () => {
  u = await usuarioDeTeste("fat");
  casa = (await u.cliente.rpc("criar_casa", { nome_casa: "Casa F", nome_membro: "Ana" })).data;
  membroId = (await u.cliente.from("membros").select("id").single()).data!.id;
  conta = (await salvarContaCom(u.cliente, casa, { nome: "Conta", tipo: "corrente", saldoInicial: 100000, donoMembroId: membroId, principal: true })).id;
  cartao = (await salvarCartaoCom(u.cliente, casa, { nome: "Nubank", diaFechamento: 3, diaVencimento: 10, limite: 500000, cor: "#8a05be", contaPagadoraId: conta })).id;
  const cad = await listarCadastrosCom(u.cliente);
  const mercado = cad.categorias.find((c) => c.nome === "Mercado")!.id;
  await criarLancamentoCom(u.cliente, { casaId: casa, membroId }, { valorTexto: "500", forma: "credito", cartaoId: cartao, categoriaId: mercado, data: "2026-11-20", descricao: "Compra" }, cad);
});
afterAll(async () => {
  if (casa) await admin.from("casas").delete().eq("id", casa);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

const HOJE = "2026-12-05"; // fatura que fechou 03/12 vence 10/12

test("pagamento parcial e depois total", async () => {
  let r = (await resumoCartoesCom(u.cliente, HOJE))[0];
  expect(r.fechadaAPagar).toMatchObject({ fechamento: "2026-12-03", vencimento: "2026-12-10", total: 50000, pago: 0 });
  expect(r.limiteUsado).toBe(50000);
  const fid = r.fechadaAPagar!.id!;

  await pagarFaturaCom(u.cliente, { faturaId: fid, valor: 30000, contaId: conta, membroId }, HOJE);
  expect((await u.cliente.from("faturas").select("status").eq("id", fid).single()).data!.status).toBe("fechada");
  expect(await saldoFaturasParciaisCom(u.cliente, indiceMes("2026-12-01"))).toBe(20000);
  r = (await resumoCartoesCom(u.cliente, HOJE))[0];
  expect(r.fechadaAPagar).toMatchObject({ total: 50000, pago: 30000 });
  expect(r.limiteUsado).toBe(20000);

  const l = await todosLancamentosCom(u.cliente);
  expect(gastosDoMes(l, indiceMes("2026-11-01")).map((x) => x.valor)).toEqual([50000]);
  expect(gastosDoMes(l, indiceMes("2026-12-01"))).toEqual([]);

  await pagarFaturaCom(u.cliente, { faturaId: fid, valor: 20000, contaId: conta, membroId }, HOJE);
  expect((await u.cliente.from("faturas").select("status").eq("id", fid).single()).data!.status).toBe("paga");
  expect(await saldoFaturasParciaisCom(u.cliente, indiceMes("2026-12-01"))).toBe(0);
  expect((await resumoCartoesCom(u.cliente, HOJE))[0].fechadaAPagar).toBeNull();
  expect((await resumoCartoesCom(u.cliente, HOJE))[0].ultimaFechada).toMatchObject({ status: "paga", fechamento: "2026-12-03" });
  await expect(pagarFaturaCom(u.cliente, { faturaId: fid, valor: 0, contaId: conta, membroId }, HOJE)).rejects.toThrow("Valor inválido");
});

test("mover lançamento para a fatura seguinte e voltar", async () => {
  const cad = await listarCadastrosCom(u.cliente);
  const mercado = cad.categorias.find((c) => c.nome === "Mercado")!.id;
  await criarLancamentoCom(u.cliente, { casaId: casa, membroId }, { valorTexto: "10", forma: "credito", cartaoId: cartao, categoriaId: mercado, data: "2026-12-04", descricao: "Mover" }, cad);
  const id = (await u.cliente.from("lancamentos").select("id").eq("descricao", "Mover").single()).data!.id;
  const fech = async () => ((await u.cliente.from("lancamentos").select("fatura:faturas(fechamento, vencimento)").eq("id", id).single()).data!.fatura as unknown as { fechamento: string; vencimento: string });
  expect((await fech()).fechamento).toBe("2027-01-03");
  await moverParaFaturaCom(u.cliente, id, 1);
  expect(await fech()).toEqual({ fechamento: "2027-02-03", vencimento: "2027-02-10" });
  await moverParaFaturaCom(u.cliente, id, -1);
  expect((await fech()).fechamento).toBe("2027-01-03");
  const proximas = (await resumoCartoesCom(u.cliente, HOJE))[0].proximas;
  expect(proximas).toHaveLength(4);
  expect(proximas[0]).toMatchObject({ fechamento: "2027-01-03", total: 1000 });
});

test("fatura paga volta a ficar a pagar se o pagamento é excluído ou entra compra nova", async () => {
  const { excluirLancamentoCom } = await import("@/dados/extrato");
  let r = (await resumoCartoesCom(u.cliente, HOJE))[0];
  expect(r.fechadaAPagar).toBeNull();
  const fid = r.ultimaFechada!.id!;
  const usadoAntes = r.limiteUsado;
  const { data: pg } = await u.cliente.from("lancamentos").select("id, valor").eq("fatura_id", fid).eq("tipo", "transferencia");
  const ultimo = pg!.at(-1)!;
  await excluirLancamentoCom(u.cliente, ultimo.id, "esta");
  r = (await resumoCartoesCom(u.cliente, HOJE))[0];
  expect(r.fechadaAPagar).toMatchObject({ id: fid, status: "fechada" });
  expect(r.limiteUsado).toBe(usadoAntes + Number(ultimo.valor));
});
