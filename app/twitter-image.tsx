import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "ZERLAY: Stop procrastinating. Start executing.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

export default async function OgImage() {
  const svg = await readFile(join(process.cwd(), "public/z-logo.svg"), "utf8");
  const logo = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72,
        backgroundColor: "#121815", backgroundImage: "radial-gradient(circle at 85% 10%, rgba(139,169,154,0.45), rgba(18,24,21,0) 60%)", color: "#f7f8f4" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 20, background: "#000", border: "1px solid rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} width={46} height={46} alt="" />
          </div>
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 10 }}>ZERLAY</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 78, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>Stop procrastinating.</div>
          <div style={{ fontSize: 78, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2, color: "#b9a9fb" }}>Start executing.</div>
          <div style={{ marginTop: 28, fontSize: 30, color: "#9d9184" }}>Your AI-powered productivity companion</div>
        </div>
      </div>
    ),
    size,
  );
}
