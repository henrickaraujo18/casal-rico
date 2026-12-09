import { expect, test } from "vitest";
import { banco } from "./banco";
import { todos } from "@/lib/db";
import { criarUsuarioCom, entrarCom, sairCom, usuarioDaSessaoCom } from "@/dados/usuarios";
import { aceitarConviteCom, casaDoUsuarioCom, criarCasaCom, verConviteCom } from "@/dados/casa";
import { criarConviteCom, listarCadastrosCom } from "@/dados/cadastros";
import { listarLancamentosCom } from "@/dados/extrato";

const email = (p: string) => `${p}-${crypto.randomUUID().slice(0, 8)}@teste.local`;

test("criar conta, entrar, sessão e sair", async () => {
  const db = await banco();
  const e = email("login");
  await criarUsuarioCom(db, e, "senha-de-teste-123");
  await expect(criarUsuarioCom(db, e.toUpperCase(), "outra-senha-123")).rejects.toThrow("Este e-mail já tem conta. Use Entrar.");
  await expect(criarUsuarioCom(db, email("curta"), "123")).rejects.toThrow("A senha precisa ter pelo menos 8 caracteres.");
  await expect(entrarCom(db, e, "errada-errada")).rejects.toThrow("E-mail ou senha incorretos.");
  const token = await entrarCom(db, e, "senha-de-teste-123");
  const u = await usuarioDaSessaoCom(db, token);
  expect(u?.email).toBe(e);
  expect(await usuarioDaSessaoCom(db, "token-inventado")).toBeNull();
  await sairCom(db, token);
  expect(await usuarioDaSessaoCom(db, token)).toBeNull();
});

test("criar casa: membro, Carteira e 18 categorias; só uma casa por usuário", async () => {
  const db = await banco();
  const u = await criarUsuarioCom(db, email("casa"), "senha-de-teste-123");
  const casaId = await criarCasaCom(db, u.id, "Casa A", "Ana");
  const cad = await listarCadastrosCom({ db, casaId });
  expect(cad.categorias.filter((c) => c.tipo === "despesa")).toHaveLength(14);
  expect(cad.categorias.filter((c) => c.tipo === "receita")).toHaveLength(4);
  expect(cad.contas.map((c) => [c.nome, c.tipo])).toEqual([["Carteira", "dinheiro"]]);
  expect(cad.membros.map((m) => m.nome)).toEqual(["Ana"]);
  expect((await casaDoUsuarioCom(db, u.id))?.casaId).toBe(casaId);
  await expect(criarCasaCom(db, u.id, "Outra", "Ana")).rejects.toThrow("Você já faz parte de uma casa");
});

test("convite: só o e-mail convidado entra, uma vez", async () => {
  const db = await banco();
  const dono = await criarUsuarioCom(db, email("dono"), "senha-de-teste-123");
  const casaId = await criarCasaCom(db, dono.id, "Casa C", "Ana");
  const eConj = email("conj");
  const token = await criarConviteCom({ db, casaId }, eConj);
  expect(await verConviteCom(db, token)).toEqual({ casaNome: "Casa C", email: eConj });
  const intruso = await criarUsuarioCom(db, email("intruso"), "senha-de-teste-123");
  await expect(aceitarConviteCom(db, { id: intruso.id, email: intruso.email }, token, "X")).rejects.toThrow("Este convite é para outro e-mail");
  const conj = await criarUsuarioCom(db, eConj, "senha-de-teste-123");
  expect(await aceitarConviteCom(db, { id: conj.id, email: conj.email }, token, "Beto")).toBe(casaId);
  expect((await listarCadastrosCom({ db, casaId })).membros.map((m) => m.nome)).toEqual(["Ana", "Beto"]);
  expect(await verConviteCom(db, token)).toBeNull();
  const outro = await criarUsuarioCom(db, email("outro"), "senha-de-teste-123");
  await expect(aceitarConviteCom(db, { id: outro.id, email: outro.email }, token, "Z")).rejects.toThrow("Convite inválido ou já usado");
});

test("casa A não vê nada da casa B", async () => {
  const db = await banco();
  const a = await criarUsuarioCom(db, email("a"), "senha-de-teste-123");
  const b = await criarUsuarioCom(db, email("b"), "senha-de-teste-123");
  const casaA = await criarCasaCom(db, a.id, "A", "Ana");
  const casaB = await criarCasaCom(db, b.id, "B", "Beto");
  const mB = (await todos<{ id: string }>(db, "select id from membros where casa_id = ?", casaB))[0].id;
  await db.prepare("insert into lancamentos (id, casa_id, tipo, valor, data, mes_competencia, membro_id) values (?, ?, 'despesa', 100, '2026-12-01', 24323, ?)").bind(crypto.randomUUID(), casaB, mB).run();
  expect(await listarLancamentosCom({ db, casaId: casaA }, { mes: 24323 })).toEqual([]);
  expect((await listarCadastrosCom({ db, casaId: casaA })).membros.map((m) => m.nome)).toEqual(["Ana"]);
});
