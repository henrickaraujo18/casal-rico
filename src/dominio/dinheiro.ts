const FORMATO = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const INTEIRO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

/** Converte texto digitado no formato brasileiro em centavos. Retorna null se inválido ou ≤ 0. */
export function parseValor(texto: string): number | null {
  let t = texto.replace(/R\$/gi, "").replace(/\s/g, "");
  if (!t) return null;
  if (t.includes(",")) {
    t = t.replace(/\./g, "").replace(",", ".");
  } else if (/^\d+\.\d{1,2}$/.test(t)) {
    // ponto único seguido de 1–2 dígitos: decimal
  } else {
    t = t.replace(/\./g, "");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [inteiro, frac = ""] = t.split(".");
  const centavos = Number(inteiro) * 100 + Number(frac.padEnd(2, "0"));
  return centavos > 0 && Number.isSafeInteger(centavos) ? centavos : null;
}

export function formatBRL(centavos: number): string {
  return FORMATO.format(centavos / 100);
}

/** Formato curto para cartões: "R$ 19 mil" a partir de R$ 10.000. */
export function formatBRLCurto(centavos: number): string {
  const reais = centavos / 100;
  if (Math.abs(reais) >= 10000) return `R$ ${INTEIRO.format(Math.round(reais / 1000))} mil`;
  return FORMATO.format(reais);
}

/** Divide o total em n parcelas; os centavos que sobram vão para a 1ª. */
export function dividirParcelas(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  const resto = total - base * n;
  return Array.from({ length: n }, (_, i) => (i === 0 ? base + resto : base));
}
