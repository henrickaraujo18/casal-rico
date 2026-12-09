"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  criarConviteCom,
  criarTerceiroCom,
  salvarCartaoCom,
  salvarCategoriaCom,
  salvarContaCom,
} from "@/dados/cadastros";
import { obterSessao } from "@/dados/sessao";
import { parseValor } from "@/dominio/dinheiro";
import type { Terceiro } from "@/dominio/tipos";
import { clienteServidor } from "@/lib/supabase/servidor";

export type Estado = { erro?: string; ok?: string; url?: string };

async function contexto() {
  const s = await obterSessao();
  if (!s) redirect("/entrar");
  return { sb: await clienteServidor(), casaId: s.casaId };
}

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opcional = (f: FormData, k: string) => texto(f, k) || null;

/** Valor em centavos; vazio vale 0. "-" na frente permite saldo negativo. */
function centavos(f: FormData, k: string): number {
  const t = texto(f, k);
  if (!t || t === "0") return 0;
  const negativo = t.startsWith("-");
  const v = parseValor(negativo ? t.slice(1) : t);
  if (v === null) throw new Error("Valor inválido");
  return negativo ? -v : v;
}

async function executar(fn: () => Promise<unknown>, ok: string): Promise<Estado> {
  try {
    await fn();
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
  revalidatePath("/", "layout");
  return { ok };
}

export async function salvarConta(_: Estado, f: FormData): Promise<Estado> {
  const { sb, casaId } = await contexto();
  return executar(
    () =>
      salvarContaCom(sb, casaId, {
        id: opcional(f, "id") ?? undefined,
        nome: texto(f, "nome"),
        tipo: texto(f, "tipo") as "corrente",
        saldoInicial: centavos(f, "saldoInicial"),
        donoMembroId: opcional(f, "donoMembroId"),
        principal: f.get("principal") === "on",
      }),
    "Conta salva",
  );
}

export async function salvarCartao(_: Estado, f: FormData): Promise<Estado> {
  const { sb, casaId } = await contexto();
  return executar(
    () =>
      salvarCartaoCom(sb, casaId, {
        id: opcional(f, "id") ?? undefined,
        nome: texto(f, "nome"),
        diaFechamento: Number(texto(f, "diaFechamento")),
        diaVencimento: Number(texto(f, "diaVencimento")),
        limite: centavos(f, "limite"),
        cor: texto(f, "cor") || "#8a05be",
        donoMembroId: opcional(f, "donoMembroId"),
        contaPagadoraId: opcional(f, "contaPagadoraId"),
      }),
    "Cartão salvo",
  );
}

export async function salvarCategoria(_: Estado, f: FormData): Promise<Estado> {
  const { sb, casaId } = await contexto();
  return executar(
    () =>
      salvarCategoriaCom(sb, casaId, {
        id: opcional(f, "id") ?? undefined,
        nome: texto(f, "nome"),
        tipo: texto(f, "tipo") as "despesa",
        cor: texto(f, "cor") || "#64748b",
      }),
    "Categoria salva",
  );
}

/** Usada também pelo Lançar: cria (ou reaproveita) um terceiro pelo nome. */
export async function criarTerceiro(nome: string): Promise<Terceiro> {
  const { sb, casaId } = await contexto();
  const t = await criarTerceiroCom(sb, casaId, nome);
  revalidatePath("/", "layout");
  return t;
}

export async function acaoCriarTerceiro(_: Estado, f: FormData): Promise<Estado> {
  return executar(() => criarTerceiro(texto(f, "nome")), "Terceiro salvo");
}

/** Gera o convite e devolve a URL para enviar ao cônjuge. */
export async function gerarConvite(email: string): Promise<string> {
  const { sb, casaId } = await contexto();
  const token = await criarConviteCom(sb, casaId, email);
  const h = await headers();
  const origem = h.get("origin") ?? `https://${h.get("host")}`;
  return `${origem}/convite/${token}`;
}

export async function acaoGerarConvite(_: Estado, f: FormData): Promise<Estado> {
  try {
    const url = await gerarConvite(texto(f, "email"));
    return { ok: "Convite criado. Envie este link:", url };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Algo deu errado" };
  }
}
