import tailwind from "@tailwindcss/vite";
import { loadEnv } from "vite";
export default ({ mode }) => ({
  envPrefix: [
    "VITE_",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ],
  build: {
    rollupOptions: {
      onwarn(warning, forward) {
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") forward(warning);
      },
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/three/") ||
            id.includes("node_modules/gsap/")
          )
            return "scene";
          if (id.includes("node_modules/@supabase/")) return "supabase";
          if (id.includes("node_modules/recharts/")) return "charts";
        },
      },
    },
  },
  plugins: [
    tailwind(),
    {
      name: "local-sync",
      configureServer(server) {
        Object.assign(
          process.env,
          loadEnv(mode, process.cwd(), "GITHUB_TOKEN"),
          loadEnv(mode, process.cwd(), "VITE_"),
          loadEnv(mode, process.cwd(), "NEXT_PUBLIC_SUPABASE_"),
        );
        server.middlewares.use("/api/sync", async (req, res, next) => {
          try {
            let body = "";
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 1024) return res.writeHead(413).end();
            }
            req.body = JSON.parse(body || "{}");
            res.status = (n) => {
              res.statusCode = n;
              return res;
            };
            res.json = (data) => {
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(data));
            };
            await (await import("./api/sync.js")).default(req, res);
          } catch {
            res.writeHead(400).end();
          }
        });
      },
    },
  ],
});
