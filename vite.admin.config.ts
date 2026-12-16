import { defineConfig } from "vite";
import fungsiLokal from "./dev/fungsi-lokal.ts";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";

// Build terpisah untuk domain panitia. Tanpa PWA/service worker agar tidak ada data yang di-cache.
export default defineConfig({
  root: "admin-app",
  publicDir: "../public-admin",
  envDir: "..",
  // fungsiLokal: hanya aktif di `npm run dev:admin` (menjalankan supabase/functions di komputer ini)
  plugins: [preact(), tailwindcss(), fungsiLokal()],
  build: { outDir: "../dist-admin", emptyOutDir: true, target: "es2020" },
});
