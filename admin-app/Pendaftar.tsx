import { useEffect, useState } from "preact/hooks";
import { BERKAS, BERKAS_FISIK, STATUS, config } from "../src/config";
import { panggil, sb } from "../src/lib/api";
import { Galat, Modal } from "../src/lib/ui";
import { linkWa, samarkan, susunPesan } from "./templates";

type Aksi = "terverifikasi" | "ditolak" | "lulus" | "tidak_lulus";
const LABEL: Record<Aksi, string> = { terverifikasi: "Verifikasi bayar", ditolak: "Tolak", lulus: "Luluskan", tidak_lulus: "Tidak lulus" };
const UKURAN = 50;

// Tombol hanya untuk memudahkan; aturan sebenarnya ditegakkan di database (admin_set_status).
const aksiTersedia = (peran: string, status: string): Aksi[] => {
  const bayar = peran === "keuangan" || peran === "super";
  const seleksi = peran === "seleksi" || peran === "super";
  const a: Aksi[] = [];
  if (bayar && status === "menunggu_verifikasi") a.push("terverifikasi", "ditolak");
  if (bayar && status === "terverifikasi") a.push("ditolak");
  if (seleksi && status === "terverifikasi") a.push("lulus", "tidak_lulus");
  if (seleksi && status === "lulus") a.push("tidak_lulus");
  if (seleksi && status === "tidak_lulus") a.push("lulus");
  return a;
};
const bisaHubungi = (peran: string, status: string) =>
  ((peran === "keuangan" || peran === "super") && ["terverifikasi", "ditolak"].includes(status)) ||
  ((peran === "seleksi" || peran === "super") && ["lulus", "tidak_lulus"].includes(status));

type Dlg =
  | { t: "status"; p: any; aksi: Aksi }
  | { t: "wa"; p: any; d: { nomor: string; nama: string; status: string; token: string | null; catatan: string | null; no_reg: string } }
  | { t: "pin"; p: any; hasil?: { no_reg: string; pin: string } }
  | { t: "kartu"; p: any; aksi: "cabut" | "baru" };

export default function Pendaftar({ peran, onUbah }: { peran: string; onUbah: () => void }) {
  const [daftar, setDaftar] = useState<any[]>([]);
  const [status, setStatus] = useState("");
  const [cari, setCari] = useState("");
  const [buka, setBuka] = useState("");
  const [galat, setGalat] = useState("");
  const [gambar, setGambar] = useState("");
  const [lagi, setLagi] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [alasan, setAlasan] = useState("");
  const [gDlg, setGDlg] = useState("");

  const ambil = async (off: number, lim = UKURAN) => {
    const { data, error } = await (await sb()).rpc("admin_list_pendaftar", { p_status: status || null, p_cari: cari.trim() || null, p_limit: lim, p_offset: off });
    if (error) throw new Error(error.message);
    return (data ?? []) as any[];
  };
  const muat = async (ulang = true) => {
    setGalat(""); setSibuk(true);
    try {
      const rows = await ambil(ulang ? 0 : daftar.length);
      setDaftar(ulang ? rows : [...daftar, ...rows]); setLagi(rows.length === UKURAN);
    } catch (e: any) { setGalat(e.message); }
    setSibuk(false);
  };
  useEffect(() => { muat(true); }, [status]);

  const tutupDlg = () => { setDlg(null); setAlasan(""); setGDlg(""); };

  const lakukanStatus = async () => {
    if (dlg?.t !== "status") return;
    setGDlg("");
    if (dlg.aksi === "ditolak" && alasan.trim().length < 5) return setGDlg("Tulis alasan penolakan (minimal 5 huruf). Peserta akan membacanya.");
    const { error } = await (await sb()).rpc("admin_set_status", { p_id: dlg.p.id, p_status: dlg.aksi, p_catatan: dlg.aksi === "ditolak" ? alasan.trim() : null });
    if (error) return setGDlg(error.message);
    tutupDlg(); muat(true); onUbah();
  };

  const hubungi = async (p: any) => {
    setGalat("");
    const { data, error } = await (await sb()).rpc("admin_kontak_wa", { p_id: p.id });
    if (error) return setGalat(error.message);
    setDlg({ t: "wa", p, d: data });
  };

  const jwt = async () => (await (await sb()).auth.getSession()).data.session?.access_token;

  const lihat = async (id: string, jenis: string) => {
    setGalat("");
    try { setGambar((await panggil<{ url: string }>("admin-berkas", { pendaftar_id: id, jenis }, await jwt())).url); }
    catch (e: any) { setGalat(e.message); }
  };

  const resetPin = async () => {
    if (dlg?.t !== "pin") return;
    setGDlg("");
    try {
      const hasil = await panggil<{ no_reg: string; pin: string }>("admin-aksi", { action: "reset_pin", pendaftar_id: dlg.p.id }, await jwt());
      setDlg({ ...dlg, hasil });
    } catch (e: any) { setGDlg(e.message); }
  };

  const aksiKartu = async () => {
    if (dlg?.t !== "kartu") return;
    const { error } = await (await sb()).rpc("admin_kartu", { p_id: dlg.p.id, p_aksi: dlg.aksi });
    if (error) return setGDlg(error.message);
    tutupDlg(); muat(true);
  };

  const fisik = async (p: any, jenis: string, jumlah: number) => {
    if (jumlah < 0 || jumlah > 10) return;
    const { error } = await (await sb()).rpc("admin_set_berkas_fisik", { p_id: p.id, p_jenis: jenis, p_jumlah: jumlah });
    if (error) return setGalat(error.message);
    setDaftar((x) => x.map((r) => (r.id === p.id ? { ...r, berkas_fisik: { ...(r.berkas_fisik ?? {}), [jenis]: jumlah } } : r)));
  };

  // Gambar/bagikan kartu dari dalam dialog WA (FR-12, FR-13)
  const gambarKartu = async (d: { nama: string; no_reg: string }, aksi: "unduh" | "bagikan", pesan: string, id: string) => {
    try {
      let foto: Blob | null = null;                       // pas foto opsional: gagal = kartu tanpa foto
      try {
        const { url } = await panggil<{ url: string }>("admin-berkas", { pendaftar_id: id, jenis: "pasfoto" }, await jwt());
        const r = await fetch(url);
        if (r.ok) foto = await r.blob();
      } catch { /* lanjut tanpa foto */ }
      const { buatPng, unduhBlob, bagikanBlob } = await import("../src/lib/kartuPng");
      const b = await buatPng({ nama: d.nama, no_reg: d.no_reg, lembaga: config.lembaga, tahunAjaran: config.tahunAjaran,
        jadwal: config.jadwalTes || "Diumumkan panitia lewat WhatsApp", lokasi: config.lokasiTes, bawa: "Kartu ini (cetak), akta kelahiran/KK asli, alat tulis.", foto });
      const nama = `kartu-${d.no_reg}.png`;
      if (aksi === "unduh") return unduhBlob(b, nama);
      if (!(await bagikanBlob(b, nama, pesan))) { unduhBlob(b, nama); setGDlg("Perangkat ini tidak mendukung Bagikan berkas; gambar diunduh. Lampirkan lewat ikon klip di WhatsApp."); }
    } catch { setGDlg("Gagal membuat gambar kartu."); }
  };

  const ekspor = async () => {
    setGalat(""); setSibuk(true);
    try {
      let semua: any[] = [];
      for (let off = 0; off < 5000; off += 200) { const r = await ambil(off, 200); semua = semua.concat(r); if (r.length < 200) break; }
      const sel = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
      const kolom: [string, (p: any) => unknown][] = [
        ["No. peserta", (p) => p.no_reg], ["Nama", (p) => p.nama], ["JK", (p) => p.jenis_kelamin], ["Tgl lahir", (p) => p.tanggal_lahir],
        ["Asal sekolah", (p) => `${p.asal_sekolah} (${p.jenjang_asal})`], ["Ayah", (p) => p.nama_ayah], ["Ibu", (p) => p.nama_ibu],
        ["WA wali", (p) => p.no_wa_wali], ["Status", (p) => STATUS[p.status]?.teks ?? p.status], ["Sumber", (p) => p.sumber],
        ["Hadir ujian", (p) => p.hadir_at ?? ""],
      ];
      const csv = [kolom.map(([k]) => sel(k)).join(","), ...semua.map((p) => kolom.map(([, f]) => sel(f(p))).join(","))].join("\r\n");
      const { unduhBlob } = await import("../src/lib/kartuPng");
      unduhBlob(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), `peserta-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e: any) { setGalat(e.message); }
    setSibuk(false);
  };

  return (
    <>
      <div class="mb-3 flex gap-2">
        <input class="input" placeholder="Cari nama atau no. reg" value={cari}
          onInput={(e) => setCari((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === "Enter" && muat(true)} />
        <button class="btn btn-kecil shrink-0" onClick={() => muat(true)}>Cari</button>
      </div>
      <select class="input mb-3" value={status} onChange={(e) => setStatus((e.target as HTMLSelectElement).value)}>
        <option value="">Semua status</option>
        {Object.entries(STATUS).map(([k, v]) => <option value={k}>{v.teks}</option>)}
      </select>
      <Galat pesan={galat} />
      <div class="mb-3 flex items-center justify-between gap-3">
        <p class="bantu m-0">{daftar.length} ditampilkan{lagi ? "+" : ""}</p>
        {peran !== "keuangan" && <button class="btn btn-kecil btn-pinggir" disabled={sibuk} onClick={ekspor}>Unduh CSV</button>}
      </div>

      <ul class="space-y-3">
        {daftar.map((p) => {
          const st = STATUS[p.status] ?? STATUS.draft;
          const terbuka = buka === p.id;
          const aksi = aksiTersedia(peran, p.status);
          const berkas: string[] = p.berkas ?? (p.punya_bukti ? ["bukti_transfer"] : []);
          return (
            <li class="kotak">
              <button class="w-full text-left" onClick={() => setBuka(terbuka ? "" : p.id)} aria-expanded={terbuka}>
                <p class="font-bold">{p.nama}</p>
                <p class="text-sm">{p.no_reg}{p.jenis_kelamin ? ` · ${p.jenis_kelamin === "L" ? "Putra" : "Putri"}` : ""}</p>
                <span class={`lencana mt-1 ${st.kelas}`}>{st.teks}</span>
                {p.sumber === "kantor" && <span class="lencana ml-1 mt-1 bg-garis">Kantor · {p.metode_bayar}</span>}
                {p.ganda && <span class="lencana ml-1 mt-1 bg-bahaya/15 text-bahaya">NIK sama dengan pendaftar lain</span>}
                {p.hadir_at && <span class="lencana ml-1 mt-1 bg-hijau/15 text-hijau-tua">Hadir ujian</span>}
              </button>
              {terbuka && <div class="mt-3 space-y-3 border-t border-garis pt-3 text-sm">
                {p.nik && <dl class="space-y-1">
                  {[["NIK", p.nik], ["NISN", p.nisn], ["TTL", `${p.tempat_lahir}, ${p.tanggal_lahir}`], ["Alamat", p.alamat],
                    ["WA wali", p.no_wa_wali], ["WA peserta", p.no_wa || "-"], ["Orang tua", `${p.nama_ayah} / ${p.nama_ibu}`],
                    ["Sekolah", `${p.asal_sekolah} (${p.jenjang_asal}, ${p.tahun_lulus})`], ["Hafalan", `${p.hafalan_juz} juz`],
                    ...(p.riwayat_penyakit ? [["Riwayat penyakit", p.riwayat_penyakit]] : [])].map(([k, v]) =>
                    <div><dt class="inline font-semibold">{k}: </dt><dd class="inline">{v}</dd></div>)}
                </dl>}
                {p.status === "ditolak" && p.catatan_admin && <p><b>Catatan penolakan:</b> {p.catatan_admin}</p>}

                {berkas.length > 0 && <div class="flex flex-wrap gap-2">
                  {berkas.map((j) => <button class="btn btn-kecil btn-pinggir" onClick={() => lihat(p.id, j)}>Lihat {BERKAS.find((b) => b.jenis === j)?.nama ?? j}</button>)}
                </div>}

                {(peran === "super" || peran === "seleksi") && p.berkas_fisik && <div>
                  <p class="mb-1 font-semibold">Berkas fisik diterima</p>
                  <ul class="divide-y divide-garis">
                    {BERKAS_FISIK.map((b) => {
                      const n = p.berkas_fisik[b.jenis] ?? 0;
                      return (
                        <li class="flex items-center justify-between gap-2 py-1">
                          <span class={n >= b.perlu ? "text-hijau-tua" : ""}>{b.nama} · {b.perlu} lbr</span>
                          <span class="flex shrink-0 items-center gap-1">
                            <button class="btn btn-kecil btn-pinggir min-h-10 w-10 px-0" aria-label={`Kurangi ${b.nama}`} onClick={() => fisik(p, b.jenis, n - 1)}>−</button>
                            <span class="w-6 text-center font-bold">{n}</span>
                            <button class="btn btn-kecil btn-pinggir min-h-10 w-10 px-0" aria-label={`Tambah ${b.nama}`} onClick={() => fisik(p, b.jenis, n + 1)}>+</button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>}

                <div class="flex flex-wrap gap-2">
                  {aksi.map((a) => <button class={`btn btn-kecil ${a === "ditolak" ? "btn-bahaya" : a === "tidak_lulus" ? "btn-pinggir" : ""}`} onClick={() => { setAlasan(""); setGDlg(""); setDlg({ t: "status", p, aksi: a }); }}>{LABEL[a]}</button>)}
                  {bisaHubungi(peran, p.status) && <button class="btn btn-kecil bg-[#1f7a3d]" onClick={() => hubungi(p)}>Hubungi via WA</button>}
                </div>

                {(peran === "keuangan" || peran === "super") && ["terverifikasi", "lulus", "tidak_lulus"].includes(p.status) && (
                  <div class="flex flex-wrap items-center gap-2">
                    <span>Tautan kartu: <b>{p.kartu_ada ? "aktif" : "dicabut"}</b></span>
                    {p.kartu_ada && <button class="btn btn-kecil btn-pinggir" onClick={() => { setGDlg(""); setDlg({ t: "kartu", p, aksi: "cabut" }); }}>Cabut</button>}
                    <button class="btn btn-kecil btn-pinggir" onClick={() => { setGDlg(""); setDlg({ t: "kartu", p, aksi: "baru" }); }}>Buat baru</button>
                  </div>
                )}
                {peran === "super" && <button class="btn btn-kecil btn-pinggir" onClick={() => { setGDlg(""); setDlg({ t: "pin", p }); }}>Atur ulang PIN</button>}
              </div>}
            </li>
          );
        })}
      </ul>
      {lagi && <button class="btn btn-pinggir mt-4" disabled={sibuk} onClick={() => muat(false)}>Muat lebih banyak</button>}

      {gambar && (
        <div class="fixed inset-0 z-10 flex flex-col bg-tinta/90 p-4" role="dialog" aria-label="Pratinjau berkas">
          <button class="btn btn-kecil mb-3 self-end" onClick={() => setGambar("")}>Tutup</button>
          <img src={gambar} alt="Berkas peserta" class="min-h-0 flex-1 object-contain" />
        </div>
      )}

      {dlg?.t === "status" && (
        <Modal judul={LABEL[dlg.aksi]} tutup={tutupDlg}>
          <p class="mb-3 text-sm">Ubah status <b>{dlg.p.nama}</b> ({dlg.p.no_reg}) menjadi <b>{STATUS[dlg.aksi].teks}</b>?</p>
          {dlg.aksi === "ditolak" && <>
            <label class="label" for="alasan">Alasan penolakan (dibaca peserta)</label>
            <textarea id="alasan" class="input mb-3 min-h-24 py-2" value={alasan} onInput={(e) => setAlasan((e.target as HTMLTextAreaElement).value)} />
          </>}
          <Galat pesan={gDlg} />
          <div class="grid gap-2"><button class="btn" onClick={lakukanStatus}>Ya, ubah</button><button class="btn btn-pinggir" onClick={tutupDlg}>Batal</button></div>
        </Modal>
      )}

      {dlg?.t === "wa" && (() => {
        const pesan = susunPesan(dlg.d.status, dlg.d);
        const kartuAda = dlg.d.status === "terverifikasi" && !!dlg.d.token;
        return (
          <Modal judul="Hubungi via WhatsApp" tutup={tutupDlg}>
            <p class="text-sm">Kepada wali <b>{dlg.d.nama}</b> · nomor {samarkan(dlg.d.nomor)}</p>
            <p class="mb-3 mt-2 whitespace-pre-wrap rounded-lg bg-kabut p-3 text-sm">{pesan}</p>
            {dlg.d.status === "terverifikasi" && !dlg.d.token && <p class="mb-3 text-sm font-semibold text-bahaya">Tautan kartu dicabut. Tutup dialog ini, lalu “Buat baru” sebelum mengirim.</p>}
            <Galat pesan={gDlg} />
            <div class="grid gap-2">
              <a class="btn bg-[#1f7a3d]" href={linkWa(dlg.d.nomor, pesan)} target="_blank" rel="noopener noreferrer">Buka WhatsApp</a>
              {kartuAda && <>
                <button class="btn btn-pinggir" onClick={() => gambarKartu(dlg.d, "unduh", pesan, dlg.p.id)}>Unduh kartu (PNG)</button>
                <button class="btn btn-pinggir" onClick={() => gambarKartu(dlg.d, "bagikan", pesan, dlg.p.id)}>Bagikan kartu (PNG)</button>
              </>}
              <button class="btn btn-pinggir" onClick={tutupDlg}>Tutup</button>
            </div>
            <p class="bantu">WhatsApp hanya membawa teks. Gambar kartu dilampirkan manual (ikon klip) atau lewat Bagikan.</p>
          </Modal>
        );
      })()}

      {dlg?.t === "pin" && (
        <Modal judul="Atur ulang PIN" tutup={tutupDlg}>
          {!dlg.hasil ? <>
            <p class="mb-3 text-sm">PIN lama <b>{dlg.p.nama}</b> ({dlg.p.no_reg}) akan tidak berlaku. Lakukan hanya setelah identitas wali dicocokkan (nama, tanggal lahir anak, nomor WA terdaftar).</p>
            <Galat pesan={gDlg} />
            <div class="grid gap-2"><button class="btn btn-bahaya" onClick={resetPin}>Buat PIN baru</button><button class="btn btn-pinggir" onClick={tutupDlg}>Batal</button></div>
          </> : <>
            <p class="text-sm">Nomor registrasi</p><p class="text-2xl font-extrabold tracking-wider">{dlg.hasil.no_reg}</p>
            <p class="mt-3 text-sm">PIN baru</p><p class="text-3xl font-extrabold tracking-widest">{dlg.hasil.pin}</p>
            <p class="mb-3 mt-3 rounded-lg bg-kunyit/25 p-3 text-sm font-semibold">PIN hanya tampil sekali. Sampaikan langsung kepada wali; jangan kirim lewat chat.</p>
            <button class="btn" onClick={tutupDlg}>Selesai</button>
          </>}
        </Modal>
      )}

      {dlg?.t === "kartu" && (
        <Modal judul={dlg.aksi === "cabut" ? "Cabut tautan kartu" : "Buat tautan kartu baru"} tutup={tutupDlg}>
          <p class="mb-3 text-sm">{dlg.aksi === "cabut" ? "Tautan kartu lama berhenti berfungsi dan kartu tidak bisa dibuka sampai dibuat tautan baru." : "Tautan lama berhenti berfungsi. Kirim ulang tautan baru lewat “Hubungi via WA”."}</p>
          <Galat pesan={gDlg} />
          <div class="grid gap-2"><button class="btn" onClick={aksiKartu}>Lanjutkan</button><button class="btn btn-pinggir" onClick={tutupDlg}>Batal</button></div>
        </Modal>
      )}
    </>
  );
}