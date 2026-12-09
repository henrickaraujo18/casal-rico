"use client";

import { useActionState } from "react";
import { acaoAceitarConvite, acaoCriarCasa } from "./acoes";

function Erro({ texto }: { texto?: string }) {
  return texto ? (
    <p className="aviso erro" role="alert">
      {texto}
    </p>
  ) : null;
}

export function FormCriarCasa() {
  const [estado, acao, pendente] = useActionState(acaoCriarCasa, {});
  return (
    <form action={acao}>
      <label>
        Nome da casa
        <input className="f" name="nomeCasa" placeholder="Ex.: Casa Silva" required />
      </label>
      <label>
        Seu nome
        <input className="f" name="nomeMembro" placeholder="Como quer aparecer" required />
      </label>
      <Erro texto={estado.erro} />
      <button className="btn full" disabled={pendente}>
        Criar casa
      </button>
    </form>
  );
}

export function FormAceitarConvite({ token }: { token: string }) {
  const [estado, acao, pendente] = useActionState(acaoAceitarConvite, {});
  return (
    <form action={acao}>
      <input type="hidden" name="token" value={token} />
      <label>
        Seu nome
        <input className="f" name="nomeMembro" required />
      </label>
      <Erro texto={estado.erro} />
      <button className="btn full" disabled={pendente}>
        Entrar na casa
      </button>
    </form>
  );
}
