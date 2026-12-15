import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Todas as telas mostram dados do usuário logado: renderização dinâmica clássica,
// sem Cache Components (nada aqui é pré-renderizável).
const nextConfig: NextConfig = { devIndicators: false };

// Em `next dev`, o D1 é o local do wrangler (os testes e2e apontam D1_LOCAL para o banco deles).
if (process.env.NODE_ENV !== "production") {
  initOpenNextCloudflareForDev({ persist: { path: process.env.D1_LOCAL ?? ".wrangler/state/v3" }, remoteBindings: false });
}

export default nextConfig;
