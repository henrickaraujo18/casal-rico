"use client";

import { useActionState, useState } from "react";

type Estado = { erro?: string; ok?: string; url?: string };

/** Formulário ligado a uma Server Action com mensagem de erro/sucesso. */
export function FormAcao({
  acao,
  children,
  botao,
  className,
}: {
  acao: (e: Estado, f: FormData) => Promise<Estado>;
  children: React.ReactNode;
  botao: string;
  className?: string;
}) {
  const [estado, enviar, pendente] = useActionState(acao, {});
  const [copiado, setCopiado] = useState(false);
  return (
    <form action={enviar} className={className ?? "form-inline"}>
      {children}
      <button className="btn" disabled={pendente}>
        {pendente ? "Salvando…" : botao}
      </button>
      {estado.erro && (
        <p className="aviso erro" role="alert">
          {estado.erro}
        </p>
      )}
      {estado.ok && (
        <p className="aviso ok" role="status">
          {estado.ok}
        </p>
      )}
      {estado.url && (
        <div className="copiar">
          <input className="f" readOnly value={estado.url} aria-label="Link do convite" />
          <button
            type="button"
            className="btn sec"
            onClick={() => navigator.clipboard?.writeText(estado.url!).then(() => setCopiado(true))}
          >
            {copiado ? "Copiado" : "Copiar"}
          </button>
        </div>
      )}
    </form>
  );
}
