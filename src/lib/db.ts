import { mkdirSync } from "node:fs";
import { SCHEMA } from "./schema";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;

type Backend = { run: (text: string, params: unknown[]) => Promise<Row[]> };

const g = globalThis as unknown as { __recibosDb?: Promise<Backend> };

async function crear(): Promise<Backend> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  let run: Backend["run"];
  let exec: (sql: string) => Promise<void>;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 3 });
    run = async (t, p) => (await pool.query(t, p as any[])).rows;
    exec = async (s) => {
      await pool.query(s);
    };
  } else {
    if (process.env.VERCEL) throw new Error("Falta configurar DATABASE_URL (base de datos Postgres).");
    // Modo local sin configuración: base embebida en la carpeta .data
    const dir = process.env.PGLITE_DIR || "./.data/pg";
    mkdirSync(dir, { recursive: true });
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite(dir);
    await db.waitReady;
    run = async (t, p) => (await db.query(t, p as any[])).rows as Row[];
    exec = async (s) => {
      await db.exec(s);
    };
  }
  try {
    await exec(SCHEMA);
  } catch {
    await exec(SCHEMA); // reintento ante arranques simultáneos
  }
  return { run };
}

function backend(): Promise<Backend> {
  if (!g.__recibosDb) {
    g.__recibosDb = crear().catch((e) => {
      g.__recibosDb = undefined;
      throw e;
    });
  }
  return g.__recibosDb;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const b = await backend();
  return (await b.run(text, params)) as T[];
}

export async function q1<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const r = await q<T>(text, params);
  return r[0] ?? null;
}

export async function getSetting(key: string, def = ""): Promise<string> {
  const r = await q1<{ value: string }>("SELECT value FROM settings WHERE key=$1", [key]);
  return r?.value ?? def;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await q("INSERT INTO settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [key, value]);
}

export async function empresa(): Promise<{ razon: string; cuit: string; domicilio: string }> {
  const rows = await q<{ key: string; value: string }>("SELECT key,value FROM settings WHERE key IN ('razon_social','cuit','domicilio')");
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { razon: m.razon_social || "Antiplaga Norte SRL", cuit: m.cuit || "", domicilio: m.domicilio || "" };
}
