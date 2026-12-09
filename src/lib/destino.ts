/** Caminho interno para onde voltar depois de entrar; qualquer outra coisa vira /painel (evita redirecionamento aberto). */
export function destinoSeguro(volta: unknown): string {
  const v = typeof volta === "string" ? volta : "";
  if (!v.startsWith("/") || v.startsWith("//") || /[\\\u0000-\u001f]/.test(v) || /%5c/i.test(v)) return "/painel";
  try {
    const base = "https://app.invalid";
    const u = new URL(v, base);
    return u.origin === base ? u.pathname + u.search + u.hash : "/painel";
  } catch {
    return "/painel";
  }
}
