export function parseSitemapUrls(xml: string): string[] {
  const matches = xml.matchAll(/<loc>(.*?)<\/loc>/g);
  return [...matches].map((match) => match[1]?.trim()).filter(Boolean) as string[];
}
