import type { CSSProperties } from "react";
import { diaMesCurto } from "@/dominio/datas";
import { formatBRL } from "@/dominio/dinheiro";

/** Cartão com gradiente da cor do banco, reflexo animado e inclinação no hover (CSS .cc). */
export function CartaoVisual(p: { nome: string; cor: string; dono: string; valor: number; fechamento: string; vencimento: string }) {
  return (
    <div className="cc" style={{ "--k": p.cor } as CSSProperties}>
      <div className="r1">
        <span>{p.nome}</span>
        <span className="chipc" aria-hidden />
      </div>
      <div>
        <div style={{ fontSize: 12, opacity: 0.85 }}>Fatura aberta</div>
        <b>{formatBRL(p.valor)}</b>
      </div>
      <div className="r3">
        <span>{p.dono}</span>
        <span>
          fecha {diaMesCurto(p.fechamento)} · vence {diaMesCurto(p.vencimento)}
        </span>
      </div>
    </div>
  );
}
