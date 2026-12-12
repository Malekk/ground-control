/**
 * Correspondance de globs maison (D-012), limitée à :
 * - `*` : n'importe quels caractères sauf `/` ;
 * - `**` : n'importe quel nombre de segments, zéro compris.
 * Les chemins sont relatifs à la racine du dépôt, séparés par `/`.
 */
export const globToRegExp = (pattern: string): RegExp => {
  let source = "";
  let index = 0;
  while (index < pattern.length) {
    if (pattern.startsWith("**/", index)) {
      source += "(?:.*/)?";
      index += 3;
    } else if (pattern.startsWith("/**", index) && index + 3 === pattern.length) {
      source += "(?:/.*)?";
      index += 3;
    } else if (pattern.startsWith("**", index)) {
      source += ".*";
      index += 2;
    } else if (pattern[index] === "*") {
      source += "[^/]*";
      index += 1;
    } else {
      source += escapeRegExp(pattern[index] ?? "");
      index += 1;
    }
  }
  return new RegExp(`^${source}$`);
};

export const matchesGlob = (pattern: string, path: string): boolean =>
  globToRegExp(pattern).test(normalizePath(path));

/** Chemins modifiés qui correspondent à au moins un motif. */
export const findMatchingPaths = (
  patterns: readonly string[],
  paths: readonly string[],
): string[] => {
  const regexps = patterns.map(globToRegExp);
  return paths.filter((path) => regexps.some((regexp) => regexp.test(normalizePath(path))));
};

const normalizePath = (path: string): string => path.replace(/^\.\//, "").replace(/^\/+/, "");

const escapeRegExp = (char: string): string => char.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
