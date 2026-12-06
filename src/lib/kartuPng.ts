// Menggambar kartu peserta ke PNG (canvas) di sisi klien. Dimuat lewat import() hanya saat tombol ditekan.
export type IsiKartu = {
  nama: string; no_reg: string; lembaga: string; tahunAjaran: string; jadwal: string; lokasi: string; bawa: string;
  foto?: Blob | null; // pas foto (opsional); tanpa ini kartu digambar seperti biasa
};

function bungkus(ctx: CanvasRenderingContext2D, teks: string, lebar: number): string[] {
  const baris: string[] = []; let cur = "";
  for (const kata of teks.split(/\s+/)) {
    const coba = cur ? `${cur} ${kata}` : kata;
    if (ctx.measureText(coba).width > lebar && cur) { baris.push(cur); cur = kata; } else cur = coba;
  }
  if (cur) baris.push(cur);
  return baris;
}

export async function buatPng(d: IsiKartu): Promise<Blob> {
  const QR = await import("qrcode");
  const W = 900, H = 620;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const F = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  x.fillStyle = "#146c2e"; x.fillRect(0, 0, W, 110);
  x.fillStyle = "#fff"; x.font = `22px ${F}`; x.fillText(`Kartu peserta ujian seleksi · ${d.tahunAjaran}`, 36, 46);
  x.font = `bold 34px ${F}`; x.fillText(d.lembaga, 36, 88);

  // Pas foto 3:4 di kiri; teks bergeser ke kanan bila ada foto.
  let fx = 36;
  if (d.foto) {
    try {
      const bmp = await createImageBitmap(d.foto);
      const tw = 150, th = 200, r = Math.max(tw / bmp.width, th / bmp.height), sw = tw / r, sh = th / r;
      x.save(); x.beginPath(); x.rect(36, 140, tw, th); x.clip();
      x.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 36, 140, tw, th);
      x.restore();
      x.strokeStyle = "#14231f"; x.lineWidth = 2; x.strokeRect(36, 140, tw, th);
      bmp.close();
      fx = 216;
    } catch { /* foto rusak: kartu tetap dibuat tanpa foto */ }
  }

  x.fillStyle = "#14231f"; x.font = `20px ${F}`; x.fillText("Nama", fx, 160);
  if (fx > 36) { x.font = `bold 32px ${F}`; bungkus(x, d.nama, 330).slice(0, 3).forEach((b, i) => x.fillText(b, fx, 204 + i * 38)); }
  else { x.font = `bold 38px ${F}`; bungkus(x, d.nama, 520).slice(0, 2).forEach((b, i) => x.fillText(b, fx, 204 + i * 44)); }
  x.font = `20px ${F}`; x.fillText("Nomor peserta", fx, 330);
  x.font = `bold 46px ${F}`; x.fillText(d.no_reg, fx, 382);

  const qr = document.createElement("canvas");
  await QR.toCanvas(qr, d.no_reg, { margin: 1, width: 280 });
  x.drawImage(qr, W - 36 - 280, 140, 280, 280);

  x.strokeStyle = "#14231f66"; x.setLineDash([8, 6]); x.beginPath(); x.moveTo(36, 440); x.lineTo(W - 36, 440); x.stroke(); x.setLineDash([]);

  x.font = `bold 20px ${F}`; x.fillStyle = "#14231f";
  let y = 480;
  for (const [k, v] of [["Jadwal ujian", d.jadwal], ["Lokasi", d.lokasi], ["Dibawa saat ujian", d.bawa]]) {
    x.font = `bold 20px ${F}`; x.fillText(k, 36, y);
    x.font = `20px ${F}`;
    const bs = bungkus(x, v, W - 72 - 200);
    bs.slice(0, 2).forEach((b, i) => x.fillText(b, 236, y + i * 26));
    y += Math.max(1, Math.min(2, bs.length)) * 26 + 14;
  }
  x.strokeStyle = "#14231f"; x.lineWidth = 3; x.strokeRect(1.5, 1.5, W - 3, H - 3);

  return await new Promise<Blob>((ok, gagal) => c.toBlob((b) => (b ? ok(b) : gagal(new Error("Gagal membuat gambar"))), "image/png"));
}

export function unduhBlob(b: Blob, nama: string) {
  const u = URL.createObjectURL(b);
  const a = document.createElement("a"); a.href = u; a.download = nama; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10_000);
}

// Web Share dengan berkas: dukungan berbeda antar perangkat. Mengembalikan false bila tidak didukung.
export async function bagikanBlob(b: Blob, nama: string, teks: string): Promise<boolean> {
  const f = new File([b], nama, { type: "image/png" });
  if (!navigator.canShare || !navigator.canShare({ files: [f] })) return false;
  try { await navigator.share({ files: [f], text: teks }); } catch { /* pengguna membatalkan */ }
  return true;
}
