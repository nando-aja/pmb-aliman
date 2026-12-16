import { useState } from "preact/hooks";
import { BERKAS, BERKAS_FISIK, STATUS, config } from "../config";
import { kompres } from "../lib/compress";
import { peserta, sb, sesi, type DataPeserta } from "../lib/api";
import { Bidang, Galat, Halaman, Turnstile } from "../lib/ui";

export default function Status() {
  const [f, setF] = useState({ no_reg: sesi.no_reg, pin: sesi.pin });
  const [token, setToken] = useState("");
  const [d, setD] = useState<DataPeserta | null>(sesi.data);
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState("");
  // Langkah 1 = berkas, langkah 2 = pembayaran (bukti transfer).
  const berkasLengkap = (x: DataPeserta | null) => !!x && BERKAS.filter((b) => b.jenis !== "bukti_transfer").every((b) => x.berkas.includes(b.jenis));
  const [langkah, setLangkah] = useState<1 | 2>(() => (berkasLengkap(sesi.data) ? 2 : 1));

  const simpan = (x: DataPeserta) => { sesi.data = x; setD(x); };

  const masuk = async () => {
    setGalat(""); setSibuk("masuk");
    sesi.no_reg = f.no_reg.trim().toUpperCase(); sesi.pin = f.pin.trim();
    try { const x = await peserta<DataPeserta>("status", { turnstile: token }); simpan(x); setLangkah(berkasLengkap(x) ? 2 : 1); }
    catch (e: any) { setGalat(e.message); setToken(""); window.turnstile?.reset(); }
    setSibuk("");
  };

  const unggah = async (jenis: string, file?: File) => {
    if (!file || !d) return;
    setGalat(""); setSibuk(jenis);
    try {
      const blob = await kompres(file);
      const { path, token: t } = await peserta<{ path: string; token: string }>("upload_url", { jenis });
      const { error } = await (await sb()).storage.from("berkas").uploadToSignedUrl(path, t, blob, { contentType: "image/jpeg" });
      if (error) throw new Error("Unggahan gagal. Periksa sinyal lalu coba lagi.");
      const r = await peserta<{ status: string }>("konfirmasi_upload", { jenis, path });
      simpan({ ...d, berkas: d.berkas.includes(jenis) ? d.berkas : [...d.berkas, jenis], status: r.status });
    } catch (e: any) { setGalat(e.message); }
    setSibuk("");
  };

  const ajukan = async () => {
    if (!d) return;
    setGalat(""); setSibuk("ajukan");
    try { const r = await peserta<{ status: string }>("ajukan_ulang"); simpan({ ...d, status: r.status, catatan_admin: null }); }
    catch (e: any) { setGalat(e.message); }
    setSibuk("");
  };

  const keluar = () => { sesi.no_reg = ""; sesi.pin = ""; sesi.data = null; setD(null); setF({ no_reg: "", pin: "" }); };

  if (!d) {
    return (
      <Halaman judul="Cek status">
        <Bidang label="Nomor registrasi" nama="no_reg" nilai={f.no_reg} ubah={(k, v) => setF({ ...f, [k]: v })} maks={10} bantu="Contoh: PMB-ABC234" />
        <Bidang label="PIN" nama="pin" nilai={f.pin} ubah={(k, v) => setF({ ...f, [k]: v })} inputmode="numeric" maks={6} tipe="password" />
        <div class="mb-4"><Turnstile onToken={setToken} /></div>
        <Galat pesan={galat} />
        <button class="btn" disabled={!token || sibuk === "masuk"} onClick={masuk}>{sibuk ? "Memeriksa…" : "Masuk"}</button>
        <p class="bantu mt-4">Lupa PIN? PIN diatur ulang oleh panitia di kantor ponpes ({config.jamLayanan}) setelah identitas wali dicocokkan. Panitia tidak mengirim PIN lewat chat.</p>
      </Halaman>
    );
  }

  const st = STATUS[d.status] ?? STATUS.draft;
  const terbuka = ["draft", "ditolak"].includes(d.status);          // berkas bisa diubah
  const semuaAda = BERKAS.every((b) => d.berkas.includes(b.jenis));
  const kantor = d.sumber === "kantor";
  const barisBerkas = (b: (typeof BERKAS)[number]) => {
    const ada = d.berkas.includes(b.jenis);
    return (
      <li class="kotak flex items-center justify-between gap-3">
        <div>
          <p class="font-semibold">{b.nama}</p>
          <p class={`text-sm ${ada ? "text-hijau" : "text-tinta/70"}`}>{ada ? "Sudah diunggah" : "Belum diunggah"}</p>
        </div>
        {terbuka && (
          <label class={`btn btn-kecil btn-pinggir shrink-0 cursor-pointer ${sibuk ? "pointer-events-none opacity-50" : ""}`}>
            {sibuk === b.jenis ? "Mengunggah…" : ada ? "Ganti" : "Pilih foto"}
            <input type="file" accept="image/*" class="sr-only" disabled={!!sibuk}
              onChange={(e) => { const i = e.target as HTMLInputElement; unggah(b.jenis, i.files?.[0]); i.value = ""; }} />
          </label>
        )}
      </li>
    );
  };
  return (
    <Halaman judul="Status pendaftaran">
      <div class="kotak">
        <p class="text-sm">{d.no_reg}</p>
        <p class="text-xl font-bold">{d.nama}</p>
        <span class={`lencana mt-2 ${st.kelas}`}>{st.teks}</span>
        {d.status === "ditolak" && d.catatan_admin && <p class="mt-3 text-sm"><b>Catatan panitia:</b> {d.catatan_admin}</p>}
        {d.status === "menunggu_verifikasi" && <p class="mt-3 text-sm">Berkas sedang diperiksa panitia dan dikunci selama pemeriksaan.</p>}
      </div>

      {d.kartu_token && (
        <a class="btn mt-4" href={`#/k/${d.kartu_token}`}>Lihat dan cetak kartu peserta</a>
      )}

      {(!kantor || d.status === "ditolak") && <>
        <ol class="mb-4 mt-6 grid grid-cols-2 gap-2" aria-label="Langkah">
          {[[1, "Berkas"], [2, "Pembayaran"]].map(([n, t]) => {
            const aktif = langkah === n;
            const kunci = n === 2 && terbuka && !berkasLengkap(d);
            return (
              <li>
                <button type="button" disabled={kunci} aria-current={aktif ? "step" : undefined} onClick={() => setLangkah(n as 1 | 2)}
                  class={`flex w-full items-center gap-2 rounded-lg border-2 border-tinta px-3 py-2 text-left text-sm font-bold disabled:opacity-50 ${aktif ? "bg-hijau text-white" : "bg-white text-tinta"}`}>
                  <span class={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-tinta text-xs ${aktif ? "bg-white text-hijau" : "bg-kabut"}`}>{n}</span>
                  {t}
                </button>
              </li>
            );
          })}
        </ol>

        {langkah === 1 && <>
          <h2 class="mb-2 text-lg font-bold">Berkas unggahan</h2>
          <p class="bantu mb-3">Foto setiap berkas dengan jelas dan terbaca. Setelah semuanya terunggah, lanjut ke pembayaran.</p>
          <ul class="space-y-3">{BERKAS.filter((b) => b.jenis !== "bukti_transfer").map(barisBerkas)}</ul>
          <button class="btn mt-4" disabled={!berkasLengkap(d) || !!sibuk} onClick={() => setLangkah(2)}>Lanjut ke pembayaran</button>
          {!berkasLengkap(d) && terbuka && <p class="bantu">Lengkapi semua berkas di atas untuk membuka langkah pembayaran.</p>}
        </>}

        {langkah === 2 && <>
          <h2 class="mb-2 text-lg font-bold">Pembayaran</h2>
          <div class="kotak mb-3 text-sm">
            <p class="font-semibold">Transfer biaya pendaftaran</p>
            <p class="mt-1 text-2xl font-extrabold">{config.biayaPendaftaran}</p>
            <p class="mt-1">{config.rekening}</p>
            <p class="bantu">Setelah transfer, unggah foto bukti transfer di bawah. Foto harus jelas dan terbaca. Lalu konfirmasi ke WhatsApp {config.kontakKonfirmasi.tampil} dengan menyebut nama dan nomor registrasi.</p>
          </div>
          <ul class="space-y-3">{BERKAS.filter((b) => b.jenis === "bukti_transfer").map(barisBerkas)}</ul>
          <button class="btn btn-pinggir mt-4" onClick={() => setLangkah(1)}>Kembali ke berkas</button>
        </>}
      </>}

      <div class="mt-4"><Galat pesan={galat} /></div>
      {d.status === "ditolak" && langkah === 2 && (
        <button class="btn mt-2" disabled={!semuaAda && !kantor || !!sibuk} onClick={ajukan}>
          {sibuk === "ajukan" ? "Mengirim…" : "Kirim ulang untuk diperiksa"}
        </button>
      )}
      {d.status === "ditolak" && !semuaAda && !kantor && <p class="bantu">Lengkapi semua berkas dan bukti transfer dulu, lalu tekan kirim ulang.</p>}

      <h2 class="mb-2 mt-6 text-lg font-bold">Berkas fisik untuk diserahkan</h2>
      <p class="bantu mb-3">Serahkan ke kantor ponpes ({config.jamLayanan}). Panitia mencatat yang sudah diterima.</p>
      <ul class="kotak divide-y divide-garis text-sm">
        {BERKAS_FISIK.map((b) => {
          const n = d.berkas_fisik?.[b.jenis] ?? 0;
          return (
            <li class="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span>{b.nama} ({b.perlu} lembar)</span>
              <span class={`shrink-0 font-semibold ${n >= b.perlu ? "text-hijau" : "text-tinta/70"}`}>{n >= b.perlu ? "Diterima" : n > 0 ? `${n}/${b.perlu}` : "Belum"}</span>
            </li>
          );
        })}
      </ul>

      <div class="mt-6 grid gap-3">
        <button class="btn btn-pinggir" onClick={keluar}>Keluar</button>
      </div>
    </Halaman>
  );
}
