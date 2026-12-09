import { existsSync } from "node:fs";
import type { BrowserContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
export const admin = createClient(URL_SB, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export type Sessao = { usuarioId: string; email: string; senha: string; casaId: string | null };

/** Cria um usuário (e, por padrão, a casa dele) e grava os cookies de sessão no contexto do navegador. */
export async function entrarComo(
  context: BrowserContext,
  opcoes: { criarCasa?: boolean; nome?: string } = {},
): Promise<Sessao> {
  const email = `e2e-${crypto.randomUUID().slice(0, 8)}@teste.local`;
  const senha = "senha-de-teste-123";
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) throw error;

  const cookies: { name: string; value: string }[] = [];
  const sb = createServerClient(URL_SB, PUB, {
    cookies: {
      getAll: () => cookies,
      setAll(lista) {
        for (const c of lista) {
          const i = cookies.findIndex((x) => x.name === c.name);
          if (i >= 0) cookies.splice(i, 1);
          if (c.value) cookies.push({ name: c.name, value: c.value });
        }
      },
    },
  });
  const login = await sb.auth.signInWithPassword({ email, password: senha });
  if (login.error) throw login.error;

  let casaId: string | null = null;
  if (opcoes.criarCasa !== false) {
    const r = await sb.rpc("criar_casa", { nome_casa: "Casa E2E", nome_membro: opcoes.nome ?? "Ana" });
    if (r.error) throw r.error;
    casaId = r.data;
  }
  await context.addCookies(cookies.map((c) => ({ ...c, domain: "localhost", path: "/" })));
  return { usuarioId: data.user.id, email, senha, casaId };
}

export async function apagarSessao(s: Sessao | undefined) {
  if (!s) return;
  if (s.casaId) await admin.from("casas").delete().eq("id", s.casaId);
  await admin.auth.admin.deleteUser(s.usuarioId);
}
