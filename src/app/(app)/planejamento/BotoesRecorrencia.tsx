"use client";

import { useTransition } from "react";
import { alternarRecorrencia, excluirRecorrencia } from "./acoes";

export function BotoesRecorrencia({ id, ativa, nome }: { id: string; ativa: boolean; nome: string }) {
  const [pendente, iniciar] = useTransition();
  return (
    <span className="botoes">
      <button type="button" className="chip" disabled={pendente} onClick={() => iniciar(() => alternarRecorrencia(id, !ativa))}>
        {ativa ? "Pausar" : "Ativar"}
      </button>
      <button
        type="button"
        className="chip"
        disabled={pendente}
        onClick={() => confirm(`Excluir a recorrência "${nome}"? O que já foi lançado fica.`) && iniciar(() => excluirRecorrencia(id))}
      >
        Excluir
      </button>
    </span>
  );
}
