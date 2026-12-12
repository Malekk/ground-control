import { z } from "zod";

export const CONNECTION_PROVIDERS = [
  "github",
  "vercel",
  "anthropic",
  "openai",
  "deepseek",
] as const;
export type ConnectionProvider = (typeof CONNECTION_PROVIDERS)[number];

export const providerLabels: Record<ConnectionProvider, string> = {
  github: "GitHub",
  vercel: "Vercel",
  anthropic: "Anthropic",
  openai: "OpenAI",
  deepseek: "DeepSeek",
};

// Formats attendus, pour détecter une erreur de copier-coller avant d'écrire dans le coffre.
const secretFormats: Record<ConnectionProvider, RegExp> = {
  github: /^(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})$/,
  vercel: /^[A-Za-z0-9_-]{20,}$/,
  anthropic: /^sk-ant-[A-Za-z0-9_-]{20,}$/,
  openai: /^sk-[A-Za-z0-9_-]{20,}$/,
  deepseek: /^sk-[A-Za-z0-9]{20,}$/,
};

export const addConnectionSchema = z
  .object({
    provider: z.enum(CONNECTION_PROVIDERS),
    label: z
      .string()
      .trim()
      .max(60)
      .transform((value) => (value === "" ? null : value)),
    secret: z.string().trim().min(1),
  })
  .refine((input) => secretFormats[input.provider].test(input.secret), {
    // Message fixe : la valeur saisie n'est jamais recopiée.
    message: "format de clé inattendu pour ce fournisseur",
    path: ["secret"],
  });

export type AddConnectionInput = z.output<typeof addConnectionSchema>;
