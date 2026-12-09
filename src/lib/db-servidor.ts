import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** O D1 do Worker (em `next dev`, o D1 local do wrangler). */
export async function bancoDoServidor(): Promise<D1Database> {
  return (await getCloudflareContext({ async: true })).env.DB;
}
