import { expect, test } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";
import { db } from "./banco-e2e";

const senha = "senha-de-teste-123";
let usuario1: { id: string; email: string } | undefined;
let sessao2: Sessao | undefined;
let casaId: string | undefined;

test.afterEach(async () => {
  if (casaId) await admin.from("casas").delete().eq("id", casaId);
  if (usuario1) await (await db()).prepare("delete from usuarios where id = ?").bind(usuario1.id).run();
  await apagarSessao(sessao2 && { ...sessao2, casaId: null });
});

test("entrar, criar a casa e convidar o cônjuge", async ({ page, browser }) => {
  const email = `login-${crypto.randomUUID().slice(0, 8)}@teste.local`;

  // criar a conta pela tela
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar/);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: /Criar conta/ }).click();
  await expect(page).toHaveURL(/\/criar-casa/);
  usuario1 = { id: (await admin.from("usuarios").select("id").eq("email", email).single()).data!.id, email };

  // senha errada, em outro navegador
  const ctx0 = await browser.newContext();
  const p0 = await ctx0.newPage();
  await p0.goto("/entrar");
  await p0.getByLabel("E-mail").fill(email);
  await p0.getByLabel("Senha").fill("senha-errada");
  await p0.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(p0.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos" })).toBeVisible();
  await expect(p0.getByLabel("E-mail")).toHaveValue(email);
  await p0.getByLabel("Senha").fill(senha);
  await p0.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(p0).toHaveURL(/\/criar-casa/);
  await ctx0.close();

  await page.getByLabel("Nome da casa").fill("Casa Teste");
  await page.getByLabel("Seu nome").fill("Você");
  await page.getByRole("button", { name: "Criar casa" }).click();
  await expect(page).toHaveURL(/\/painel/);

  const membro = await admin.from("membros").select("casa_id").eq("usuario_id", usuario1.id).single();
  casaId = membro.data!.casa_id;

  // convite (o botão vem na Tarefa 9; aqui o convite é gravado direto)
  const ctx2 = await browser.newContext();
  sessao2 = await entrarComo(ctx2, { criarCasa: false });
  const conv = await admin.from("convites").insert({ casa_id: casaId, email: sessao2.email, token: crypto.randomUUID().replace(/-/g, "") }).select("token").single();
  const p2 = await ctx2.newPage();
  await p2.goto("/painel");
  await expect(p2).toHaveURL(/\/criar-casa/);
  await p2.goto(`/convite/${conv.data!.token}`);
  await expect(p2.getByText("Casa Teste")).toBeVisible();
  await p2.getByLabel("Seu nome").fill("Cônjuge");
  await p2.getByRole("button", { name: "Entrar na casa" }).click();
  await expect(p2).toHaveURL(/\/painel/);
  await ctx2.close();

  const { data: membros } = await admin.from("membros").select("nome").eq("casa_id", casaId).order("nome");
  expect(membros!.map((m) => m.nome)).toEqual(["Cônjuge", "Você"]);
});
