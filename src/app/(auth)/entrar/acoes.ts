"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { destinoSeguro } from "@/lib/destino";
import { bancoDoServidor } from "@/lib/db-servidor";
import { COOKIE_SESSAO, gravarCookieSessao } from "@/dados/sessao";
import { criarUsuarioCom, entrarCom, sairCom } from "@/dados/usuarios";

export type EstadoEntrar = { erro?: string; ok?: string; email?: string };

export async function acaoEntrar(_: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const email = String(form.get("email") ?? "").trim();
  const senha = String(form.get("senha") ?? "");
  const modo = String(form.get("modo") ?? "entrar");
  if (!email) return { erro: "Informe o e-mail." };
  if (!senha) return { erro: "Informe a senha.", email };
  const db = await bancoDoServidor();
  try {
    if (modo === "criar") await criarUsuarioCom(db, email, senha);
    await gravarCookieSessao(await entrarCom(db, email, senha));
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não foi possível entrar agora. Tente de novo.", email };
  }
  redirect(destinoSeguro(form.get("volta")));
}

export async function acaoSair() {
  await sairCom(await bancoDoServidor(), (await cookies()).get(COOKIE_SESSAO)?.value);
  await gravarCookieSessao(null);
  redirect("/entrar");
}
