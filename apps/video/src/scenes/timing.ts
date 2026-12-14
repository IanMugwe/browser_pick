/** The part of `text` typed by `frame`, starting at `start`, one character every `every` frames. */
export function typed(text: string, frame: number, start: number, every = 5): string {
  const n = Math.floor((frame - start) / every);
  return text.slice(0, Math.max(0, Math.min(text.length, n)));
}
