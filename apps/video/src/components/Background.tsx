import { AbsoluteFill } from "remotion";
import { brand } from "../theme";

/** Deep indigo gradient with a faint grid, as in the icon brief. */
export function Background() {
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse at 30% 20%, ${brand.indigo} 0%, ${brand.night} 70%)`,
      }}
    >
      <AbsoluteFill
        style={{
          backgroundImage:
            "linear-gradient(rgb(255 255 255 / 0.035) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.035) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
    </AbsoluteFill>
  );
}
