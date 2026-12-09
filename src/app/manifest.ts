import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Finanças do Casal",
    short_name: "Finanças",
    description: "Gastos, faturas e saúde financeira do casal, lançados na hora.",
    lang: "pt-BR",
    start_url: "/lancar",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#eaf4f1",
    theme_color: "#14b8a6",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
