import "server-only";
import type { Cartao, Categoria, Conta, Membro, Terceiro } from "@/dominio/tipos";
import { executar, novoId, todos, um, violouUnico, type Ctx } from "@/lib/db";

export type Cadastros = {
  contas: Conta[];
  cartoes: Cartao[];
  categorias: Categoria[];
  terceiros: Terceiro[];
  membros: Membro[];
};

type Linha = Record<string, unknown>;
const paraConta = (r: Linha): Conta => ({
  id: r.id as string,
  nome: r.nome as string,
  tipo: r.tipo as Conta["tipo"],
  donoMembroId: (r.dono_membro_id as string | null) ?? null,
  saldoInicial: Number(r.saldo_inicial),
  principal: Boolean(r.principal),
});
const paraCartao = (r: Linha): Cartao => ({
  id: r.id as string,
  nome: r.nome as string,
  diaFechamento: r.dia_fechamento as number,
  diaVencimento: r.dia_vencimento as number,
  limite: Number(r.limite),
  cor: r.cor as string,
  donoMembroId: (r.dono_membro_id as string | null) ?? null,
  contaPagadoraId: (r.conta_pagadora_id as string | null) ?? null,
});

export async function listarCadastrosCom(c: Ctx): Promise<Cadastros> {
  const [contas, cartoes, categorias, terceiros, membros] = await Promise.all([
    todos<Linha>(c.db, "select * from contas where casa_id = ? order by criado_em, rowid", c.casaId),
    todos<Linha>(c.db, "select * from cartoes where casa_id = ? order by criado_em, rowid", c.casaId),
    todos<Categoria>(c.db, "select id, nome, tipo, cor from categorias where casa_id = ? order by tipo, nome", c.casaId),
    todos<Terceiro>(c.db, "select id, nome from terceiros where casa_id = ? order by nome", c.casaId),
    todos<Membro>(c.db, "select id, nome from membros where casa_id = ? order by criado_em, rowid", c.casaId),
  ]);
  return { contas: contas.map(paraConta), cartoes: cartoes.map(paraCartao), categorias, terceiros, membros };
}

const nomeValido = (nome: string) => {
  const n = nome.trim();
  if (!n) throw new Error("Informe o nome");
  return n;
};

async function tentar<T>(fn: () => Promise<T>, msg: string): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Error && e.message === msg) throw e;
    throw new Error(msg);
  }
}

export async function salvarContaCom(c: Ctx, d: Omit<Conta, "id"> & { id?: string }): Promise<Conta> {
  if (!["dinheiro", "corrente", "poupanca"].includes(d.tipo)) throw new Error("Tipo de conta inválido");
  if (!Number.isSafeInteger(d.saldoInicial)) throw new Error("Saldo inicial inválido");
  const nome = nomeValido(d.nome);
  const id = d.id ?? novoId();
  return tentar(async () => {
    const n = d.id
      ? await executar(c.db, "update contas set nome = ?, tipo = ?, dono_membro_id = ?, saldo_inicial = ?, principal = ? where id = ? and casa_id = ?",
          nome, d.tipo, d.donoMembroId, d.saldoInicial, d.principal, id, c.casaId)
      : await executar(c.db, "insert into contas (id, casa_id, nome, tipo, dono_membro_id, saldo_inicial, principal) values (?, ?, ?, ?, ?, ?, ?)",
          id, c.casaId, nome, d.tipo, d.donoMembroId, d.saldoInicial, d.principal);
    if (!n) throw new Error();
    return paraConta((await um<Linha>(c.db, "select * from contas where id = ?", id))!);
  }, "Não foi possível salvar a conta");
}

export async function salvarCartaoCom(
  c: Ctx,
  d: Omit<Cartao, "id" | "donoMembroId" | "contaPagadoraId"> & { id?: string; donoMembroId?: string | null; contaPagadoraId?: string | null },
): Promise<Cartao> {
  const diaOk = (n: number) => Number.isInteger(n) && n >= 1 && n <= 31;
  if (!diaOk(d.diaFechamento)) throw new Error("Dia de fechamento deve ser de 1 a 31");
  if (!diaOk(d.diaVencimento)) throw new Error("Dia de vencimento deve ser de 1 a 31");
  if (!Number.isSafeInteger(d.limite) || d.limite < 0) throw new Error("Limite inválido");
  const nome = nomeValido(d.nome);
  const id = d.id ?? novoId();
  const v = [nome, d.diaFechamento, d.diaVencimento, d.limite, d.cor, d.donoMembroId ?? null, d.contaPagadoraId ?? null];
  return tentar(async () => {
    const n = d.id
      ? await executar(c.db, "update cartoes set nome = ?, dia_fechamento = ?, dia_vencimento = ?, limite = ?, cor = ?, dono_membro_id = ?, conta_pagadora_id = ? where id = ? and casa_id = ?", ...v, id, c.casaId)
      : await executar(c.db, "insert into cartoes (nome, dia_fechamento, dia_vencimento, limite, cor, dono_membro_id, conta_pagadora_id, id, casa_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?)", ...v, id, c.casaId);
    if (!n) throw new Error();
    return paraCartao((await um<Linha>(c.db, "select * from cartoes where id = ?", id))!);
  }, "Não foi possível salvar o cartão");
}

export async function salvarCategoriaCom(c: Ctx, d: Omit<Categoria, "id"> & { id?: string }): Promise<Categoria> {
  if (d.tipo !== "despesa" && d.tipo !== "receita") throw new Error("Tipo de categoria inválido");
  const nome = nomeValido(d.nome);
  const id = d.id ?? novoId();
  try {
    const n = d.id
      ? await executar(c.db, "update categorias set nome = ?, tipo = ?, cor = ? where id = ? and casa_id = ?", nome, d.tipo, d.cor, id, c.casaId)
      : await executar(c.db, "insert into categorias (id, casa_id, nome, tipo, cor) values (?, ?, ?, ?, ?)", id, c.casaId, nome, d.tipo, d.cor);
    if (!n) throw new Error();
  } catch (e) {
    if (violouUnico(e)) throw new Error("Já existe uma categoria com esse nome");
    throw new Error("Não foi possível salvar a categoria");
  }
  return { id, nome, tipo: d.tipo, cor: d.cor };
}

/** Cria o terceiro ou devolve o existente com o mesmo nome. */
export async function criarTerceiroCom(c: Ctx, nome: string): Promise<Terceiro> {
  const n = nomeValido(nome);
  await executar(c.db, "insert into terceiros (id, casa_id, nome) values (?, ?, ?) on conflict (casa_id, nome) do nothing", novoId(), c.casaId, n);
  return (await um<Terceiro>(c.db, "select id, nome from terceiros where casa_id = ? and nome = ?", c.casaId, n))!;
}

/** Cria um convite para o e-mail e devolve o token. */
export async function criarConviteCom(c: Ctx, email: string): Promise<string> {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error("E-mail inválido");
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const token = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  await tentar(() => executar(c.db, "insert into convites (id, casa_id, email, token) values (?, ?, ?, ?)", novoId(), c.casaId, e, token), "Não foi possível criar o convite");
  return token;
}
