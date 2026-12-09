import { NextResponse, type NextRequest } from "next/server";
import { clienteServidor } from "@/lib/supabase/servidor";

/** Retorno do link mágico: troca o código pela sessão e segue para a página pedida. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const codigo = url.searchParams.get("code");
  const voltaBruta = url.searchParams.get("volta") ?? "/painel";
  const volta = voltaBruta.startsWith("/") && !voltaBruta.startsWith("//") ? voltaBruta : "/painel";
  if (codigo) {
    const sb = await clienteServidor();
    const { error } = await sb.auth.exchangeCodeForSession(codigo);
    if (!error) return NextResponse.redirect(new URL(volta, url.origin));
  }
  return NextResponse.redirect(new URL("/entrar?erro=link", url.origin));
}
