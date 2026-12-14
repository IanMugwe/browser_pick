import { AbsoluteFill, OffthreadVideo, staticFile } from "remotion";

/** A screen recording from `apps/video/public/`, filling the frame. */
export function Recording({ file }: { file: string }) {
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
