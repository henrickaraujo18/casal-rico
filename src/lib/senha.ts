// Senhas com PBKDF2-SHA256 (WebCrypto, roda no Worker). 100 mil iterações é o máximo do Workers.
const ITERACOES = 100_000;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const deHex = (s: string) => new Uint8Array(s.match(/../g)!.map((x) => parseInt(x, 16)));

async function derivar(senha: string, sal: Uint8Array, iteracoes: number): Promise<string> {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal as BufferSource, iterations: iteracoes }, chave, 256);
  return hex(bits);
}

/** "pbkdf2$<iterações>$<sal>$<hash>" */
export async function gerarHashSenha(senha: string): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERACOES}$${hex(sal)}$${await derivar(senha, sal, ITERACOES)}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const [alg, it, sal, hash] = guardado.split("$");
  if (alg !== "pbkdf2" || !sal || !hash) return false;
  const calc = await derivar(senha, deHex(sal), Number(it));
  // comparação em tempo constante
  let dif = calc.length ^ hash.length;
  for (let i = 0; i < Math.min(calc.length, hash.length); i++) dif |= calc.charCodeAt(i) ^ hash.charCodeAt(i);
  return dif === 0;
}

export async function sha256(texto: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
}

export function tokenAleatorio(bytes = 32): string {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}
