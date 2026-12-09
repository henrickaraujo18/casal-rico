import { expect, test } from "vitest";
import { conferirSenha, gerarHashSenha } from "@/lib/senha";

test("hash de senha confere só com a senha certa e usa sal", async () => {
  const h = await gerarHashSenha("senha-boa-123");
  expect(h).toMatch(/^pbkdf2\$\d+\$/);
  expect(await conferirSenha("senha-boa-123", h)).toBe(true);
  expect(await conferirSenha("senha-errada", h)).toBe(false);
  expect(await gerarHashSenha("senha-boa-123")).not.toBe(h);
});
