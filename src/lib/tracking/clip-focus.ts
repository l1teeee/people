import type { NormalizedPoint, TrackClip } from "./types";

export function getClipFocus(track: TrackClip): NormalizedPoint {
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (const slot of track.slots) {
    for (const frame of slot.frames) {
      if (frame !== null) {
        sumX += frame[0] + frame[2] / 2;
        sumY += frame[1] + frame[3] / 2;
        count += 1;
      }
    }
  }

  if (count === 0) {
    throw new Error(`Clip ${track.id} has no tracked frames`);
  }

  return {
    x: sumX / count,
    y: sumY / count,
  };
}
