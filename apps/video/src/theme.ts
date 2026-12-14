import type { CSSProperties } from "react";

/** Brand colours for the video (matching the icon brief in docs/marketing). */
export const brand = {
  night: "#0b1026",
  indigo: "#1b1f5e",
  blue: "#0a84ff",
  orange: "#ff9f0a",
  violet: "#bf5af2",
  text: "#f5f5f7",
  muted: "#a1a1a6",
};

export const font =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif';

/**
 * The app's dark-mode colours (apps/desktop/src/styles/global.css). Set on
 * the window element so the real components render in dark mode whatever
 * the renderer's colour scheme is.
 */
export const appDarkMode = {
  "--color-bg": "#1e1e1e",
  "--color-surface": "#2a2a2a",
  "--color-text": "#f5f5f7",
  "--color-text-secondary": "#a1a1a6",
  "--color-border": "rgb(255 255 255 / 0.12)",
  "--color-selected": "rgb(10 132 255 / 0.25)",
  "--color-error": "#ff6961",
  colorScheme: "dark",
  color: "var(--color-text)",
  background: "var(--color-bg)",
} as CSSProperties;
