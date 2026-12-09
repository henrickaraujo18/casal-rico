import { expect, test } from "vitest";
import { banco } from "./banco";

test("D1 local tem o esquema e recusa ligar dados de casas diferentes", async () => {
  const db = await banco();
  const t = (await db.prepare("select name from sqlite_master where type='table' order by name").all<{ name: string }>()).results.map((r) => r.name);
  expect(t).toEqual(expect.arrayContaining(["casas", "lancamentos", "usuarios", "sessoes", "faturas"]));
  const [c1, c2, u, m] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  await db.batch([
    db.prepare("insert into casas (id, nome) values (?, 'A'), (?, 'B')").bind(c1, c2),
    db.prepare("insert into usuarios (id, email, senha_hash) values (?, ?, 'x')").bind(u, `${u}@t.local`),
    db.prepare("insert into membros (id, casa_id, usuario_id, nome) values (?, ?, ?, 'Ana')").bind(m, c1, u),
  ]);
  // lançamento na casa B apontando para membro da casa A
  await expect(
    db.prepare("insert into lancamentos (id, casa_id, tipo, valor, data, mes_competencia, membro_id) values (?, ?, 'despesa', 100, '2026-12-01', 24323, ?)").bind(crypto.randomUUID(), c2, m).run(),
  ).rejects.toThrow(/FOREIGN KEY/);
});
