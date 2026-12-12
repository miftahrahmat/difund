"""Potong latar foto (pisahkan orang/benda utama) untuk kit desain Amal Sholeh.

Pakai:  python3 potong.py <foto> [nama-keluar]
        contoh: python3 potong.py foto.jpg subjek
Hasil:  subjek.png          ukuran sama dengan foto (untuk efek kedalaman di pola poster/monokrom)
        subjek-pangkas.png  dipangkas rapat ke subjek (untuk pola oranye/editorial/monokrom)
        subjek-kotak.js     letak potongan di foto (dibaca kanvas.js; biarkan di folder)
        subjek-cek.jpg      pratinjau di atas oranye; LIHAT berkas ini sebelum memakai potongan
Butuh:  numpy, Pillow, onnxruntime (sudah ada di sesi) dan model/u2netp.onnx dari kit.
Model:  U-2-Net (u2netp), lisensi Apache-2.0, https://github.com/xuebinqin/U-2-Net
"""
import os
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageFilter, ImageOps


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    src = sys.argv[1]
    nama = sys.argv[2] if len(sys.argv) > 2 else "subjek"
    model = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model", "u2netp.onnx")

    im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    W, H = im.size
    x = np.asarray(im.resize((320, 320), Image.LANCZOS), np.float32) / 255
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    x = x.transpose(2, 0, 1)[None].astype(np.float32)
    sesi = ort.InferenceSession(model, providers=["CPUExecutionProvider"])
    m = sesi.run(None, {sesi.get_inputs()[0].name: x})[0][0, 0]
    m = (m - m.min()) / (m.max() - m.min() + 1e-8)
    # pertegas tepi: buang kabut tipis, penuhkan bagian dalam
    m = np.clip((m - 0.18) / 0.6, 0, 1)
    a = Image.fromarray((m * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    a = a.filter(ImageFilter.GaussianBlur(max(1, W // 900)))

    penuh = im.copy()
    penuh.putalpha(a)
    penuh.save(nama + ".png")

    arr = np.asarray(a)
    luas = float((arr > 128).mean())
    ys, xs = np.where(arr > 40)
    if len(xs) == 0:
        print("MASALAH: tidak ada subjek terdeteksi; pakai foto lain atau pola tanpa potongan")
        sys.exit(1)
    pad = int(max(W, H) * 0.01)
    kotak = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(W, xs.max() + pad), min(H, ys.max() + pad))
    penuh.crop(kotak).save(nama + "-pangkas.png")
    # letak potongan di foto: dipakai kanvas.js untuk menaruh latar kabur tepat di belakang orang yang tajam
    with open(nama + "-kotak.js", "w") as f:
        f.write("window.KOTAK_SUBJEK = {x:%d,y:%d,w:%d,h:%d,W:%d,H:%d};\n" % (kotak[0], kotak[1], kotak[2] - kotak[0], kotak[3] - kotak[1], W, H))

    cek = Image.new("RGBA", (W, H), (255, 118, 0, 255))
    cek.alpha_composite(penuh)
    cek = cek.convert("RGB")
    cek.thumbnail((900, 900))
    cek.save(nama + "-cek.jpg", quality=85)

    print(f"{nama}.png, {nama}-pangkas.png, {nama}-kotak.js ({kotak[2]-kotak[0]}x{kotak[3]-kotak[1]}), {nama}-cek.jpg")
    print(f"luas subjek: {luas:.0%} dari foto")
    if luas < 0.04:
        print("MASALAH: subjek sangat kecil di foto; hasil potongan akan pecah bila diperbesar")
        sys.exit(1)
    if luas > 0.85:
        print("MASALAH: hampir seluruh foto terdeteksi sebagai subjek; latar tidak terpisah")
        sys.exit(1)


if __name__ == "__main__":
    main()
