import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";

// Build terpisah untuk domain panitia. Tanpa PWA/service worker agar tidak ada data yang di-cache.
export default defineConfig({
  root: "admin-app",
  publicDir: "../public-admin",
  envDir: "..",
  plugins: [preact(), tailwindcss()],
  build: { outDir: "../dist-admin", emptyOutDir: true, target: "es2020" },
});
