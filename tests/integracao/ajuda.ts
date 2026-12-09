import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;

export const admin = createClient(URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });

/** Cria um usuário de teste e devolve um cliente autenticado como ele. */
export async function usuarioDeTeste(prefixo: string): Promise<{ id: string; email: string; cliente: SupabaseClient }> {
  const email = `${prefixo}-${crypto.randomUUID().slice(0, 8)}@teste.local`;
  const senha = "senha-de-teste-123";
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) throw error;
  const cliente = createClient(URL, PUB, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await cliente.auth.signInWithPassword({ email, password: senha });
  if (login.error) throw login.error;
  return { id: data.user.id, email, cliente };
}
