import { beforeAll, expect, test } from "vitest";
import { casaDeTeste } from "./ajuda";
import { listarCadastrosCom, salvarContaCom } from "@/dados/cadastros";
import { saldosDasContasCom } from "@/dados/lancamentos";

let u: Awaited<ReturnType<typeof casaDeTeste>>;
let casa: string;
let conta: string;
beforeAll(async () => {
  u = await casaDeTeste("saldos");
  casa = u.casaId;
  const membro = u.membroId;
  conta = (await salvarContaCom(u.ctx, { nome: "Inter", tipo: "corrente", saldoInicial: 0, donoMembroId: membro, principal: true })).id;
  const st = u.db.prepare("insert into lancamentos (id, casa_id, tipo, valor, data, mes_competencia, forma, membro_id, conta_id) values (?, ?, 'despesa', 100, '2026-11-10', ?, 'pix', ?, ?)");
  await u.db.batch(Array.from({ length: 1200 }, () => st.bind(crypto.randomUUID(), casa, 2026 * 12 + 10, membro, conta)));
});

test("saldo do Lançar conta todos os lançamentos, mesmo acima de 1000", async () => {
  const cad = await listarCadastrosCom(u.ctx);
  expect((await saldosDasContasCom(u.ctx, cad.contas, "2026-12-09"))[conta]).toBe(-120000);
});
