"use client";

import { useEffect, useRef, useState } from "react";

export type PontoGrafico = { rotulo: string; entrou: number; saiu: number };

/** Entrou × saiu com curvas suaves e área da sobra (porta o drawArea do protótipo). */
export function GraficoEntradasSaidas({ serie }: { serie: PontoGrafico[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tam, setTam] = useState({ W: 600, H: 220 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setTam({ W: el.clientWidth || 600, H: el.clientHeight || 220 });
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { W, H } = tam;
  const D = serie;
  const pl = 8, pr = 8, pt = 14, pb = 26;
  const mx = Math.max(1, ...D.map((d) => Math.max(d.entrou, d.saiu))) * 1.08;
  const X = (i: number) => pl + (D.length > 1 ? i / (D.length - 1) : 0.5) * (W - pl - pr);
  const Y = (v: number) => pt + (1 - v / mx) * (H - pt - pb);
  const caminho = (k: "entrou" | "saiu") =>
    D.map((d, i) => {
      const x = X(i), y = Y(d[k]);
      if (!i) return `M${x},${y}`;
      const px = X(i - 1), py = Y(D[i - 1][k]), cx = (px + x) / 2;
      return `C${cx},${py} ${cx},${y} ${x},${y}`;
    }).join("");
  const rP = caminho("entrou");
  const gP = caminho("saiu");
  const volta = D.slice().reverse().map((d, j) => `${X(D.length - 1 - j)},${Y(d.saiu)}`).join(" L");

  return (
    <div className="fig" ref={ref}>
      <svg role="img" aria-label="Entrou e saiu nos últimos meses">
        <defs>
          <linearGradient id="ga" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#14b8a6" stopOpacity=".35" />
            <stop offset="1" stopColor="#14b8a6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pl} x2={W - pr} y1={pt + f * (H - pt - pb)} y2={pt + f * (H - pt - pb)} stroke="var(--line)" />
        ))}
        {D.length > 1 && (
          <>
            <path className="ar" d={`${rP} L${volta} Z`} fill="url(#ga)" />
            <path className="ln" pathLength={1} d={rP} stroke="#14b8a6" />
            <path className="ln" pathLength={1} d={gP} stroke="#ff6b5a" style={{ animationDelay: ".4s" }} />
          </>
        )}
        {D.map((d, i) => (
          <g key={i}>
            <circle cx={X(i)} cy={Y(d.saiu)} r={i === D.length - 1 ? 5 : 3} fill="#ff6b5a" />
            <text x={X(i)} y={H - 6} textAnchor={i ? (i === D.length - 1 ? "end" : "middle") : "start"}>
              {d.rotulo}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
