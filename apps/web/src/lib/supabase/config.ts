import { z } from "zod";

// Configuration publique de Supabase : l'URL du projet et la clé « anon » (ou clé publiable sb_publishable_…).
// Ces valeurs ne sont pas secrètes ; la RLS protège les données.
const supabaseConfigSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

export type SupabaseConfig = {
  url: string;
  anonKey: string;
};

export type SupabaseConfigResult =
  | { ok: true; config: SupabaseConfig }
  | { ok: false; missing: string[] };

export function parseSupabaseConfig(env: Record<string, string | undefined>): SupabaseConfigResult {
  const parsed = supabaseConfigSchema.safeParse(env);
  if (!parsed.success) {
    return { ok: false, missing: parsed.error.issues.map((issue) => issue.path.join(".")) };
  }
  return {
    ok: true,
    config: {
      url: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
      anonKey: parsed.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    },
  };
}

/** Lit la configuration ; une configuration absente est une erreur de déploiement, pas un cas métier. */
export function getSupabaseConfig(): SupabaseConfig {
  // Accès explicites : Next.js ne remplace que les références littérales aux variables NEXT_PUBLIC_*.
  const result = parseSupabaseConfig({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  if (!result.ok) {
    throw new Error(`Configuration Supabase invalide ou absente : ${result.missing.join(", ")}`);
  }
  return result.config;
}
