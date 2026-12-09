import { getPlatformProxy } from "wrangler";
import { PASTA } from "./preparar";

let env: Promise<{ env: CloudflareEnv; dispose: () => Promise<void> }> | null = null;

/** O mesmo D1 local que o globalSetup preparou (miniflare, SQLite de verdade). */
export async function banco(): Promise<D1Database> {
  env ??= getPlatformProxy<CloudflareEnv>({ persist: { path: `${PASTA}/v3` } });
  return (await env).env.DB;
}
