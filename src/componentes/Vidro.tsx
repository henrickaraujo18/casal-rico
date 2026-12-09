/** Painel de vidro na grade de 12 colunas (s4…s12). */
export function Vidro({
  span,
  titulo,
  sub,
  children,
  style,
  className,
}: {
  span?: 4 | 5 | 6 | 7 | 8 | 12;
  titulo?: React.ReactNode;
  sub?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  return (
    <section className={["gl", span ? `s${span}` : "", className ?? ""].join(" ").trim()} style={style}>
      {titulo && (
        <h2>
          {titulo} {sub && <small>{sub}</small>}
        </h2>
      )}
      {children}
    </section>
  );
}
