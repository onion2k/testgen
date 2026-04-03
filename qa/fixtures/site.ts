import http from "node:http";

export interface FixtureSite {
  baseUrl: string;
  close(): Promise<void>;
}

export async function startFixtureSite(): Promise<FixtureSite> {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");

    if (url.pathname === "/sitemap.xml") {
      response.setHeader("content-type", "application/xml");
      response.end(`<?xml version="1.0" encoding="UTF-8"?>
        <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
          <url><loc>http://127.0.0.1/pricing</loc></url>
        </urlset>`);
      return;
    }

    if (url.pathname === "/pricing") {
      response.end(`<!doctype html>
        <html>
          <head><title>Pricing</title></head>
          <body>
            <nav><a href="/">Home</a></nav>
            <h1>Pricing</h1>
            <button>Start trial</button>
          </body>
        </html>`);
      return;
    }

    response.end(`<!doctype html>
      <html>
        <head><title>Home</title></head>
        <body>
          <nav><a href="/pricing">Pricing</a></nav>
          <h1>Home</h1>
          <form action="/search" method="get">
            <label for="email">Email</label>
            <input id="email" name="email" type="email" placeholder="you@example.com" />
            <button type="submit">Search</button>
          </form>
        </body>
      </html>`);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Could not determine test server address.");
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: async () => {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    },
  };
}
