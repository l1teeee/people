import type { NormalizedRect, TrackSlot } from "./types";

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function lerp(start: number, end: number, progress: number): number {
  return start + (end - start) * progress;
}

export function getSlotRectAtTime(
  slot: TrackSlot,
  timeSeconds: number,
  fps: number,
): NormalizedRect | null {
  const lastFrame = slot.frames.length - 1;
  if (lastFrame < 0) {
    return null;
  }
  const position = clamp(timeSeconds * fps, 0, lastFrame);
  const index = Math.floor(position);
  const current = slot.frames[index];
  if (current === null) {
    return null;
  }
  const next = slot.frames[Math.min(index + 1, lastFrame)] ?? current;
  const progress = position - index;

  return {
    x: lerp(current[0], next[0], progress),
    y: lerp(current[1], next[1], progress),
    width: lerp(current[2], next[2], progress),
    height: lerp(current[3], next[3], progress),
  };
}
