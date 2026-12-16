import { useEffect, useState } from "preact/hooks";
import { sb } from "../src/lib/api";
import { Galat } from "../src/lib/ui";

type Baris = { id: number; waktu: string; pelaku: string | null; aksi: string; no_reg: string | null; nama: string | null; meta: Record<string, unknown> | null };
const UKURAN = 50;
const LABEL: Record<string, string> = {
  set_status: "Ubah status", lihat_berkas: "Lihat berkas", hubungi_wa: "Hubungi via WA", berkas_fisik: "Catat berkas fisik",
  scan: "Scan kartu", tandai_hadir: "Tandai hadir", daftar_manual: "Input manual", reset_pin: "Atur ulang PIN",
  kartu_cabut: "Cabut tautan kartu", kartu_baru: "Buat tautan kartu baru", set_pengaturan: "Ubah pengaturan",
  lihat_audit: "Buka aktivitas", list: "Buka daftar pendaftar", login: "Masuk (login)",
};
const ringkas = (m: Record<string, unknown> | null) =>
  !m ? "" : Object.entries(m).filter(([, v]) => v !== null && v !== "").map(([k, v]) => `${k}: ${v}`).join(" · ");

export default function Aktivitas() {
  const [aksi, setAksi] = useState("");
  const [daftar, setDaftar] = useState<Baris[]>([]);
  const [lagi, setLagi] = useState(false);
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = async (baru: boolean) => {
    setGalat(""); setSibuk(true);
    const { data, error } = await (await sb()).rpc("admin_audit", { p_aksi: aksi || null, p_limit: UKURAN, p_offset: baru ? 0 : daftar.length });
    setSibuk(false);
    if (error) return setGalat(error.message);
    const r = (data ?? []) as Baris[];
    setDaftar(baru ? r : [...daftar, ...r]);
    setLagi(r.length === UKURAN);
  };
  useEffect(() => { muat(true); }, [aksi]);

  return (
    <div>
      <select class="input mb-3" value={aksi} onChange={(e) => setAksi((e.target as HTMLSelectElement).value)}>
        <option value="">Semua aktivitas</option>
        {Object.entries(LABEL).map(([k, v]) => <option value={k}>{v}</option>)}
      </select>
      <Galat pesan={galat} />
      <ul class="space-y-2">
        {daftar.map((b) => (
          <li class="kotak text-sm">
            <p class="font-semibold">{LABEL[b.aksi] ?? b.aksi}{b.nama ? ` · ${b.nama}` : ""}{b.no_reg ? ` (${b.no_reg})` : ""}</p>
            <p class="bantu">{new Date(b.waktu).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })} · {b.pelaku ?? "sistem"}</p>
            {ringkas(b.meta) && <p class="mt-1 break-words">{ringkas(b.meta)}</p>}
          </li>
        ))}
      </ul>
      {!sibuk && !galat && daftar.length === 0 && <p class="bantu">Belum ada aktivitas.</p>}
      {lagi && <button class="btn btn-pinggir mt-4" disabled={sibuk} onClick={() => muat(false)}>Muat lebih banyak</button>}
    </div>
  );
}
