import { useState } from "preact/hooks";
import { sb } from "../src/lib/api";
import { STATUS } from "../src/config";
import { Galat } from "../src/lib/ui";
import type { Ringkasan } from "./Dasbor";

export default function Pengaturan({ r, muat }: { r: Ringkasan; muat: () => void }) {
  const [dibuka, setDibuka] = useState(r.pengaturan.pendaftaran_dibuka);
  const [umum, setUmum] = useState(r.pengaturan.pengumuman_dibuka);
  const [kp, setKp] = useState(r.pengaturan.kuota_putra?.toString() ?? "");
  const [ki, setKi] = useState(r.pengaturan.kuota_putri?.toString() ?? "");
  const [galat, setGalat] = useState("");
  const [ok, setOk] = useState(false);
  const super_ = r.peran === "super";

  const n = (jk: string, st?: string) => r.hitung.filter((x) => x.jk === jk && (!st || x.status === st)).reduce((a, x) => a + x.n, 0);
  const terisi = (jk: string) => ["menunggu_verifikasi", "terverifikasi", "lulus"].reduce((a, s) => a + n(jk, s), 0);

  const simpan = async () => {
    setGalat(""); setOk(false);
    const angka = (s: string) => (s.trim() === "" ? null : Number(s));
    const a = angka(kp), b = angka(ki);
    if ((a !== null && !(Number.isInteger(a) && a >= 0)) || (b !== null && !(Number.isInteger(b) && b >= 0))) return setGalat("Kuota harus bilangan bulat 0 atau lebih, atau kosong bila tanpa batas.");
    const { error } = await (await sb()).rpc("admin_set_pengaturan", { p_dibuka: dibuka, p_pengumuman: umum, p_kuota_putra: a, p_kuota_putri: b });
    if (error) return setGalat(error.message);
    setOk(true); muat();
  };

  return (
    <div class="space-y-4">
      <section class="kotak">
        <h2 class="mb-2 font-bold">Ringkasan</h2>
        <table class="w-full text-sm">
          <thead><tr class="text-left"><th class="pb-1">Status</th><th class="pb-1 text-right">Putra</th><th class="pb-1 text-right">Putri</th></tr></thead>
          <tbody>
            {Object.entries(STATUS).map(([k, v]) => (
              <tr class="border-t border-garis"><td class="py-1">{v.teks}</td><td class="py-1 text-right">{n("L", k)}</td><td class="py-1 text-right">{n("P", k)}</td></tr>
            ))}
            <tr class="border-t-2 border-tinta font-bold"><td class="py-1">Menempati kuota*</td><td class="py-1 text-right">{terisi("L")}</td><td class="py-1 text-right">{terisi("P")}</td></tr>
          </tbody>
        </table>
        <p class="bantu">*Menunggu verifikasi + terverifikasi + lulus. Pendaftar yang belum melengkapi berkas tidak dihitung.</p>
      </section>

      <section class="kotak">
        <h2 class="mb-3 font-bold">Pengaturan {!super_ && <span class="text-sm font-normal">(hanya peran super yang bisa mengubah)</span>}</h2>
        <label class="mb-3 flex items-center gap-3"><input type="checkbox" class="h-6 w-6" disabled={!super_} checked={dibuka} onChange={(e) => setDibuka((e.target as HTMLInputElement).checked)} /><span>Pendaftaran online dibuka</span></label>
        <label class="mb-1 flex items-center gap-3"><input type="checkbox" class="h-6 w-6" disabled={!super_} checked={umum} onChange={(e) => setUmum((e.target as HTMLInputElement).checked)} /><span>Pengumuman kelulusan dibuka</span></label>
        <p class="bantu mb-3">Selama tidak dicentang, peserta hanya melihat “Pembayaran terverifikasi” walau hasil seleksi sudah ditetapkan.</p>
        <label class="label" for="kp">Kuota putra (kosong = tanpa batas)</label>
        <input id="kp" class="input mb-3" inputMode="numeric" disabled={!super_} value={kp} onInput={(e) => setKp((e.target as HTMLInputElement).value)} />
        <label class="label" for="ki">Kuota putri (kosong = tanpa batas)</label>
        <input id="ki" class="input mb-3" inputMode="numeric" disabled={!super_} value={ki} onInput={(e) => setKi((e.target as HTMLInputElement).value)} />
        <Galat pesan={galat} />
        {ok && <p class="mb-3 text-sm font-semibold text-hijau">Tersimpan.</p>}
        {super_ && <button class="btn" onClick={simpan}>Simpan pengaturan</button>}
      </section>
    </div>
  );
}
