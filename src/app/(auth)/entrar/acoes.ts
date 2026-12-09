"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clienteServidor } from "@/lib/supabase/servidor";

export type EstadoEntrar = { erro?: string; ok?: string; email?: string };

function destinoSeguro(volta: FormDataEntryValue | null): string {
  const v = typeof volta === "string" ? volta : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : "/painel";
}

function traduzir(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(msg)) return "Confirme o e-mail pelo link que enviamos antes de entrar.";
  if (/already registered|already exists/i.test(msg)) return "Este e-mail já tem conta. Use Entrar.";
  if (/password should be at least/i.test(msg)) return "A senha precisa ter pelo menos 6 caracteres.";
  if (/rate limit/i.test(msg)) return "Muitas tentativas. Espere um pouco e tente de novo.";
  return "Não foi possível entrar agora. Tente de novo.";
}

export async function acaoEntrar(_: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const email = String(form.get("email") ?? "").trim();
  const senha = String(form.get("senha") ?? "");
  const modo = String(form.get("modo") ?? "entrar");
  if (!email) return { erro: "Informe o e-mail." };
  const r = (x: EstadoEntrar): EstadoEntrar => ({ ...x, email });
  const sb = await clienteServidor();

  if (modo === "link") {
    const origem = (await headers()).get("origin") ?? "";
    const volta = destinoSeguro(form.get("volta"));
    const { error } = await sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${origem}/auth/callback?volta=${encodeURIComponent(volta)}` },
    });
    if (error) return r({ erro: traduzir(error.message) });
    return r({ ok: "Enviamos um link para o seu e-mail. Abra no celular para entrar." });
  }

  if (!senha) return r({ erro: "Informe a senha ou peça um link por e-mail." });
  if (modo === "criar") {
    const { data, error } = await sb.auth.signUp({ email, password: senha });
    if (error) return r({ erro: traduzir(error.message) });
    if (!data.session) return r({ ok: "Conta criada. Confirme pelo link que enviamos ao seu e-mail." });
  } else {
    const { error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (error) return r({ erro: traduzir(error.message) });
  }
  redirect(destinoSeguro(form.get("volta")));
}

export async function acaoSair() {
  const sb = await clienteServidor();
  await sb.auth.signOut();
  redirect("/entrar");
}
