import { expect, test } from "vitest";
import { diaMesCurto } from "@/dominio/datas";
import { contaPadrao } from "@/dados/lancamentos";
import type { Conta } from "@/dominio/tipos";

const conta = (p: Partial<Conta>): Conta => ({
  id: "x", nome: "x", tipo: "corrente", donoMembroId: null, saldoInicial: 0, principal: false, ...p,
});

test("diaMesCurto", () => {
  expect(diaMesCurto("2027-01-10")).toBe("10/jan");
  expect(diaMesCurto("2026-03-05")).toBe("05/mar");
});

test("contaPadrao: Pix e débito na principal do membro; dinheiro na Carteira", () => {
  const contas = [
    conta({ id: "cart-ana", nome: "Carteira", tipo: "dinheiro", donoMembroId: "ana" }),
    conta({ id: "cart-beto", nome: "Carteira", tipo: "dinheiro", donoMembroId: "beto" }),
    conta({ id: "nu-ana", donoMembroId: "ana", principal: true }),
    conta({ id: "conjunta", principal: true }),
    conta({ id: "inter-beto", donoMembroId: "beto" }),
  ];
  expect(contaPadrao("pix", "ana", contas)).toBe("nu-ana");
  expect(contaPadrao("debito", "beto", contas)).toBe("conjunta");
  expect(contaPadrao("dinheiro", "beto", contas)).toBe("cart-beto");
  expect(contaPadrao("pix", "beto", [contas[1], contas[4]])).toBe("inter-beto");
});
