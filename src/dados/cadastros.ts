import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Cartao, Categoria, Conta, Membro, Terceiro } from "@/dominio/tipos";
import { clienteServidor } from "@/lib/supabase/servidor";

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

function falhou(error: { message: string } | null, msg: string): void {
  if (error) throw new Error(msg);
}

export async function listarCadastrosCom(sb: SupabaseClient): Promise<Cadastros> {
  const [contas, cartoes, categorias, terceiros, membros] = await Promise.all([
    sb.from("contas").select("*").order("criado_em"),
    sb.from("cartoes").select("*").order("criado_em"),
    sb.from("categorias").select("id, nome, tipo, cor").order("tipo").order("nome"),
    sb.from("terceiros").select("id, nome").order("nome"),
    sb.from("membros").select("id, nome").order("criado_em"),
  ]);
  return {
    contas: (contas.data ?? []).map(paraConta),
    cartoes: (cartoes.data ?? []).map(paraCartao),
    categorias: (categorias.data ?? []) as Categoria[],
    terceiros: (terceiros.data ?? []) as Terceiro[],
    membros: (membros.data ?? []) as Membro[],
  };
}

export async function listarCadastros(): Promise<Cadastros> {
  return listarCadastrosCom(await clienteServidor());
}

const nomeValido = (nome: string) => {
  const n = nome.trim();
  if (!n) throw new Error("Informe o nome");
  return n;
};

export async function salvarContaCom(
  sb: SupabaseClient,
  casaId: string,
  d: Omit<Conta, "id"> & { id?: string },
): Promise<Conta> {
  if (!["dinheiro", "corrente", "poupanca"].includes(d.tipo)) throw new Error("Tipo de conta inválido");
  if (!Number.isSafeInteger(d.saldoInicial)) throw new Error("Saldo inicial inválido");
  const linha = {
    casa_id: casaId,
    nome: nomeValido(d.nome),
    tipo: d.tipo,
    dono_membro_id: d.donoMembroId,
    saldo_inicial: d.saldoInicial,
    principal: d.principal,
  };
  const q = d.id ? sb.from("contas").update(linha).eq("id", d.id) : sb.from("contas").insert(linha);
  const { data, error } = await q.select("*").single();
  falhou(error, "Não foi possível salvar a conta");
  return paraConta(data!);
}

export async function salvarCartaoCom(
  sb: SupabaseClient,
  casaId: string,
  d: Omit<Cartao, "id" | "donoMembroId" | "contaPagadoraId"> & {
    id?: string;
    donoMembroId?: string | null;
    contaPagadoraId?: string | null;
  },
): Promise<Cartao> {
  const diaOk = (n: number) => Number.isInteger(n) && n >= 1 && n <= 31;
  if (!diaOk(d.diaFechamento)) throw new Error("Dia de fechamento deve ser de 1 a 31");
  if (!diaOk(d.diaVencimento)) throw new Error("Dia de vencimento deve ser de 1 a 31");
  if (!Number.isSafeInteger(d.limite) || d.limite < 0) throw new Error("Limite inválido");
  const linha = {
    casa_id: casaId,
    nome: nomeValido(d.nome),
    dia_fechamento: d.diaFechamento,
    dia_vencimento: d.diaVencimento,
    limite: d.limite,
    cor: d.cor,
    dono_membro_id: d.donoMembroId ?? null,
    conta_pagadora_id: d.contaPagadoraId ?? null,
  };
  const q = d.id ? sb.from("cartoes").update(linha).eq("id", d.id) : sb.from("cartoes").insert(linha);
  const { data, error } = await q.select("*").single();
  falhou(error, "Não foi possível salvar o cartão");
  return paraCartao(data!);
}

export async function salvarCategoriaCom(
  sb: SupabaseClient,
  casaId: string,
  d: Omit<Categoria, "id"> & { id?: string },
): Promise<Categoria> {
  if (d.tipo !== "despesa" && d.tipo !== "receita") throw new Error("Tipo de categoria inválido");
  const linha = { casa_id: casaId, nome: nomeValido(d.nome), tipo: d.tipo, cor: d.cor };
  const q = d.id ? sb.from("categorias").update(linha).eq("id", d.id) : sb.from("categorias").insert(linha);
  const { data, error } = await q.select("id, nome, tipo, cor").single();
  if (error?.code === "23505") throw new Error("Já existe uma categoria com esse nome");
  falhou(error, "Não foi possível salvar a categoria");
  return data as Categoria;
}

/** Cria o terceiro ou devolve o existente com o mesmo nome. */
export async function criarTerceiroCom(sb: SupabaseClient, casaId: string, nome: string): Promise<Terceiro> {
  const n = nomeValido(nome);
  const existente = await sb.from("terceiros").select("id, nome").eq("nome", n).maybeSingle();
  if (existente.data) return existente.data as Terceiro;
  const { data, error } = await sb.from("terceiros").insert({ casa_id: casaId, nome: n }).select("id, nome").single();
  if (error?.code === "23505") {
    const de_novo = await sb.from("terceiros").select("id, nome").eq("nome", n).single();
    return de_novo.data as Terceiro;
  }
  falhou(error, "Não foi possível salvar o terceiro");
  return data as Terceiro;
}

/** Cria um convite para o e-mail e devolve o token. */
export async function criarConviteCom(sb: SupabaseClient, casaId: string, email: string): Promise<string> {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error("E-mail inválido");
  const { data, error } = await sb.from("convites").insert({ casa_id: casaId, email: e }).select("token").single();
  falhou(error, "Não foi possível criar o convite");
  return data!.token as string;
}
