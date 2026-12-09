import "server-only";
import { executar, novoId, um, violouUnico } from "@/lib/db";
import { conferirSenha, gerarHashSenha, sha256, tokenAleatorio } from "@/lib/senha";

export const DIAS_SESSAO = 30;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// hash de uma senha qualquer, para gastar o mesmo tempo quando o e-mail não existe
const HASH_FALSO = "pbkdf2$100000$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000";

export type Usuario = { id: string; email: string };

export async function criarUsuarioCom(db: D1Database, email: string, senha: string): Promise<Usuario> {
  const e = email.trim().toLowerCase();
  if (!EMAIL.test(e)) throw new Error("E-mail inválido.");
  if (senha.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");
  const id = novoId();
  try {
    await executar(db, "insert into usuarios (id, email, senha_hash) values (?, ?, ?)", id, e, await gerarHashSenha(senha));
  } catch (err) {
    if (violouUnico(err)) throw new Error("Este e-mail já tem conta. Use Entrar.");
    throw new Error("Não foi possível criar a conta agora. Tente de novo.");
  }
  return { id, email: e };
}

/** Confere e-mail e senha e abre uma sessão; devolve o token do cookie. */
export async function entrarCom(db: D1Database, email: string, senha: string): Promise<string> {
  const u = await um<{ id: string; senha_hash: string }>(db, "select id, senha_hash from usuarios where email = ?", email.trim().toLowerCase());
  const ok = await conferirSenha(senha, u?.senha_hash ?? HASH_FALSO);
  if (!u || !ok) throw new Error("E-mail ou senha incorretos.");
  return abrirSessaoCom(db, u.id);
}

export async function abrirSessaoCom(db: D1Database, usuarioId: string): Promise<string> {
  const token = tokenAleatorio();
  const expira = new Date(Date.now() + DIAS_SESSAO * 86_400_000).toISOString();
  await executar(db, "delete from sessoes where usuario_id = ? and expira_em < ?", usuarioId, new Date().toISOString());
  await executar(db, "insert into sessoes (id, usuario_id, expira_em) values (?, ?, ?)", await sha256(token), usuarioId, expira);
  return token;
}

export async function usuarioDaSessaoCom(db: D1Database, token: string | undefined): Promise<Usuario | null> {
  if (!token) return null;
  return um<Usuario>(
    db,
    "select u.id, u.email from sessoes s join usuarios u on u.id = s.usuario_id where s.id = ? and s.expira_em > ?",
    await sha256(token),
    new Date().toISOString(),
  );
}

export async function sairCom(db: D1Database, token: string | undefined): Promise<void> {
  if (token) await executar(db, "delete from sessoes where id = ?", await sha256(token));
}
