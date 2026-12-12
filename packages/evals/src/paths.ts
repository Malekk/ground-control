import { fileURLToPath } from "node:url";

/** Dossier des jeux de données de référence. */
export const DATASETS_DIR = fileURLToPath(new URL("../datasets", import.meta.url));

/** Fichier de référence des scores, committé. */
export const BASELINE_FILE = fileURLToPath(new URL("../baseline.json", import.meta.url));
