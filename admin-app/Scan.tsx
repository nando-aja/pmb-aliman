import { useEffect, useRef, useState } from "preact/hooks";
import { BERKAS_FISIK, STATUS } from "../src/config";
import { panggil, sb } from "../src/lib/api";
import { Galat } from "../src/lib/ui";

// Pemindai QR kartu peserta untuk ujian. Memakai BarcodeDetector bila ada (Chrome Android),
// jika tidak memakai pustaka jsQR. Selalu tersedia isian manual nomor peserta.
export default function Scan() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef(0);
  const sibukRef = useRef(false);
  const [aktif, setAktif] = useState(false);
  const [hasil, setHasil] = useState<any>(null);
  const [foto, setFoto] = useState("");
  const [galat, setGalat] = useState("");
  const [manual, setManual] = useState("");
  const [baru, setBaru] = useState(false);

  const lepas = () => { clearInterval(timer.current); stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  const berhenti = () => { lepas(); setAktif(false); };
  useEffect(() => lepas, []);

  const muatFoto = async (id: string) => {
    setFoto("");
    try {
      const jwt = (await (await sb()).auth.getSession()).data.session?.access_token;
      setFoto((await panggil<{ url: string }>("admin-berkas", { pendaftar_id: id, jenis: "pasfoto" }, jwt)).url);
    } catch { /* belum ada pas foto unggahan (mis. daftar di kantor): abaikan */ }
  };

  const periksa = async (teks: string, tandai = false) => {
    const m = teks.toUpperCase().match(/PMB-[A-Z0-9]{6}/);
    if (!m) return setGalat("Kode tidak dikenali. Pindai QR pada kartu peserta.");
    setGalat("");
    const { data, error } = await (await sb()).rpc("admin_scan", { p_no_reg: m[0], p_tandai: tandai });
    if (error) return setGalat(error.message);
    if (!data?.ditemukan) { setHasil(null); return setGalat("Peserta tidak ditemukan."); }
    setHasil(data);
    if (tandai) setBaru(true); else { setBaru(false); muatFoto(data.id); }
  };

  const mulai = async () => {
    setGalat(""); setHasil(null); setFoto(""); setBaru(false);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      stream.current = s;
      const v = video.current!;
      v.srcObject = s; await v.play(); setAktif(true);

      const BD = (window as any).BarcodeDetector;
      const det = BD ? new BD({ formats: ["qr_code"] }) : null;
      const jsqr = det ? null : (await import("jsqr")).default;
      const kanvas = document.createElement("canvas");
      const ctx = kanvas.getContext("2d", { willReadFrequently: true })!;

      timer.current = window.setInterval(async () => {
        if (sibukRef.current || v.readyState < 2 || !v.videoWidth) return;
        sibukRef.current = true;
        try {
          let teks = "";
          if (det) teks = (await det.detect(v))[0]?.rawValue ?? "";
          else if (jsqr) {
            const sk = Math.min(1, 480 / v.videoWidth);
            kanvas.width = Math.round(v.videoWidth * sk); kanvas.height = Math.round(v.videoHeight * sk);
            ctx.drawImage(v, 0, 0, kanvas.width, kanvas.height);
            const im = ctx.getImageData(0, 0, kanvas.width, kanvas.height);
            teks = jsqr(im.data, im.width, im.height)?.data ?? "";
          }
          if (/PMB-/i.test(teks)) { berhenti(); await periksa(teks); }
        } catch { /* bingkai gagal dibaca: coba lagi */ }
        finally { sibukRef.current = false; }
      }, 300);
    } catch {
      lepas(); setAktif(false);
      setGalat("Kamera tidak bisa dibuka. Izinkan akses kamera di browser, atau ketik nomor peserta di bawah.");
    }
  };

  const umur = (tgl: string) => Math.floor((Date.now() - new Date(tgl).getTime()) / 3.15576e10);
  const waktu = (t: string) => new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  const kurang = hasil ? BERKAS_FISIK.filter((b) => (hasil.berkas_fisik?.[b.jenis] ?? 0) < b.perlu).map((b) => b.nama) : [];

  return (
    <div class="space-y-4">
      <div class={`overflow-hidden rounded-xl bg-tinta ${aktif ? "" : "hidden"}`}>
        <video ref={video} playsInline muted class="aspect-square w-full object-cover" />
      </div>
      {!aktif && <button class="btn" onClick={mulai}>{hasil ? "Pindai peserta berikutnya" : "Buka kamera dan pindai QR"}</button>}
      {aktif && <button class="btn btn-pinggir" onClick={berhenti}>Matikan kamera</button>}

      <div class="flex gap-2">
        <input class="input" placeholder="Ketik no. peserta, mis. PMB-ABC234" value={manual} autoCapitalize="characters"
          onInput={(e) => setManual((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === "Enter" && periksa(manual)} />
        <button class="btn btn-kecil shrink-0" onClick={() => periksa(manual)}>Cari</button>
      </div>
      <Galat pesan={galat} />

      {hasil && (
        <section class={`kotak border-4 ${hasil.valid ? "border-hijau" : "border-bahaya"}`}>
          <p class={`text-lg font-extrabold ${hasil.valid ? "text-hijau" : "text-bahaya"}`}>
            {hasil.valid ? "KARTU VALID" : "BELUM TERVERIFIKASI. Jangan izinkan masuk sebelum dicek."}
          </p>
          <p class="text-sm">Status: {STATUS[hasil.status]?.teks ?? hasil.status}</p>
          {hasil.hadir_at && !baru && hasil.sudah_hadir_sebelumnya && (
            <p class="mt-2 rounded-lg bg-kunyit/30 p-2 text-sm font-semibold">Sudah tercatat hadir pukul {waktu(hasil.hadir_at)}. Periksa kemungkinan kartu dipakai dua kali.</p>
          )}
          {baru && <p class="mt-2 rounded-lg bg-hijau/15 p-2 text-sm font-semibold">Hadir dicatat pukul {waktu(hasil.hadir_at)}.</p>}

          <div class="mt-3 flex gap-3">
            {foto ? <img src={foto} alt="Pas foto peserta" class="h-32 w-24 shrink-0 rounded-lg object-cover" /> : <div class="flex h-32 w-24 shrink-0 items-center justify-center rounded-lg bg-garis text-center text-xs">Tanpa pas foto unggahan</div>}
            <div>
              <p class="text-xl font-extrabold leading-tight">{hasil.nama}</p>
              <p class="text-sm">{hasil.no_reg} · {hasil.jenis_kelamin === "L" ? "Putra" : "Putri"}</p>
              <p class="text-sm">{hasil.tempat_lahir}, {hasil.tanggal_lahir} ({umur(hasil.tanggal_lahir)} th)</p>
            </div>
          </div>
          <dl class="mt-3 space-y-1 text-sm">
            {[["NISN", hasil.nisn], ["Asal sekolah", `${hasil.asal_sekolah} (${hasil.jenjang_asal})`], ["Alamat", hasil.alamat],
              ["Orang tua", `${hasil.nama_ayah} / ${hasil.nama_ibu}`], ["WA wali", hasil.no_wa_wali], ["Hafalan", `${hasil.hafalan_juz} juz`],
              ["Berkas fisik", kurang.length ? `Kurang: ${kurang.join(", ")}` : "Lengkap"]].map(([k, v]) =>
              <div><dt class="inline font-semibold">{k}: </dt><dd class="inline">{v}</dd></div>)}
          </dl>
          {hasil.valid && !hasil.hadir_at && <button class="btn mt-4" onClick={() => periksa(hasil.no_reg, true)}>Tandai hadir</button>}
        </section>
      )}
    </div>
  );
}
