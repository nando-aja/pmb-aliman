import { defineConfig } from "vite";
import fungsiLokal from "./dev/fungsi-lokal.ts";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// PWA (service worker) dibuat oleh workbox yang memakai rollup (berkas native .node).
// Di komputer yang memblokir berkas itu (Application Control), build lokal bisa gagal.
// Solusi lokal: jalankan dengan SKIP_PWA=1 (PowerShell: $env:SKIP_PWA="1"; npm run build).
// Di Cloudflare Pages (Linux) biarkan tanpa variabel itu agar PWA tetap dibuat.
const pwa = process.env.SKIP_PWA === "1"
  ? []
  : [
      VitePWA({
        registerType: "autoUpdate",
        manifest: {
          name: "PMB Al-Iman",
          short_name: "PMB Al-Iman",
          lang: "id",
          display: "standalone",
          background_color: "#f4f7f3",
          theme_color: "#146c2e",
          icons: [
            { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
          ],
        },
        // Cache hanya berkas statis aplikasi. Respons API (data pribadi) tidak pernah di-cache.
        workbox: { globPatterns: ["**/*.{js,css,html,svg,png}"], navigateFallbackDenylist: [/^\/functions/] },
      }),
    ];

export default defineConfig({
  // fungsiLokal: hanya aktif di `npm run dev` (menjalankan supabase/functions di komputer ini)
  plugins: [preact(), tailwindcss(), ...pwa, fungsiLokal()],
  build: { target: "es2020", chunkSizeWarningLimit: 300 },
});