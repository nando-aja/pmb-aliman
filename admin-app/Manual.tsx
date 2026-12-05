import { useState } from "preact/hooks";
import { panggil, sb } from "../src/lib/api";
import { Bidang, Galat, Modal, Pilihan } from "../src/lib/ui";
import { FIELDS, KOSONG, LANGKAH, cek, kirimanForm } from "../src/lib/formulir";

// Input pendaftar yang datang langsung ke kantor (hanya peran super). Pembayaran boleh tunai.
export default function Manual({ onSelesai }: { onSelesai: () => void }) {
  const [f, setF] = useState<Record<string, string>>({ ...KOSONG });
  const [metode, setMetode] = useState("tunai");
  const [setuju, setSetuju] = useState(false);
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [hasil, setHasil] = useState<{ no_reg: string; pin: string } | null>(null);
  const ubah = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));

  const kirim = async () => {
    setGalat("");
    for (const l of [0, 1, 2]) { const e = cek(l, f); if (e) return setGalat(`${LANGKAH[l]}: ${e}`); }
    if (!setuju) return setGalat("Centang bahwa wali sudah menyetujui penggunaan data.");
    setSibuk(true);
    try {
      const jwt = (await (await sb()).auth.getSession()).data.session?.access_token;
      setHasil(await panggil<{ no_reg: string; pin: string }>("admin-aksi", { action: "daftar_manual", data: kirimanForm(f), metode_bayar: metode }, jwt));
    } catch (e: any) { setGalat(e.message); }
    setSibuk(false);
  };

  const selesai = () => { setHasil(null); setF({ ...KOSONG }); setSetuju(false); onSelesai(); };

  return (
    <>
      <p class="bantu mb-4">Untuk calon santri yang mendaftar langsung di kantor. Berkas fisik dicatat setelah ini lewat daftar pendaftar.</p>
      {FIELDS.map((x) => x.jenis === "pilih"
        ? <Pilihan label={x.label} nama={x.k} nilai={f[x.k]} ubah={ubah} opsi={x.opsi!} />
        : <Bidang label={x.label} nama={x.k} nilai={f[x.k]} ubah={ubah} tipe={x.tipe} inputmode={x.mode} maks={x.maks} wajib={x.wajib} bantu={x.bantu} />)}
      <Pilihan label="Pembayaran biaya pendaftaran" nama="metode" nilai={metode} ubah={(_, v) => setMetode(v)} opsi={[{ v: "tunai", t: "Tunai" }, { v: "transfer", t: "Transfer" }]} />
      <label class="mb-4 flex items-start gap-3 text-sm">
        <input type="checkbox" class="mt-1 h-6 w-6 shrink-0" checked={setuju} onChange={(e) => setSetuju((e.target as HTMLInputElement).checked)} />
        <span>Orang tua/wali hadir, menyatakan data benar, dan menyetujui penggunaan data untuk proses seleksi serta dihubungi lewat WhatsApp.</span>
      </label>
      <Galat pesan={galat} />
      <button class="btn" disabled={sibuk} onClick={kirim}>{sibuk ? "Menyimpan…" : "Simpan pendaftaran"}</button>

      {hasil && (
        <Modal judul="Pendaftaran tersimpan" tutup={selesai}>
          <p class="text-sm">Nomor registrasi</p><p class="text-2xl font-extrabold tracking-wider">{hasil.no_reg}</p>
          <p class="mt-3 text-sm">PIN</p><p class="text-3xl font-extrabold tracking-widest">{hasil.pin}</p>
          <p class="mb-3 mt-3 rounded-lg bg-kunyit/25 p-3 text-sm font-semibold">PIN hanya tampil sekali. Catatkan atau serahkan langsung kepada wali; jangan kirim lewat chat. Status awal: menunggu verifikasi pembayaran.</p>
          <button class="btn" onClick={selesai}>Selesai</button>
        </Modal>
      )}
    </>
  );
}
