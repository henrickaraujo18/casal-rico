/** Barra de progresso (.meter); tom alerta = 80%+, estourou = acima do limite. */
export function Barra({
  fracao,
  tom = "normal",
  atraso = 0,
}: {
  fracao: number;
  tom?: "normal" | "alerta" | "estourou";
  atraso?: number;
}) {
  const largura = Math.max(0, Math.min(1, Number.isFinite(fracao) ? fracao : 0)) * 100;
  const cls = tom === "estourou" ? "x" : tom === "alerta" ? "w" : undefined;
  return (
    <div className="meter">
      <i className={cls} style={{ width: `${largura}%`, animationDelay: atraso ? `${atraso}ms` : undefined }} />
    </div>
  );
}
