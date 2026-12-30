import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { handleLivekitToken } from "./server/livekit-token.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "livekit-token",
        configureServer(server) {
          server.middlewares.use("/api/livekit-token", (req, res) => {
            void handleLivekitToken(req, res, env);
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use("/api/livekit-token", (req, res) => {
            void handleLivekitToken(req, res, env);
          });
        },
      },
    ],
  };
});
