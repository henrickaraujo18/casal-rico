/** Minilinha de 6 meses (porta o spark do protótipo). */
export function Sparkline({ valores, cor }: { valores: number[]; cor: string }) {
  const v = valores.map((x) => (Number.isFinite(x) ? x : 0));
  const mx = Math.max(...v);
  const mn = Math.min(...v);
  const sp = mx - mn || 1;
  const pontos = v
    .map((x, i) => `${v.length > 1 ? (i / (v.length - 1)) * 100 : 50},${28 - ((x - mn) / sp) * 26}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline className="spark" points={pontos} stroke={cor} />
    </svg>
  );
}
