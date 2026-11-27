import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pptxgenjs", "sharp", "jszip", "@napi-rs/canvas", "pdfjs-dist", "ffmpeg-static"],
};

export default nextConfig;
