import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Batas bawaan 1 MB menolak logo 2 MB sebelum sampai ke action; batas 2 MB dijaga oleh kode kita.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};

export default nextConfig;
