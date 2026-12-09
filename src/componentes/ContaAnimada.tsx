"use client";

import { useEffect, useRef } from "react";
import { formatBRL, formatBRLCurto } from "@/dominio/dinheiro";
import { menosMovimento } from "./movimento";

/** Valor que conta de 0 até o alvo em 1,1 s (easing cúbico); direto com movimento reduzido. */
export function ContaAnimada({
  centavos,
  formato = "brl",
  className,
  style,
}: {
  centavos: number;
  formato?: "brl" | "curto";
  className?: string;
  style?: React.CSSProperties;
}) {
  const fmt = formato === "curto" ? formatBRLCurto : formatBRL;
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || menosMovimento()) return;
    const t0 = performance.now();
    let id = 0;
    const passo = (t: number) => {
      const p = Math.min((t - t0) / 1100, 1);
      const e = 1 - (1 - p) ** 3;
      el.textContent = fmt(Math.round(centavos * e));
      if (p < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [centavos, fmt]);
  return (
    <span ref={ref} className={className} style={style}>
      {fmt(centavos)}
    </span>
  );
}
