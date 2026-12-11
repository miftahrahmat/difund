import { ErrorBox } from "../ErrorBox";

/** Galat satu bagian bahan; pesan sudah disaring safeMessage di server. */
export function SectionError({ error }: { error: string }) {
  return (
    <div className="px-5 pb-5">
      <ErrorBox>Bagian ini gagal dimuat: {error}</ErrorBox>
    </div>
  );
}
