import { expect, test } from "vitest";
import { lanc } from "./ajuda";
import { saldoTerceiro } from "@/dominio/terceiros";

test("tênis 3x para a Mãe com um recebimento", () => {
  const parc = (n: number, venc: string) =>
    lanc({
      valor: 13_000,
      terceiroId: "mae",
      forma: "credito",
      vencimento: venc,
      parcela: { numero: n, total: 3, grupoId: "tenis" },
    });
  const l = [
    parc(1, "2026-12-10"),
    parc(2, "2027-01-10"),
    parc(3, "2027-02-10"),
    lanc({ tipo: "recebimento_terceiro", valor: 13_000, terceiroId: "mae", data: "2026-12-20" }),
    lanc({ valor: 77_000, terceiroId: "outro", vencimento: "2026-12-10" }),
  ];
  expect(saldoTerceiro("mae", l, "2027-01-31")).toEqual({ emAberto: 13_000, futuro: 13_000, recebido: 13_000 });
});

test("despesa sem vencimento usa a data", () => {
  const l = [lanc({ valor: 500, terceiroId: "t", forma: "pix", data: "2026-12-01" })];
  expect(saldoTerceiro("t", l, "2026-12-31")).toEqual({ emAberto: 500, futuro: 0, recebido: 0 });
  expect(saldoTerceiro("t", l, "2026-11-30")).toEqual({ emAberto: 0, futuro: 500, recebido: 0 });
});
