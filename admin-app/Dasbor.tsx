import { useEffect, useState } from "preact/hooks";
import { sb } from "../src/lib/api";
import { Galat, Halaman } from "../src/lib/ui";
import Pendaftar from "./Pendaftar";
import Scan from "./Scan";
import Pengaturan from "./Pengaturan";
import Manual from "./Manual";
import Aktivitas from "./Aktivitas";

export type Ringkasan = {
  peran: string;
  pengaturan: { pendaftaran_dibuka: boolean; pengumuman_dibuka: boolean; kuota_putra: number | null; kuota_putri: number | null };
  hitung: { jk: "L" | "P"; status: string; n: number }[];
};

export default function Dasbor({ keluar }: { keluar: () => void }) {
  const [r, setR] = useState<Ringkasan | null>(null);
  const [tab, setTab] = useState("pendaftar");
  const [galat, setGalat] = useState("");

  const muat = async () => {
    const { data, error } = await (await sb()).rpc("admin_ringkasan");
    if (error) return setGalat(error.message.includes("Bukan staf") ? "Akun ini tidak terdaftar sebagai panitia." : error.message);
    setR(data as Ringkasan);
  };
  useEffect(() => { muat(); }, []);

  if (!r) {
    return (
      <Halaman judul="Panitia" kembali={false}>
        {galat ? <Galat pesan={galat} /> : <p>Memuat…</p>}
        <button class="btn btn-pinggir mt-4" onClick={keluar}>Keluar</button>
      </Halaman>
    );
  }

  const tabs = [
    ["pendaftar", "Pendaftar"],
    ...(["seleksi", "super"].includes(r.peran) ? [["scan", "Scan QR"]] : []),
    ...(r.peran === "super" ? [["manual", "Input manual"], ["aktivitas", "Aktivitas"]] : []),
    ["pengaturan", "Kuota"],
  ];
  return (
    <Halaman judul={`Panitia · ${r.peran}`} kembali={false}>
      <nav class="mb-4 flex gap-2 overflow-x-auto" aria-label="Menu">
        {tabs.map(([k, t]) => (
          <button class={`btn btn-kecil shrink-0 ${tab === k ? "" : "btn-pinggir"}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>
        ))}
      </nav>
      {tab === "pendaftar" && <Pendaftar peran={r.peran} onUbah={muat} />}
      {tab === "scan" && <Scan />}
      {tab === "manual" && <Manual onSelesai={muat} />}
      {tab === "aktivitas" && <Aktivitas />}
      {tab === "pengaturan" && <Pengaturan r={r} muat={muat} />}
      <button class="btn btn-pinggir mt-6" onClick={keluar}>Keluar</button>
    </Halaman>
  );
}
