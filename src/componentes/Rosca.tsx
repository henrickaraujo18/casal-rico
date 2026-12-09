export type Fatia = { rotulo: string; valor: number; cor: string };

/** Rosca por categoria (porta a rosca do painel do protótipo). */
export function Rosca({ fatias, centro, rotuloCentro = "Total" }: { fatias: Fatia[]; centro: React.ReactNode; rotuloCentro?: string }) {
  const total = fatias.reduce((s, f) => s + f.valor, 0) || 1;
  const C = 2 * Math.PI * 70;
  const comprimentos = fatias.map((f) => (f.valor / total) * C);
  const inicios = comprimentos.map((_, i) => comprimentos.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <div className="dc">
      <svg viewBox="0 0 200 200" role="img" aria-label="Gastos por categoria">
        <circle cx="100" cy="100" r="70" fill="none" stroke="var(--gl2)" strokeWidth="22" />
        {fatias.map((f, i) => {
          const len = comprimentos[i];
          return (
            <circle
              key={f.rotulo}
              className="sl"
              cx="100"
              cy="100"
              r="70"
              stroke={f.cor}
              strokeDasharray={`${Math.max(len - 2, 0)} ${C}`}
              strokeDashoffset={-inicios[i]}
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <title>{f.rotulo}</title>
            </circle>
          );
        })}
      </svg>
      <div className="c">
        <span>{rotuloCentro}</span>
        <b>{centro}</b>
      </div>
    </div>
  );
}
