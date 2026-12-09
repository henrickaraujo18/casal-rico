"use server";

import { redirect } from "next/navigation";
import { aceitarConviteCom, criarCasaCom } from "@/dados/casa";
import { usuarioLogado } from "@/dados/sessao";
import { bancoDoServidor } from "@/lib/db-servidor";

async function usuario() {
  const u = await usuarioLogado();
  if (!u) redirect("/entrar");
  return u;
}

export async function acaoCriarCasa(_: { erro?: string }, form: FormData): Promise<{ erro?: string }> {
  const nomeCasa = String(form.get("nomeCasa") ?? "").trim();
  const nomeMembro = String(form.get("nomeMembro") ?? "").trim();
  if (!nomeCasa || !nomeMembro) return { erro: "Preencha o nome da casa e o seu nome." };
  const u = await usuario();
  try {
    await criarCasaCom(await bancoDoServidor(), u.id, nomeCasa, nomeMembro);
  } catch (e) {
    if (!(e instanceof Error && /já faz parte/.test(e.message))) return { erro: "Não foi possível criar a casa. Tente de novo." };
  }
  redirect("/painel");
}

export async function acaoAceitarConvite(_: { erro?: string }, form: FormData): Promise<{ erro?: string }> {
  const token = String(form.get("token") ?? "");
  const nome = String(form.get("nomeMembro") ?? "").trim();
  if (!nome) return { erro: "Informe o seu nome." };
  const u = await usuario();
  try {
    await aceitarConviteCom(await bancoDoServidor(), u, token, nome);
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (/outro e-mail/.test(m)) return { erro: "Este convite foi feito para outro e-mail." };
    if (/já faz parte/.test(m)) return { erro: "Você já faz parte de uma casa." };
    return { erro: "Convite inválido ou já usado." };
  }
  redirect("/painel");
}
