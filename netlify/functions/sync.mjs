import sync from "../../api/sync.js";

export const config = { path: "/api/sync" };

// Adapt the shared sync handler to Netlify's Web Request and Response API.
export default async function handler(request) {
  const headers = new Headers({ "Content-Type": "application/json" });
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    getHeader(name) {
      return name.toLowerCase() === "set-cookie"
        ? headers.getSetCookie()
        : headers.get(name);
    },
    setHeader(name, value) {
      headers.delete(name);
      for (const entry of [value].flat()) headers.append(name, entry);
    },
    json(data) {
      this.response = new Response(JSON.stringify(data), {
        status: this.statusCode,
        headers,
      });
      return this.response;
    },
  };
  const req = {
    method: request.method,
    headers: Object.fromEntries(request.headers),
    socket: { encrypted: new URL(request.url).protocol === "https:" },
    body:
      request.method === "POST" ? await request.json().catch(() => null) : null,
  };
  await sync(req, res);
  return res.response;
}
