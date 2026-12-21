// Template iklan donasi: video Tebar Qur'an versi 3 (49,5 detik, 9:16) yang sudah jadi.
// Untuk kampanye baru ganti KONTEN, ADEGAN, VO_DUR, TEKAN, foto dan kata.json
// (urutannya di sop/visual.md bagian "Mengadaptasi template untuk kampanye baru").
// Aset yang dipakai (taruh di public/v2/): hook.jpg, rapuh.jpg, baca_lusuh.jpg, pegang_lusuh.jpg, sepi.jpg,
// tiba.jpg, senyum.jpg, bahagia.jpg, menunggu.jpg, baca_baru.jpg, angkat.jpg, akhir.jpg,
// A.wav … J.wav (potongan narasi), bgm.mp3, transisi.wav, grain.png, logo.png.
// Adegan klip (Klip, KlipVO): klip hasil ../skrip/potong_klip.sh di public/v2/ (mis. klip_tawaf.mp4),
// selalu tanpa suara asli; suaranya, bila dipakai, lewat <Audio> terpisah (sop/suara.md).
// Huruf dimuat dari public/font/ (ikut di kit), bukan dari Google Fonts.
import React from "react";
import {
  AbsoluteFill, Easing, Img, OffthreadVideo, Sequence, interpolate, random, staticFile,
  useCurrentFrame,
} from "remotion";
import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import KATA from "./kata.json";

// loadFont menahan render (delayRender) sampai huruf siap.
const sans = "Plus Jakarta Sans";
const serif = "Lora";
const arab = "Noto Naskh Arabic";
loadFont({ family: sans, url: staticFile("font/plus-jakarta-sans-latin-500-normal.woff2"), weight: "500", style: "normal" });
loadFont({ family: sans, url: staticFile("font/plus-jakarta-sans-latin-700-normal.woff2"), weight: "700", style: "normal" });
loadFont({ family: sans, url: staticFile("font/plus-jakarta-sans-latin-800-normal.woff2"), weight: "800", style: "normal" });
loadFont({ family: serif, url: staticFile("font/lora-latin-600-italic.woff2"), weight: "600", style: "italic" });
// Rentang huruf Arab saja, seperti subset Google Fonts: spasi tetap dari huruf cadangan
// sehingga jarak kata dan letak baris dalil sama dengan render versi lama.
loadFont({
  family: arab, url: staticFile("font/noto-naskh-arabic-arabic-700-normal.woff2"), weight: "700", style: "normal",
  unicodeRange: "U+0600-06FF, U+0750-077F, U+0870-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FEFC",
});

// ---------- Isi khusus kampanye: ganti semua nilai di sini untuk program baru ----------
const KONTEN = {
  hookKataBesar: 4, // jumlah kata kalimat hook pertama (tampil besar di frame 0); sisanya jadi caption
  hookTitikZoom: "52% 77%", // titik benda utama di hook.jpg untuk zoom close-up
  gantiFotoAyat: 7, // indeks kata di potongan C tempat foto berganti (di sini kata "Tapi")
  tombolAjakan: "Wakafkan Al-Qur'an Sekarang",
  dalilArab: "خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ",
  dalilArti: "“Sebaik-baik kalian adalah yang belajar Al‑Qur'an dan mengajarkannya.”",
  dalilSumber: "(HR. Bukhari)",
  ajakanPenutup: "Hadiahkan mushaf untuk santri di pelosok negeri",
  tombolPenutup: "Donasi Sekarang",
  musikSedihMulai: 0, // detik di bgm.mp3 untuk bagian sedih
  musikHarapanMulai: 71.2, // detik di bgm.mp3 untuk awal bagian yang memuncak
};

const FPS = 30;
const EMAS = "#F5C451";
const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const f = (s: number) => Math.round(s * FPS);
const v2 = (n: string) => staticFile(`v2/${n}`);

// ---------- Kata (dari transkripsi VO, detik relatif terhadap awal klip) ----------
type Kata = { w: string; s: number };
const gabung = (raw: [string, number, number][]): Kata[] => {
  const out: Kata[] = [];
  for (const [w, s] of raw) {
    if ((w.startsWith("-") || w.startsWith("'")) && out.length) out[out.length - 1].w += w;
    else out.push({ w, s });
  }
  return out;
};
const K = Object.fromEntries(
  Object.entries(KATA as unknown as Record<string, [string, number, number][]>).map(([k, v]) => [k, gabung(v)]),
) as Record<string, Kata[]>;

// Kata yang tetap berwarna emas setelah diucapkan.
const TEKAN = new Set(["rapuh,", "lepas,", "terbaca", "tetap", "mengaji.", "baru", "senyum", "menunggu", "giliran.", "Anda", "bertahun-tahun.", "pahala", "mengalir.", "lusuh", "satu-satunya"]);

// ---------- Rangka waktu (detik) ----------
const ADEGAN = [
  { id: "hook", d: 6.7, vo: "A", voAt: 0.12 },
  { id: "rapuh", d: 4.55, vo: "B", voAt: 0.15 },
  { id: "ayat", d: 5.0, vo: "C", voAt: 0.15 },
  { id: "cliff", d: 2.8, vo: "D", voAt: 0.15 },
  { id: "tiba", d: 2.2, vo: "E", voAt: 0.3 },
  { id: "senyum", d: 2.1, vo: "F", voAt: 0.05 },
  { id: "bahagia", d: 2.6, vo: null, voAt: 0 },
  { id: "menunggu", d: 3.75, vo: "G", voAt: 0.15 },
  { id: "bacaBaru", d: 5.4, vo: "H", voAt: 0.1 },
  { id: "angkat", d: 5.9, vo: "I", voAt: 0.1 },
  { id: "akhir", d: 5.6, vo: "J", voAt: 0.1 },
  { id: "penutup", d: 2.8, vo: null, voAt: 0 },
] as const;
type Id = (typeof ADEGAN)[number]["id"];
const MULAI = {} as Record<Id, number>;
let acc = 0;
for (const a of ADEGAN) { MULAI[a.id] = acc; acc += a.d; }
export const TOTAL = f(acc);
const DURASI = (id: Id) => ADEGAN.find((a) => a.id === id)!.d;
const VO_DUR: Record<string, number> = { A: 6.254, B: 4.194, C: 4.602, D: 1.552, E: 1.433, F: 1.335, G: 3.131, H: 4.971, I: 5.42, J: 5.005 };
// Rentang VO global (detik) untuk menekan musik saat narasi berbicara.
const RENTANG_VO = ADEGAN.filter((a) => a.vo).map((a) => [MULAI[a.id] + a.voAt, MULAI[a.id] + a.voAt + VO_DUR[a.vo!]] as const);

// ---------- Lapisan visual ----------
type Grade = "sedih" | "hangat" | "netral";
const FILTER: Record<Grade, string> = {
  sedih: "saturate(0.5) contrast(1.1) brightness(0.86)",
  hangat: "saturate(1.15) contrast(1.06) brightness(1.04)",
  netral: "saturate(0.95) contrast(1.05)",
};
const TINT: Record<Grade, string> = {
  sedih: "rgba(18,38,58,0.28)",
  hangat: "rgba(255,168,72,0.14)",
  netral: "rgba(0,0,0,0)",
};

const Foto: React.FC<{
  src: string; dur: number; grade: Grade;
  dari?: number; ke?: number; asal?: string; masuk?: "gelap" | "putih" | "potong";
}> = ({ src, dur, grade, dari = 1.12, ke = 1.0, asal = "50% 50%", masuk = "gelap" }) => {
  const fr = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: "black", overflow: "hidden" }}>
      <Img
        src={v2(src)}
        style={{
          width: "100%", height: "100%", objectFit: "cover", filter: FILTER[grade],
          transformOrigin: asal,
          scale: interpolate(fr, [0, f(dur)], [dari, ke], { ...clamp, easing: Easing.bezier(0.33, 0, 0.67, 1) }),
          opacity: masuk === "gelap" ? interpolate(fr, [0, 7], [0, 1], clamp) : 1,
        }}
      />
      <AbsoluteFill style={{ backgroundColor: TINT[grade], mixBlendMode: grade === "hangat" ? "soft-light" : "multiply" }} />
      {masuk === "putih" ? <AbsoluteFill style={{ backgroundColor: "white", opacity: interpolate(fr, [0, 2, 12], [1, 0.9, 0], clamp) }} /> : null}
    </AbsoluteFill>
  );
};

// Seperti Foto, tetapi isinya klip 1080x1920 dari potong_klip.sh. Suara asli klip selalu mati.
export const Klip: React.FC<{
  src: string; dur: number; grade: Grade;
  dari?: number; ke?: number; asal?: string; masuk?: "gelap" | "putih" | "potong";
}> = ({ src, dur, grade, dari = 1.0, ke = 1.04, asal = "50% 50%", masuk = "gelap" }) => {
  const fr = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: "black", overflow: "hidden" }}>
      <OffthreadVideo
        src={v2(src)}
        muted
        style={{
          width: "100%", height: "100%", objectFit: "cover", filter: FILTER[grade],
          transformOrigin: asal,
          scale: interpolate(fr, [0, f(dur)], [dari, ke], { ...clamp, easing: Easing.bezier(0.33, 0, 0.67, 1) }),
          opacity: masuk === "gelap" ? interpolate(fr, [0, 7], [0, 1], clamp) : 1,
        }}
      />
      <AbsoluteFill style={{ backgroundColor: TINT[grade], mixBlendMode: grade === "hangat" ? "soft-light" : "multiply" }} />
      {masuk === "putih" ? <AbsoluteFill style={{ backgroundColor: "white", opacity: interpolate(fr, [0, 2, 12], [1, 0.9, 0], clamp) }} /> : null}
    </AbsoluteFill>
  );
};

// Gradasi bawah untuk keterbacaan teks + vinyet + grain film.
const Finishing: React.FC = () => {
  const fr = useCurrentFrame();
  return (
    <>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 48%, rgba(0,0,0,0.72) 72%, rgba(0,0,0,0.8) 100%)" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 75% 60% at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.5) 100%)" }} />
      <AbsoluteFill style={{
        backgroundImage: `url(${v2("grain.png")})`, backgroundRepeat: "repeat",
        backgroundPosition: `${Math.floor(random(`gx${fr}`) * 512)}px ${Math.floor(random(`gy${fr}`) * 512)}px`,
        opacity: 0.07, mixBlendMode: "overlay",
      }} />
    </>
  );
};

// ---------- Teks ----------
// Teks layar mengikuti narasi kata demi kata: kata muncul saat diucapkan,
// kata yang sedang diucapkan berwarna emas, kata kunci tetap emas.
const Teks: React.FC<{
  kata: Kata[]; mulai: number; gaya: "caption" | "besar"; top: number; tampilSemua?: boolean; hilangPada?: number;
}> = ({ kata, mulai, gaya, top, tampilSemua, hilangPada }) => {
  const fr = useCurrentFrame();
  const t = fr / FPS - mulai;
  const besar = gaya === "besar";
  const keluar = hilangPada !== undefined ? interpolate(fr, [f(hilangPada), f(hilangPada) + 6], [1, 0], clamp) : 1;
  return (
    <div style={{
      position: "absolute", left: 70, right: 70, top, textAlign: "center", textWrap: "balance",
      fontFamily: besar ? serif : sans, fontStyle: besar ? "italic" : "normal",
      fontWeight: besar ? 600 : 800, fontSize: besar ? 92 : 64, lineHeight: besar ? 1.12 : 1.22,
      color: "white", textShadow: "0 3px 16px rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.6)", opacity: keluar,
    }}>
      {kata.map((k, i) => {
        const berikut = i + 1 < kata.length ? kata[i + 1].s : k.s + 0.6;
        const muncul = tampilSemua ? 1 : interpolate(t, [k.s - 0.04, k.s + 0.1], [0, 1], clamp);
        const aktif = t >= k.s && t < berikut;
        const sudah = t >= k.s;
        const emas = aktif || (sudah && TEKAN.has(k.w));
        return (
          <span key={i} style={{
            display: "inline-block", whiteSpace: "nowrap", marginRight: "0.26em",
            opacity: muncul, color: emas ? EMAS : "white",
            translate: `0px ${interpolate(muncul, [0, 1], [14, 0])}px`,
            scale: aktif && !besar ? 1.06 : 1,
          }}>{k.w}</span>
        );
      })}
    </div>
  );
};

const CAP_TOP = 1110;

// ---------- Adegan ----------
const Hook: React.FC = () => {
  const fr = useCurrentFrame();
  const vo = 0.12;
  const kata = K.A;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "black" }}>
        <Img src={v2("hook.jpg")} style={{
          width: "100%", height: "100%", objectFit: "cover", filter: FILTER.sedih, transformOrigin: KONTEN.hookTitikZoom,
          scale: interpolate(fr, [0, f(1.5), f(3.4), f(6.7)], [2.35, 2.2, 1.08, 1.0], { ...clamp, easing: [Easing.linear, Easing.bezier(0.65, 0, 0.35, 1), Easing.linear] }),
        }} />
        <AbsoluteFill style={{ backgroundColor: TINT.sedih, mixBlendMode: "multiply" }} />
      </AbsoluteFill>
      <Finishing />
      {/* Frame pertama langsung berteks: hook tidak menunggu narasi. */}
      <Teks kata={kata.slice(0, KONTEN.hookKataBesar)} mulai={vo} gaya="besar" top={400} tampilSemua hilangPada={vo + kata[KONTEN.hookKataBesar].s - 0.1} />
      <Teks kata={kata.slice(KONTEN.hookKataBesar)} mulai={vo} gaya="caption" top={CAP_TOP} />
    </AbsoluteFill>
  );
};

const FotoVO: React.FC<{ id: Id; src: string; grade: Grade; dari?: number; ke?: number; asal?: string; masuk?: "gelap" | "putih" | "potong"; gaya?: "caption" | "besar"; top?: number }> = ({ id, src, grade, dari, ke, asal, masuk, gaya = "caption", top = CAP_TOP }) => {
  const a = ADEGAN.find((x) => x.id === id)!;
  return (
    <AbsoluteFill>
      <Foto src={src} dur={a.d} grade={grade} dari={dari} ke={ke} asal={asal} masuk={masuk} />
      <Finishing />
      {a.vo ? <Teks kata={K[a.vo]} mulai={a.voAt} gaya={gaya} top={top} /> : null}
    </AbsoluteFill>
  );
};

// Pasangan FotoVO untuk adegan klip: props sama, isinya Klip.
export const KlipVO: React.FC<{ id: Id; src: string; grade: Grade; dari?: number; ke?: number; asal?: string; masuk?: "gelap" | "putih" | "potong"; gaya?: "caption" | "besar"; top?: number }> = ({ id, src, grade, dari, ke, asal, masuk, gaya = "caption", top = CAP_TOP }) => {
  const a = ADEGAN.find((x) => x.id === id)!;
  return (
    <AbsoluteFill>
      <Klip src={src} dur={a.d} grade={grade} dari={dari} ke={ke} asal={asal} masuk={masuk} />
      <Finishing />
      {a.vo ? <Teks kata={K[a.vo]} mulai={a.voAt} gaya={gaya} top={top} /> : null}
    </AbsoluteFill>
  );
};

const Ayat: React.FC = () => {
  const a = ADEGAN.find((x) => x.id === "ayat")!;
  const ganti = a.voAt + K.C[KONTEN.gantiFotoAyat].s - 0.15;
  return (
    <AbsoluteFill>
      <Sequence durationInFrames={f(ganti)}><Foto src="baca_lusuh.jpg" dur={ganti} grade="sedih" dari={1.0} ke={1.1} asal="50% 72%" /></Sequence>
      <Sequence from={f(ganti)}><Foto src="pegang_lusuh.jpg" dur={a.d - ganti} grade="sedih" dari={1.1} ke={1.02} asal="45% 45%" masuk="potong" /></Sequence>
      <Finishing />
      <Teks kata={K.C} mulai={a.voAt} gaya="caption" top={CAP_TOP} />
    </AbsoluteFill>
  );
};

const Cliff: React.FC = () => {
  const fr = useCurrentFrame();
  const a = ADEGAN.find((x) => x.id === "cliff")!;
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      <AbsoluteFill style={{ opacity: interpolate(fr, [f(0.9), f(1.95)], [1, 0], clamp) }}>
        <Foto src="sepi.jpg" dur={a.d} grade="sedih" dari={1.0} ke={1.08} />
        <Finishing />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: 820, opacity: interpolate(fr, [f(2.45), f(2.75)], [1, 0], clamp) }}>
        <Teks kata={K.D} mulai={a.voAt} gaya="besar" top={0} />
      </div>
    </AbsoluteFill>
  );
};

// Jeda tanpa narasi: musik naik, kamera menyusuri santri yang mengangkat mushaf baru.
const Bahagia: React.FC = () => {
  const fr = useCurrentFrame();
  const d = DURASI("bahagia");
  return (
    <AbsoluteFill style={{ backgroundColor: "black", overflow: "hidden" }}>
      <Img src={v2("bahagia.jpg")} style={{
        width: "100%", height: "100%", objectFit: "cover", filter: FILTER.hangat, scale: 1.04,
        objectPosition: `${interpolate(fr, [0, f(d)], [22, 78], { ...clamp, easing: Easing.bezier(0.45, 0, 0.55, 1) })}% 40%`,
      }} />
      <AbsoluteFill style={{ backgroundColor: TINT.hangat, mixBlendMode: "soft-light" }} />
      <Finishing />
    </AbsoluteFill>
  );
};

// Logo Amal Sholeh versi putih, tampil kecil sepanjang video termasuk penutup (wajib).
const LogoKecil: React.FC<{ dur: number }> = ({ dur }) => {
  const fr = useCurrentFrame();
  return (
    <Img src={v2("logo.png")} style={{
      position: "absolute", left: 70, top: 292, width: 236,
      filter: "brightness(0) invert(1) drop-shadow(0 2px 10px rgba(0,0,0,0.55))",
      opacity: 0.92 * interpolate(fr, [f(dur) - 6, f(dur)], [1, 0], clamp),
    }} />
  );
};

// Tombol ajakan yang menetap dari "Satu mushaf dari Anda" sampai akhir.
const AjakanBawah: React.FC = () => {
  const fr = useCurrentFrame();
  const denyut = 1 + 0.035 * Math.max(0, Math.sin((fr / FPS) * Math.PI * 1.2));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 1400, display: "flex", justifyContent: "center", opacity: interpolate(fr, [0, 10], [0, 1], clamp), translate: `0px ${interpolate(fr, [0, 12], [24, 0], { ...clamp, easing: ease })}px` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, backgroundColor: EMAS, color: "#1a1a1a", fontFamily: sans, fontWeight: 800, fontSize: 40, padding: "18px 38px", borderRadius: 999, boxShadow: "0 10px 30px rgba(0,0,0,0.45)", scale: denyut }}>
        {KONTEN.tombolAjakan}
        <span style={{ fontSize: 40 }}>→</span>
      </div>
    </div>
  );
};

const Penutup: React.FC = () => {
  const fr = useCurrentFrame();
  const muncul = (s: number) => interpolate(fr, [f(s), f(s) + 10], [0, 1], { ...clamp, easing: ease });
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <Img src={v2("akhir.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", filter: "blur(14px) saturate(0.6) brightness(0.55)", scale: 1.1 }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: "rgba(8,52,39,0.72)", opacity: muncul(0) }} />
      <Finishing />
      <div style={{ position: "absolute", left: 80, right: 80, top: 440, textAlign: "center", color: "white" }}>
        <div dir="rtl" style={{ fontFamily: arab, fontWeight: 700, fontSize: 70, lineHeight: 1.6, color: EMAS, opacity: muncul(0.05) }}>{KONTEN.dalilArab}</div>
        <div style={{ fontFamily: sans, fontWeight: 500, fontSize: 34, lineHeight: 1.35, marginTop: 8, opacity: muncul(0.15), textWrap: "balance" }}>{KONTEN.dalilArti} <span style={{ opacity: 0.75 }}>{KONTEN.dalilSumber}</span></div>
        <div style={{ fontFamily: serif, fontStyle: "italic", fontWeight: 600, fontSize: 84, lineHeight: 1.1, marginTop: 70, opacity: muncul(0.35), textWrap: "balance" }}>{KONTEN.ajakanPenutup}</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1230, display: "flex", justifyContent: "center", opacity: muncul(0.6), scale: interpolate(fr, [f(0.6), f(0.6) + 12], [0.85, 1], { ...clamp, easing: Easing.spring({ damping: 12 }) }) }}>
        <div style={{ backgroundColor: EMAS, color: "#1a1a1a", fontFamily: sans, fontWeight: 800, fontSize: 52, padding: "24px 60px", borderRadius: 999, boxShadow: "0 12px 36px rgba(0,0,0,0.5)" }}>{KONTEN.tombolPenutup}</div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- Audio ----------
const tekanMusik = (detik: number, dasar: number, saatVO: number) => {
  let v = dasar;
  for (const [a, b] of RENTANG_VO) {
    const masuk = interpolate(detik, [a - 0.25, a], [0, 1], clamp);
    const keluar = interpolate(detik, [b, b + 0.4], [1, 0], clamp);
    const w = Math.min(masuk, keluar);
    if (w > 0) v = Math.min(v, dasar + (saatVO - dasar) * w);
  }
  return v;
};

export const Iklan: React.FC = () => {
  const tiba = MULAI.tiba;
  const akhirCliff = MULAI.tiba;
  const senangA = MULAI.bahagia;
  const senangB = MULAI.bahagia + DURASI("bahagia");
  const total = acc;
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      <Sequence name="Hook" durationInFrames={f(DURASI("hook"))}><Hook /></Sequence>
      <Sequence name="Rapuh" from={f(MULAI.rapuh)} durationInFrames={f(DURASI("rapuh"))}>
        <FotoVO id="rapuh" src="rapuh.jpg" grade="sedih" dari={1.05} ke={1.22} asal="32% 58%" />
      </Sequence>
      <Sequence name="Ayat" from={f(MULAI.ayat)} durationInFrames={f(DURASI("ayat"))}><Ayat /></Sequence>
      <Sequence name="Cliffhanger" from={f(MULAI.cliff)} durationInFrames={f(DURASI("cliff"))}><Cliff /></Sequence>
      <Sequence name="Tiba" from={f(MULAI.tiba)} durationInFrames={f(DURASI("tiba"))}>
        <FotoVO id="tiba" src="tiba.jpg" grade="hangat" dari={1.18} ke={1.04} asal="45% 62%" masuk="putih" gaya="besar" top={1120} />
      </Sequence>
      <Sequence name="Senyum" from={f(MULAI.senyum)} durationInFrames={f(DURASI("senyum"))}>
        <FotoVO id="senyum" src="senyum.jpg" grade="hangat" dari={1.0} ke={1.1} asal="45% 40%" masuk="potong" gaya="besar" top={1120} />
      </Sequence>
      <Sequence name="Bahagia" from={f(MULAI.bahagia)} durationInFrames={f(DURASI("bahagia"))}><Bahagia /></Sequence>
      <Sequence name="Menunggu" from={f(MULAI.menunggu)} durationInFrames={f(DURASI("menunggu"))}>
        <FotoVO id="menunggu" src="menunggu.jpg" grade="netral" dari={1.0} ke={1.1} asal="50% 40%" />
      </Sequence>
      <Sequence name="BacaBaru" from={f(MULAI.bacaBaru)} durationInFrames={f(DURASI("bacaBaru"))}>
        <FotoVO id="bacaBaru" src="baca_baru.jpg" grade="hangat" dari={1.1} ke={1.0} asal="40% 55%" />
      </Sequence>
      <Sequence name="Angkat" from={f(MULAI.angkat)} durationInFrames={f(DURASI("angkat"))}>
        <FotoVO id="angkat" src="angkat.jpg" grade="hangat" dari={1.0} ke={1.12} asal="50% 35%" />
      </Sequence>
      <Sequence name="Akhir" from={f(MULAI.akhir)} durationInFrames={f(DURASI("akhir"))}>
        <FotoVO id="akhir" src="akhir.jpg" grade="sedih" dari={1.0} ke={1.6} asal="52% 77%" />
      </Sequence>
      <Sequence name="Tombol" from={f(MULAI.bacaBaru + 1.2)} durationInFrames={f(MULAI.penutup - MULAI.bacaBaru - 1.2)}><AjakanBawah /></Sequence>
      <Sequence name="Penutup" from={f(MULAI.penutup)} durationInFrames={f(DURASI("penutup"))}><Penutup /></Sequence>
      <Sequence name="Logo" durationInFrames={TOTAL}><LogoKecil dur={acc + 1} /></Sequence>

      {/* Narasi */}
      {ADEGAN.filter((a) => a.vo).map((a) => (
        <Sequence key={a.id} name={`VO ${a.vo}`} from={f(MULAI[a.id] + a.voAt)} durationInFrames={f(VO_DUR[a.vo!] + 0.2)} layout="none">
          <Audio src={v2(`${a.vo}.wav`)} />
        </Sequence>
      ))}
      {/* Musik bagian sedih: intro piano "Silent Descent", hilang di cliffhanger */}
      <Sequence name="Musik sedih" durationInFrames={f(akhirCliff)} layout="none">
        <Audio src={v2("bgm.mp3")} trimBefore={f(KONTEN.musikSedihMulai)} volume={(fr) => {
          const d = fr / FPS;
          return tekanMusik(d, 1.0, 0.55) * interpolate(d, [MULAI.cliff + 0.9, MULAI.cliff + 2.1], [1, 0], clamp);
        }} />
      </Sequence>
      {/* Transisi: tarikan napas lalu hentakan lembut tepat saat mushaf baru tiba */}
      <Sequence name="SFX transisi" from={f(tiba - 1.2)} durationInFrames={f(3.7)} layout="none">
        <Audio src={v2("transisi.wav")} volume={0.55} />
      </Sequence>
      {/* Musik bagian harapan: puncak "Silent Descent" */}
      <Sequence name="Musik harapan" from={f(tiba)} durationInFrames={f(total - tiba)} layout="none">
        <Audio src={v2("bgm.mp3")} trimBefore={f(KONTEN.musikHarapanMulai)} volume={(fr) => {
          const d = tiba + fr / FPS;
          let v = tekanMusik(d, 0.42, 0.2);
          // Jeda tanpa narasi: musik dibiarkan naik.
          v *= interpolate(d, [senangA - 0.3, senangA + 0.4, senangB - 0.4, senangB + 0.3], [1, 1.45, 1.45, 1], clamp);
          const awal = interpolate(fr, [0, 8], [0.6, 1], clamp);
          const akhir = interpolate(d, [total - 1.4, total], [1, 0], clamp);
          const naik = interpolate(d, [MULAI.penutup, MULAI.penutup + 0.5], [1, 1.35], clamp);
          return v * awal * akhir * naik;
        }} />
      </Sequence>
    </AbsoluteFill>
  );
};
