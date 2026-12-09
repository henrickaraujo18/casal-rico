// Acesso direto ao D1 local que o `next dev` dos testes usa (mesma pasta de persistência).
// `admin` imita a pequena parte da API do supabase-js que os testes usavam, sobre SQL.
import { getPlatformProxy } from "wrangler";

export const PASTA_E2E = ".wrangler/e2e";

let proxy: ReturnType<typeof getPlatformProxy<CloudflareEnv>> | null = null;
export async function db(): Promise<D1Database> {
  proxy ??= getPlatformProxy<CloudflareEnv>({ persist: { path: `${PASTA_E2E}/v3` } });
  return (await proxy).env.DB;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- só nos testes, como o supabase-js
type Linha = Record<string, any>;
type Res<T> = { data: T; error: null };
const limpar = (v: unknown) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : (v as string | number | null));
const colunas = (sel: string) => (sel === "*" ? "*" : sel.split(",").map((s) => s.trim()).join(", "));

class Consulta<T = Linha[]> implements PromiseLike<Res<T>> {
  private filtros: [string, unknown][] = [];
  private ordem: string | null = null;
  private unico = false;
  private cols = "*";
  constructor(private tabela: string, private modo: "select" | "insert" | "delete", private linhas: Linha[] = []) {}
  select(c = "*") {
    this.cols = colunas(c);
    if (this.modo === "delete") this.modo = "select";
    return this;
  }
  eq(col: string, v: unknown) {
    this.filtros.push([col, v]);
    return this;
  }
  order(col: string) {
    this.ordem = col;
    return this;
  }
  single() {
    this.unico = true;
    return this as unknown as Consulta<Linha>;
  }
  private async rodar(): Promise<Res<T>> {
    const banco = await db();
    if (this.modo === "insert") {
      const ids: string[] = [];
      await banco.batch(
        this.linhas.map((l) => {
          const r: Linha = { id: crypto.randomUUID(), ...l };
          ids.push(r.id as string);
          const ks = Object.keys(r);
          return banco.prepare(`insert into ${this.tabela} (${ks.join(", ")}) values (${ks.map(() => "?").join(", ")})`).bind(...ks.map((k) => limpar(r[k])));
        }),
      );
      const out = await Promise.all(ids.map((id) => banco.prepare(`select ${this.cols} from ${this.tabela} where id = ?`).bind(id).first<Linha>()));
      return { data: (this.unico ? out[0] : out) as T, error: null };
    }
    const where = this.filtros.length ? ` where ${this.filtros.map(([c]) => `${c} = ?`).join(" and ")}` : "";
    const vals = this.filtros.map(([, v]) => limpar(v));
    if (this.modo === "delete") {
      await banco.prepare(`delete from ${this.tabela}${where}`).bind(...vals).run();
      return { data: null as T, error: null };
    }
    const r = (await banco.prepare(`select ${this.cols} from ${this.tabela}${where}${this.ordem ? ` order by ${this.ordem}` : ""}`).bind(...vals).all<Linha>()).results;
    return { data: (this.unico ? r[0] : r) as T, error: null };
  }
  then<A, B>(ok?: ((v: Res<T>) => A | PromiseLike<A>) | null, erro?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.rodar().then(ok, erro);
  }
}

export const admin = {
  from: (tabela: string) => ({
    insert: (l: Linha | Linha[]) => new Consulta(tabela, "insert", Array.isArray(l) ? l : [l]),
    select: (c = "*") => new Consulta(tabela, "select").select(c),
    delete: () => new Consulta(tabela, "delete"),
  }),
  /** Fatura do cartão que fecha na data; cria se ainda não existir. */
  async rpc(_nome: "obter_ou_criar_fatura", p: { cartao: string; fechamento: string; vencimento: string }) {
    const banco = await db();
    const casa = (await banco.prepare("select casa_id from cartoes where id = ?").bind(p.cartao).first<{ casa_id: string }>())!.casa_id;
    await banco.prepare("insert into faturas (id, casa_id, cartao_id, fechamento, vencimento) values (?, ?, ?, ?, ?) on conflict (cartao_id, fechamento) do nothing")
      .bind(crypto.randomUUID(), casa, p.cartao, p.fechamento, p.vencimento).run();
    const f = await banco.prepare("select id from faturas where cartao_id = ? and fechamento = ?").bind(p.cartao, p.fechamento).first<{ id: string }>();
    return { data: f!.id, error: null };
  },
};
