import { analisarFaturaCom } from "@/dados/importacao";
import { obterSessao } from "@/dados/sessao";
import { clienteServidor } from "@/lib/supabase/servidor";

const LIMITE = 2 * 1024 * 1024;

/** Extratos de banco brasileiros às vezes vêm em Latin-1; UTF-8 primeiro, senão windows-1252. */
function decodificar(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

/** Lê e classifica a fatura enviada. Não guarda o arquivo nem grava lançamentos. */
export async function POST(request: Request) {
  if (!(await obterSessao())) return Response.json({ erro: "Entre de novo para importar." }, { status: 401 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ erro: "Envio inválido." }, { status: 400 });
  }
  const cartaoId = String(form.get("cartaoId") ?? "");
  const arquivo = form.get("arquivo");
  if (!cartaoId) return Response.json({ erro: "Escolha o cartão." }, { status: 400 });
  if (!(arquivo instanceof File) || !arquivo.size) return Response.json({ erro: "Escolha o arquivo da fatura." }, { status: 400 });
  if (arquivo.size > LIMITE) return Response.json({ erro: "Arquivo grande demais (máx. 2 MB)." }, { status: 413 });
  try {
    const conteudo = arquivo.name.toLowerCase().endsWith(".pdf") ? "" : decodificar(await arquivo.arrayBuffer());
    const analise = await analisarFaturaCom(await clienteServidor(), { cartaoId, nomeArquivo: arquivo.name, conteudo });
    return Response.json(analise);
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não foi possível ler a fatura." }, { status: 422 });
  }
}
