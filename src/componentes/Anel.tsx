"use client";

import { useEffect, useRef } from "react";
import { menosMovimento } from "./movimento";

/** Anel de progresso (porta o ringSvg do protótipo). O arco se desenha ao montar. */
export function Anel({
  fracao,
  cor,
  tamanho = 160,
  raio = 62,
  espessura = 14,
}: {
  fracao: number;
  cor: string;
  tamanho?: number;
  raio?: number;
  espessura?: number;
}) {
  const C = 2 * Math.PI * raio;
  const off = C * (1 - Math.max(0, Math.min(1, fracao)));
  const ref = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (menosMovimento()) {
      el.style.strokeDashoffset = String(off);
      return;
    }
    const id = requestAnimationFrame(() => requestAnimationFrame(() => (el.style.strokeDashoffset = String(off))));
    return () => cancelAnimationFrame(id);
  }, [off]);
  const m = tamanho / 2;
  return (
    <svg viewBox={`0 0 ${tamanho} ${tamanho}`} aria-hidden="true">
      <circle cx={m} cy={m} r={raio} fill="none" stroke="var(--gl2)" strokeWidth={espessura} />
      <circle
        ref={ref}
        className="arc"
        cx={m}
        cy={m}
        r={raio}
        fill="none"
        stroke={cor}
        strokeWidth={espessura}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C}
        data-off={off}
      />
    </svg>
  );
}
