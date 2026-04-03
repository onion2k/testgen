export function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function ensureIdentifierPrefix(value: string): string {
  if (!value) {
    return "generated";
  }
  return /^[0-9]/.test(value) ? `n${value}` : value;
}

export function toPascalCase(value: string): string {
  const pascal = value
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join("");
  return ensureIdentifierPrefix(pascal);
}

export function toCamelCase(value: string): string {
  const pascal = toPascalCase(value);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

export function pageClassName(pageName: string): string {
  return `${toPascalCase(pageName)}Page`;
}
