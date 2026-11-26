"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSlotRectAtTime } from "@/lib/tracking/rect-at-time";
import { paintTile, positionHole } from "./frame-painters";
import { type LoadedClip, loadStoryClips } from "./load-story-clips";
import { StorySentence } from "./StorySentence";
import { STORY_CLIPS } from "./story-content";
import { VideoStage } from "./VideoStage";

export default function PeopleStory() {
  const [clips, setClips] = useState<LoadedClip[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [needsUserStart, setNeedsUserStart] = useState<boolean>(false);

  const activeIndexRef = useRef<number>(0);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const tileRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const holeRefs = useRef<(HTMLDivElement | null)[]>([]);

  const registerVideo = useCallback(
    (index: number, video: HTMLVideoElement | null) => {
      videoRefs.current[index] = video;
    },
    [],
  );

  const registerTile = useCallback(
    (index: number, canvas: HTMLCanvasElement | null) => {
      tileRefs.current[index] = canvas;
    },
    [],
  );

  const registerHole = useCallback(
    (index: number, hole: HTMLDivElement | null) => {
      holeRefs.current[index] = hole;
    },
    [],
  );

  const playClip = useCallback((index: number) => {
    const video = videoRefs.current[index];
    if (video === null || video === undefined) {
      throw new Error(`Video ${index} is not mounted`);
    }
    video.currentTime = 0;
    video.play().catch((playError: unknown) => {
      if (
        playError instanceof DOMException &&
        playError.name === "NotAllowedError"
      ) {
        setNeedsUserStart(true);
        return;
      }
      setError(
        playError instanceof Error ? playError.message : String(playError),
      );
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadStoryClips(STORY_CLIPS, controller.signal)
      .then(setClips)
      .catch((loadError: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setError(
          loadError instanceof Error ? loadError.message : String(loadError),
        );
      });
    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (clips === null) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    playClip(0);
  }, [clips, playClip]);

  useEffect(() => {
    if (clips === null) {
      return;
    }
    let frameId = 0;
    const tick = () => {
      const index = activeIndexRef.current;
      const video = videoRefs.current[index];
      if (
        video !== null &&
        video !== undefined &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
      ) {
        const clip = clips[index];
        const slots = clip.track.slots;
        const fps = clip.track.fps;
        const currentTime = video.currentTime;
        for (let i = 0; i < slots.length; i += 1) {
          const rect = getSlotRectAtTime(slots[i], currentTime, fps);
          const hole = holeRefs.current[i];
          if (hole !== null && hole !== undefined) {
            positionHole(hole, rect);
          }
          const tile = tileRefs.current[i];
          if (tile !== null && tile !== undefined) {
            paintTile(tile, video, rect);
          }
        }
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [clips]);

  const handleClipEnded = useCallback(
    (index: number) => {
      if (clips === null) {
        return;
      }
      const next = (index + 1) % clips.length;
      activeIndexRef.current = next;
      setActiveIndex(next);
      playClip(next);
    },
    [clips, playClip],
  );

  const handleStart = useCallback(() => {
    setNeedsUserStart(false);
    playClip(activeIndexRef.current);
  }, [playClip]);

  return (
    <main className="flex h-svh flex-col overflow-hidden bg-panel text-foreground">
      <section className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 py-6 sm:px-8">
        {error !== null ? (
          <p role="alert" className="text-center text-sm">
            {error}
          </p>
        ) : clips !== null ? (
          <StorySentence
            key={clips[activeIndex].track.id}
            chunks={clips[activeIndex].chunks}
            aspects={clips[activeIndex].track.slots.map((slot) => slot.aspect)}
            registerTile={registerTile}
          />
        ) : null}
      </section>
      {clips !== null ? (
        <VideoStage
          clips={clips}
          activeIndex={activeIndex}
          needsUserStart={needsUserStart}
          registerVideo={registerVideo}
          registerHole={registerHole}
          onClipEnded={handleClipEnded}
          onStart={handleStart}
        />
      ) : (
        <section className="min-h-0 flex-1 bg-panel" />
      )}
    </main>
  );
}
