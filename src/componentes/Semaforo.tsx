import type { NivelSaude } from "@/dominio/indicadores";

export const COR_NIVEL: Record<NivelSaude, string> = { verde: "var(--ok)", amarelo: "var(--wa)", vermelho: "var(--bad)" };
export const ROTULO_NIVEL: Record<NivelSaude, string> = { verde: "Saudável", amarelo: "Cuidado", vermelho: "Atenção" };
export const TITULO_NIVEL: Record<NivelSaude, string> = {
  verde: "Mês no azul",
  amarelo: "Mês pede atenção",
  vermelho: "Mês no vermelho",
};

/** Status pulsante do semáforo de saúde. */
export function Semaforo({ nivel }: { nivel: NivelSaude }) {
  return (
    <span className="status" style={{ ["--c" as string]: COR_NIVEL[nivel] }}>
      <i />
      {ROTULO_NIVEL[nivel]}
    </span>
  );
}
