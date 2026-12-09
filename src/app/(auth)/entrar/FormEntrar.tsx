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
        <input className="f" type="password" name="senha" autoComplete="current-password" required minLength={8} />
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
      <button className="btn sec full" name="modo" value="criar" disabled={pendente} style={{ marginTop: 8 }}>
        Criar conta com este e-mail e senha
      </button>
      <p className="note">Senha com pelo menos 8 caracteres. Convidado pelo cônjuge? Crie a conta com o e-mail do convite.</p>
    </form>
  );
}
