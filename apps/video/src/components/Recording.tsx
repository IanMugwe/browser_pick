import { AbsoluteFill, OffthreadVideo, staticFile } from "remotion";
import { brand } from "../theme";

/**
 * A screen recording from `apps/video/public/`. Until the file is recorded
 * and named in `src/Root.tsx` (`recordings`), an obvious slate says what to
 * record, so a missing clip can't slip into a render unnoticed.
 */
export function Recording({ file, needed }: { file: string | null; needed: string }) {
  if (file) {
    return (
      <AbsoluteFill>
        <OffthreadVideo
          src={staticFile(file)}
          muted
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        padding: 80,
        background: "repeating-linear-gradient(45deg, #1c1c1e 0 40px, #232326 40px 80px)",
        color: brand.text,
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 34, fontWeight: 700, color: brand.orange, letterSpacing: 2 }}>
        RECORDING NEEDED
      </div>
      <div style={{ marginTop: 20, fontSize: 40, maxWidth: 1200, lineHeight: 1.3 }}>{needed}</div>
      <div style={{ marginTop: 24, fontSize: 26, color: brand.muted }}>
        Save it in apps/video/public/ and set its name in src/Root.tsx
      </div>
    </AbsoluteFill>
  );
}
