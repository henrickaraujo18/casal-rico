import { expect, test } from "vitest";
import { destinoSeguro } from "@/lib/destino";

test("aceita caminhos internos", () => {
  expect(destinoSeguro("/extrato?mes=5")).toBe("/extrato?mes=5");
});
test("recusa redirecionamento aberto", () => {
  for (const v of ["//evil.com", "/\\evil.com/x", "/%5Cevil.com", "https://evil.com", "/\tevil", "", null, "painel"])
    expect(destinoSeguro(v), String(v)).toBe("/painel");
});
