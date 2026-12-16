// Menjalankan Edge Function (supabase/functions/*) LANGSUNG di server dev Vite, khusus `npm run dev` / `npm run dev:admin`.
// Jadi untuk berjalan di localhost tidak perlu men-deploy apa pun ke Supabase: kode fungsi dijalankan di komputer ini,
// sedangkan datanya tetap memakai database Supabase milikmu (lewat kunci di .env).
// Tidak ikut ke build produksi (apply: "serve") dan tidak mengubah apa pun di Supabase.
import type { Plugin } from "vite";
import { loadEnv } from "vite";
import fs from "node:fs";
import path from "node:path";

type Handler = (req: Request) => Response | Promise<Response>;

// Kunci uji Cloudflare Turnstile yang selalu lolos, dipasangkan dengan VITE_TURNSTILE_SITEKEY uji di .env.example
const TURNSTILE_UJI = "1x0000000000000000000000000000000AA";

export default function fungsiLokal(): Plugin {
  return {
    name: "fungsi-lokal",
    apply: "serve",
    // Fungsi mengimpor supabase-js dari esm.sh (gaya Deno). Di sini diarahkan ke paket npm yang sudah terpasang.
    config: () => ({
      resolve: { alias: [{ find: /^https:\/\/esm\.sh\/@supabase\/supabase-js@[\d.]+$/, replacement: "@supabase/supabase-js" }] },
    }),
    configureServer(server) {
      const root = process.cwd();
      const dirFungsi = path.join(root, "supabase", "functions");
      const e = loadEnv(server.config.mode, server.config.envDir || root, "");
      const nilai: Record<string, string> = {
        SUPABASE_URL: e.SUPABASE_URL || e.VITE_SUPABASE_URL || "",
        SUPABASE_ANON_KEY: e.SUPABASE_ANON_KEY || e.VITE_SUPABASE_ANON_KEY || "",
        SUPABASE_SERVICE_ROLE_KEY: e.SUPABASE_SERVICE_ROLE_KEY || "",
        TURNSTILE_SECRET: e.TURNSTILE_SECRET || TURNSTILE_UJI,
        ORIGIN_PUBLIK: "*", // lokal: satu asal lewat server dev, jadi CORS tidak relevan
        ORIGIN_ADMIN: "*",
      };

      // Tampilkan database mana yang dipakai, supaya jelas kode ini tidak mengarah ke project lain
      const host = (() => { try { return new URL(nilai.SUPABASE_URL).host; } catch { return "(VITE_SUPABASE_URL belum diisi di .env)"; } })();
      server.httpServer?.once("listening", () => console.log(`  ➜  Fungsi lokal aktif. Database: ${host}`));

      // Penyangga kecil agar kode fungsi (gaya Deno) bisa jalan di Node
      let terakhir: Handler | null = null;
      (globalThis as any).Deno = {
        env: { get: (k: string) => nilai[k] ?? process.env[k] },
        serve: (h: Handler) => { terakhir = h; },
      };

      const cache = new Map<string, Handler>();
      let antre: Promise<unknown> = Promise.resolve();
      const muat = (nama: string, berkas: string) => {
        const p = antre.then(async () => {
          const ada = cache.get(nama);
          if (ada) return ada;
          terakhir = null;
          await server.ssrLoadModule(berkas);
          if (!terakhir) throw new Error(`Fungsi ${nama} tidak memanggil Deno.serve`);
          cache.set(nama, terakhir);
          return terakhir as Handler;
        });
        antre = p.catch(() => {});
        return p;
      };

      // Ubah kode fungsi -> muat ulang otomatis pada permintaan berikutnya
      server.watcher.on("change", (f) => {
        if (f.replace(/\\/g, "/").includes("/supabase/functions/")) { cache.clear(); server.moduleGraph.invalidateAll(); }
      });

      const kirim = (res: any, status: number, body: unknown) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(body));
      };

      server.middlewares.use("/functions/v1", async (req: any, res: any, next: any) => {
        const nama = String(req.url ?? "").split("?")[0].replace(/^\/+|\/+$/g, "");
        if (!/^[a-z0-9-]+$/.test(nama)) return next();
        const berkas = path.join(dirFungsi, nama, "index.ts");
        if (!fs.existsSync(berkas)) return kirim(res, 404, { error: `Fungsi "${nama}" tidak ditemukan di supabase/functions.` });
        if (!nilai.SUPABASE_URL || !nilai.SUPABASE_SERVICE_ROLE_KEY) {
          return kirim(res, 500, { error: "Isi SUPABASE_SERVICE_ROLE_KEY di file .env untuk menjalankan fungsi di localhost (lihat README)." });
        }
        try {
          const handler = await muat(nama, berkas);
          const potongan: Buffer[] = [];
          for await (const c of req) potongan.push(c as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
          headers.set("x-forwarded-for", req.socket?.remoteAddress ?? "127.0.0.1");
          const metode = String(req.method ?? "GET");
          const jawab = await handler(new Request(`http://localhost${req.url}`, {
            method: metode,
            headers,
            body: metode === "GET" || metode === "HEAD" ? undefined : Buffer.concat(potongan),
          }));
          res.statusCode = jawab.status;
          jawab.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await jawab.arrayBuffer()));
        } catch (err) {
          console.error(`[fungsi-lokal] ${nama}:`, err);
          kirim(res, 500, { error: `Galat saat menjalankan fungsi ${nama} di localhost: ${(err as Error).message}` });
        }
      });
    },
  };
}
