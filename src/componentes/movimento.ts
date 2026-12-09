/** true se o sistema pede menos movimento (ou se não há matchMedia, como no servidor). */
export function menosMovimento(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
