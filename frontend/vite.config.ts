import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/suggest": "http://localhost:3000",
      "/search": "http://localhost:3000",
      "/trending": "http://localhost:3000",
      "/cache": "http://localhost:3000",
      "/metrics": "http://localhost:3000",
    },
  },
});
