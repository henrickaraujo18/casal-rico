import type { BrowserContext } from "@playwright/test";
import { CATEGORIAS_PADRAO } from "../../src/dominio/categorias-padrao";
import { gerarHashSenha, sha256, tokenAleatorio } from "../../src/lib/senha";
import { admin, db } from "./banco-e2e";

export { admin };

export type Sessao = { usuarioId: string; email: string; senha: string; casaId: string | null };

/** Cria um usuário com senha (direto no D1). */
export async function criarUsuario(email = `e2e-${crypto.randomUUID().slice(0, 8)}@teste.local`, senha = "senha-de-teste-123") {
  const id = crypto.randomUUID();
  await (await db()).prepare("insert into usuarios (id, email, senha_hash) values (?, ?, ?)").bind(id, email, await gerarHashSenha(senha)).run();
  return { id, email, senha };
}

/** Casa com membro, Carteira e categorias padrão (como criarCasaCom). */
export async function criarCasa(usuarioId: string, nomeMembro = "Ana", nomeCasa = "Casa E2E") {
  const banco = await db();
  const casa = crypto.randomUUID();
  const membro = crypto.randomUUID();
  await banco.batch([
    banco.prepare("insert into casas (id, nome) values (?, ?)").bind(casa, nomeCasa),
    banco.prepare("insert into membros (id, casa_id, usuario_id, nome) values (?, ?, ?, ?)").bind(membro, casa, usuarioId, nomeMembro),
    banco.prepare("insert into contas (id, casa_id, nome, tipo, dono_membro_id) values (?, ?, 'Carteira', 'dinheiro', ?)").bind(crypto.randomUUID(), casa, membro),
    ...CATEGORIAS_PADRAO.map(([n, t, c]) =>
      banco.prepare("insert into categorias (id, casa_id, nome, tipo, cor) values (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), casa, n, t, c)),
  ]);
  return casa;
}

/** Abre uma sessão para o usuário e grava o cookie no navegador. */
export async function logar(context: BrowserContext, usuarioId: string) {
  const token = tokenAleatorio();
  await (await db()).prepare("insert into sessoes (id, usuario_id, expira_em) values (?, ?, ?)")
    .bind(await sha256(token), usuarioId, new Date(Date.now() + 86_400_000).toISOString()).run();
  await context.addCookies([{ name: "sessao", value: token, domain: "localhost", path: "/", httpOnly: true }]);
}

/** Cria um usuário (e, por padrão, a casa dele) e já entra com ele no navegador. */
export async function entrarComo(context: BrowserContext, opcoes: { criarCasa?: boolean; nome?: string } = {}): Promise<Sessao> {
  const u = await criarUsuario();
  const casaId = opcoes.criarCasa === false ? null : await criarCasa(u.id, opcoes.nome ?? "Ana");
  await logar(context, u.id);
  return { usuarioId: u.id, email: u.email, senha: u.senha, casaId };
}

/** O banco do e2e é recriado a cada execução; apagar é só para não acumular. */
export async function apagarSessao(s: Sessao | undefined) {
  if (!s) return;
  const banco = await db();
  if (s.casaId) await banco.prepare("delete from casas where id = ?").bind(s.casaId).run();
  await banco.prepare("delete from usuarios where id = ?").bind(s.usuarioId).run();
}
