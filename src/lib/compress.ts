// Perkecil & kompres foto di HP sebelum diunggah. Satu foto per satu waktu agar hemat RAM.
export async function kompres(file: File, sisiMax = 1600, batas = 500 * 1024): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Berkas harus berupa foto (JPG/PNG).");
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("Foto tidak bisa dibaca. Coba foto ulang.");
  });
  let skala = Math.min(1, sisiMax / Math.max(bmp.width, bmp.height));
  let q = 0.82;
  let terakhir: Blob | null = null;
  for (let i = 0; i < 7; i++) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * skala));
    c.height = Math.max(1, Math.round(bmp.height * skala));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    terakhir = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
    c.width = c.height = 0; // lepas memori kanvas
    if (terakhir && terakhir.size <= batas) break;
    q -= 0.1;
    if (q < 0.5) { q = 0.7; skala *= 0.8; }
  }
  bmp.close();
  if (!terakhir || terakhir.size > 1024 * 1024) throw new Error("Foto terlalu besar. Foto ulang dengan jarak lebih dekat.");
  return terakhir;
}
