// globalSetup: banco D1 local limpo para os testes de integração, com as migrações aplicadas.
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

export const PASTA = ".wrangler/teste";

export default function preparar() {
  rmSync(PASTA, { recursive: true, force: true });
  execSync(`npx wrangler d1 migrations apply DB --local --persist-to ${PASTA}`, { stdio: "pipe", env: { ...process.env, CI: "1" } });
}
