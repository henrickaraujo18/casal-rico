import { expect, test } from "vitest";
import { lanc } from "./ajuda";
import { ajusteParaConferir, saldoConta } from "@/dominio/contas";

const ATE = "2026-12-31";

test("receita soma, pix e débito subtraem", () => {
  const l = [
    lanc({ tipo: "receita", valor: 50_000, contaDestinoId: "c1", forma: null }),
    lanc({ valor: 20_000, forma: "pix", contaId: "c1" }),
    lanc({ valor: 10_000, forma: "debito", contaId: "c1" }),
    lanc({ valor: 7_000, forma: "pix", contaId: "outra" }),
  ];
  expect(saldoConta("c1", 100_000, l, ATE)).toBe(120_000);
});

test("receita gravada só com contaId também soma", () => {
  expect(saldoConta("c1", 0, [lanc({ tipo: "receita", valor: 500, contaId: "c1" })], ATE)).toBe(500);
});

test("despesa no crédito não altera a conta", () => {
  expect(saldoConta("c1", 0, [lanc({ valor: 9_000, forma: "credito", contaId: "c1", cartaoId: "nu" })], ATE)).toBe(0);
});

test("pagamento de fatura tira da conta; transferência entre contas move o valor", () => {
  const pag = lanc({ tipo: "transferencia", valor: 30_000, contaId: "c1", cartaoId: "nu", forma: null, categoria: null });
  expect(saldoConta("c1", 0, [pag], ATE)).toBe(-30_000);
  const tr = lanc({ tipo: "transferencia", valor: 4_000, contaId: "c1", contaDestinoId: "c2", forma: null });
  expect(saldoConta("c2", 0, [tr], ATE)).toBe(4_000);
});

test("ajuste entra com sinal", () => {
  expect(saldoConta("c1", 0, [lanc({ tipo: "ajuste", valor: -5_000, contaId: "c1" })], ATE)).toBe(-5_000);
});

test("recebimento de terceiro entra na conta de destino", () => {
  const r = lanc({ tipo: "recebimento_terceiro", valor: 13_000, contaDestinoId: "c1", terceiroId: "mae" });
  expect(saldoConta("c1", 0, [r], ATE)).toBe(13_000);
});

test("lançamento depois de ate é ignorado", () => {
  expect(saldoConta("c1", 0, [lanc({ data: "2027-01-01", contaId: "c1" })], ATE)).toBe(0);
});

test("ajusteParaConferir", () => {
  expect(ajusteParaConferir(120_000, 118_000)).toBe(-2_000);
  expect(ajusteParaConferir(5, 5)).toBeNull();
});
