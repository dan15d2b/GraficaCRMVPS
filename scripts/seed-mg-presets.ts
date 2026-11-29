import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createClient } from "@supabase/supabase-js";

import { MG_CATALOGO_PRESETS_ROWS } from "../lib/metrikgraf/presets/catalogData";

function loadEnvFile(filename: string): void {
  const envPath = resolve(process.cwd(), filename);
  if (!existsSync(envPath)) return;

  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;

    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

export async function seedMgPresets(): Promise<{ total: number }> {
  loadEnvFile(".env.local");
  loadEnvFile(".env");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY sao obrigatorias para executar scripts/seed-mg-presets.ts.",
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const batchSize = 100;
  for (let i = 0; i < MG_CATALOGO_PRESETS_ROWS.length; i += batchSize) {
    const batch = MG_CATALOGO_PRESETS_ROWS.slice(i, i + batchSize);
    const { error } = await supabase
      .from("mg_catalogo_presets")
      .upsert(batch, { onConflict: "codigo" });

    if (error) {
      throw new Error(
        `Falha ao upsertar lote ${i / batchSize + 1} em mg_catalogo_presets: ${error.message}`,
      );
    }
  }

  return { total: MG_CATALOGO_PRESETS_ROWS.length };
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replaceAll("\\", "/").endsWith("scripts/seed-mg-presets.ts");

if (isDirectExecution) {
  seedMgPresets()
    .then(({ total }) => {
      console.info(`[seed-mg-presets] ${total} presets sincronizados em public.mg_catalogo_presets.`);
      process.exit(0);
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[seed-mg-presets] ERRO: ${msg}`);
      process.exit(1);
    });
}
