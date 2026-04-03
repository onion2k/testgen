export function toAbsoluteUrl(input: string, baseUrl: string): string {
  return new URL(input, baseUrl).toString();
}

export function normalizePath(input: string, baseUrl: string): string {
  const url = new URL(input, baseUrl);
  const normalizedPath = url.pathname.replace(/\/+$/, "") || "/";
  return normalizedPath + url.search;
}

export function isSameOrigin(candidate: string, baseUrl: string): boolean {
  return new URL(candidate, baseUrl).origin === new URL(baseUrl).origin;
}

export function shouldVisitPath(pathname: string, excludePaths: string[] = []): boolean {
  return !excludePaths.some((excluded) => pathname.startsWith(excluded));
}
