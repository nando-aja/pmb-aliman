import { useEffect, useRef } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { config } from "../config";

declare global { interface Window { turnstile?: any } }

let memuat: Promise<void> | null = null;
const muatTurnstile = () =>
  (memuat ??= new Promise<void>((ok) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => ok();
    document.head.appendChild(s);
  }));

export function Turnstile({ onToken }: { onToken: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id: string | undefined;
    muatTurnstile().then(() => {
      if (!ref.current || !window.turnstile) return;
      id = window.turnstile.render(ref.current, {
        sitekey: config.turnstileSiteKey,
        callback: (t: string) => onToken(t),
        "expired-callback": () => onToken(""),
        "error-callback": () => onToken(""),
      });
    });
    return () => { if (id) window.turnstile?.remove(id); };
  }, []);
  return <div ref={ref} class="min-h-16" />;
}

export function Bidang(p: {
  label: string; nama: string; nilai: string; ubah: (k: string, v: string) => void;
  tipe?: "text" | "password" | "date" | "email" | "tel"; bantu?: string; inputmode?: "numeric" | "tel" | "text" | "email"; maks?: number; wajib?: boolean;
}) {
  // Kolom nomor (NIK, NISN, WhatsApp, tahun, juz) hanya menerima angka.
  const angka = p.inputmode === "numeric" || p.inputmode === "tel";
  // Atribut hanya dipasang bila ada nilainya. Bila tidak, Preact bisa mewarisi maxlength=0
  // dari kolom lain yang dipakai ulang antar langkah, sehingga kolom tidak bisa diisi.
  const atribut: Record<string, unknown> = { type: p.tipe ?? "text" };
  if (p.maks != null) atribut.maxLength = p.maks;
  if (p.inputmode) atribut.inputMode = p.inputmode;
  return (
    <div class="mb-4">
      <label class="label" for={p.nama}>{p.label}{p.wajib === false ? " (opsional)" : ""}</label>
      <input key={p.nama} id={p.nama} class="input" {...(atribut as object)} value={p.nilai} autoComplete="off"
        onInput={(e) => {
          const el = e.target as HTMLInputElement;
          const v = angka ? el.value.replace(/\D/g, "") : el.value;
          if (v !== el.value) el.value = v; // buang huruf langsung di kolom
          p.ubah(p.nama, v);
        }} />
      {p.bantu && <p class="bantu">{p.bantu}</p>}
    </div>
  );
}

export function Halaman({ judul, children, kembali = true }: { judul: string; children: ComponentChildren; kembali?: boolean }) {
  return (
    <>
      <header class="no-print border-b-4 border-tinta bg-hijau text-white">
        <div class="wadah flex min-h-14 items-center gap-3">
          {kembali && <a href="#/" class="-ml-2 flex h-12 w-12 items-center justify-center text-2xl" aria-label="Kembali">‹</a>}
          <img src="/logo.png" alt="Logo Ma'had Al-Iman" width="36" height="36" class="h-9 w-9 shrink-0" />
          <h1 class="text-lg font-bold">{judul}</h1>
        </div>
      </header>
      <main class="wadah py-5">{children}</main>
    </>
  );
}

export const Galat = ({ pesan }: { pesan: string }) =>
  pesan ? <p role="alert" class="mb-4 rounded-lg bg-bahaya/10 p-3 text-sm font-semibold text-bahaya">{pesan}</p> : null;

export function Pilihan(p: {
  label: string; nama: string; nilai: string; ubah: (k: string, v: string) => void;
  opsi: { v: string; t: string }[]; nonaktif?: string[];
}) {
  return (
    <div class="mb-4">
      <span class="label">{p.label}</span>
      <div class="grid gap-3" style={{ gridTemplateColumns: `repeat(${p.opsi.length}, minmax(0, 1fr))` }}>
        {p.opsi.map((o) => {
          const mati = p.nonaktif?.includes(o.v);
          return (
            <button type="button" disabled={mati} aria-pressed={p.nilai === o.v}
              class={`btn btn-kecil min-h-12 ${p.nilai === o.v ? "" : "btn-pinggir"}`} onClick={() => p.ubah(p.nama, o.v)}>
              {o.t}{mati ? " (kuota penuh)" : ""}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Jendela dialog sederhana (pengganti alert/confirm/prompt yang sering diblokir di HP)
export function Modal({ judul, tutup, children }: { judul: string; tutup: () => void; children: ComponentChildren }) {
  return (
    <div class="fixed inset-0 z-20 flex items-end justify-center bg-tinta/70 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label={judul}>
      <div class="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-4">
        <div class="mb-3 flex items-start justify-between gap-3">
          <h2 class="text-lg font-bold">{judul}</h2>
          <button class="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center text-2xl" aria-label="Tutup" onClick={tutup}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Foto dengan placeholder: bila `src` kosong tampil kotak abu-hijau (data dummy sementara)
const WARNA = ["bg-hijau/15", "bg-kunyit/25", "bg-garis", "bg-hijau-tua/15"];
export function Foto({ src, label, i }: { src?: string; label: string; i: number }) {
  if (src) return <img src={src} alt={label} loading="lazy" decoding="async" width={400} height={300} class="aspect-[4/3] w-full rounded-lg object-cover" />;
  return (
    <div role="img" aria-label={`Foto ${label} (belum tersedia)`} class={`flex aspect-[4/3] w-full items-center justify-center rounded-lg ${WARNA[i % WARNA.length]}`}>
      <svg viewBox="0 0 24 24" class="h-9 w-9 text-tinta/35" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
      </svg>
    </div>
  );
}
