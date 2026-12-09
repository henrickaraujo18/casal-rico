"use client";

import { useActionState } from "react";
import { acaoEntrar, type EstadoEntrar } from "./acoes";

export function FormEntrar({ volta }: { volta: string }) {
  const [estado, acao, pendente] = useActionState<EstadoEntrar, FormData>(acaoEntrar, {});
  return (
    <form action={acao}>
      <input type="hidden" name="volta" value={volta} />
      <label>
        E-mail
        <input className="f" type="email" name="email" autoComplete="email" defaultValue={estado.email} key={estado.email} required />
      </label>
      <label>
        Senha
        <input className="f" type="password" name="senha" autoComplete="current-password" />
      </label>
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
      <button className="btn full" name="modo" value="entrar" disabled={pendente}>
        Entrar
      </button>
      <div className="linha-botoes">
        <button className="btn sec" name="modo" value="link" formNoValidate={false} disabled={pendente}>
          Link por e-mail
        </button>
        <button className="btn sec" name="modo" value="criar" disabled={pendente}>
          Criar conta
        </button>
      </div>
    </form>
  );
}
