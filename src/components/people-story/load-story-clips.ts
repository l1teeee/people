import { getClipFocus } from "@/lib/tracking/clip-focus";
import { parseTrackClip } from "@/lib/tracking/parse-track-clip";
import type { NormalizedPoint, TrackClip } from "@/lib/tracking/types";
import type { StoryClip } from "./story-content";

export type LoadedClip = {
  track: TrackClip;
  chunks: readonly string[];
  focus: NormalizedPoint;
};

export async function loadStoryClips(
  clips: readonly StoryClip[],
  signal: AbortSignal,
): Promise<LoadedClip[]> {
  return Promise.all(
    clips.map(async (clip) => {
      const response = await fetch(clip.tracksUrl, { signal });
      if (!response.ok) {
        throw new Error(
          `Could not load ${clip.tracksUrl} (HTTP ${response.status})`,
        );
      }
      const track = parseTrackClip(await response.json());
      if (track.slots.length !== clip.chunks.length) {
        throw new Error(
          `${clip.tracksUrl} has ${track.slots.length} slots but the sentence has ${clip.chunks.length} chunks`,
        );
      }
      return { track, chunks: clip.chunks, focus: getClipFocus(track) };
    }),
  );
}
