import { beforeAll, expect, test } from "vitest";
import { casaDeTeste } from "./ajuda";
import { todos } from "@/lib/db";
import { verConviteCom } from "@/dados/casa";
import {
  criarConviteCom,
  criarTerceiroCom,
  listarCadastrosCom,
  salvarCartaoCom,
  salvarCategoriaCom,
  salvarContaCom,
} from "@/dados/cadastros";

let u: Awaited<ReturnType<typeof casaDeTeste>>;

beforeAll(async () => {
  u = await casaDeTeste("cad");
});

test("cartão com fechamento 32 é recusado", async () => {
  await expect(
    salvarCartaoCom(u.ctx, { nome: "Nubank", diaFechamento: 32, diaVencimento: 10, limite: 0, cor: "#8a05be" }),
  ).rejects.toThrow("Dia de fechamento deve ser de 1 a 31");
  await expect(
    salvarCartaoCom(u.ctx, { nome: "Nubank", diaFechamento: 3, diaVencimento: 0, limite: 0, cor: "#8a05be" }),
  ).rejects.toThrow("Dia de vencimento deve ser de 1 a 31");
});

test("criarTerceiro duas vezes devolve o mesmo id", async () => {
  const t1 = await criarTerceiroCom(u.ctx, "Mãe");
  const t2 = await criarTerceiroCom(u.ctx, "  Mãe ");
  expect(t2.id).toBe(t1.id);
  expect(await todos(u.db, "select id from terceiros where casa_id = ? and nome = 'Mãe'", u.casaId)).toHaveLength(1);
});

test("salvar e listar cadastros", async () => {
  const conta = await salvarContaCom(u.ctx, { nome: "Nubank conta", tipo: "corrente", saldoInicial: 150000, donoMembroId: null, principal: true });
  const cartao = await salvarCartaoCom(u.ctx, {
    nome: "Inter", diaFechamento: 25, diaVencimento: 5, limite: 500000, cor: "#ff7a00", contaPagadoraId: conta.id,
  });
  await salvarCategoriaCom(u.ctx, { nome: "Farmácia", tipo: "despesa", cor: "#ef4444" });
  await salvarCartaoCom(u.ctx, { id: cartao.id, nome: "Inter Black", diaFechamento: 25, diaVencimento: 5, limite: 600000, cor: "#ff7a00", contaPagadoraId: conta.id });

  const c = await listarCadastrosCom(u.ctx);
  expect(c.contas.map((x) => x.nome).sort()).toEqual(["Carteira", "Nubank conta"]);
  expect(c.cartoes).toEqual([
    { id: cartao.id, nome: "Inter Black", diaFechamento: 25, diaVencimento: 5, limite: 600000, cor: "#ff7a00", donoMembroId: null, contaPagadoraId: conta.id },
  ]);
  expect(c.categorias).toHaveLength(19);
  expect(c.membros.map((m) => m.nome)).toEqual(["Ana"]);
  expect(c.terceiros.map((t) => t.nome)).toEqual(["Mãe"]);
});

test("criarConvite devolve token de convite da casa", async () => {
  const token = await criarConviteCom(u.ctx, "conjuge@teste.local");
  expect((await verConviteCom(u.db, token))?.casaNome).toBe("Casa cad");
  await expect(criarConviteCom(u.ctx, "nao-e-email")).rejects.toThrow("E-mail inválido");
});
