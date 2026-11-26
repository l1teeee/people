import { coverFrameStyle } from "./cover-frame-style";
import type { LoadedClip } from "./load-story-clips";

type VideoStageProps = {
  clips: readonly LoadedClip[];
  activeIndex: number;
  needsUserStart: boolean;
  registerVideo: (index: number, video: HTMLVideoElement | null) => void;
  registerHole: (index: number, hole: HTMLDivElement | null) => void;
  onClipEnded: (index: number) => void;
  onStart: () => void;
};

export function VideoStage({
  clips,
  activeIndex,
  needsUserStart,
  registerVideo,
  registerHole,
  onClipEnded,
  onStart,
}: VideoStageProps) {
  return (
    <section className="relative min-h-0 flex-1 overflow-hidden bg-panel [container-type:size]">
      {clips.map((clip, index) => (
        <div
          key={clip.track.id}
          className={`absolute transition-opacity duration-300 ${
            index === activeIndex ? "opacity-100" : "opacity-0"
          }`}
          style={coverFrameStyle(
            clip.track.width / clip.track.height,
            clip.focus,
          )}
        >
          <video
            ref={(video) => {
              registerVideo(index, video);
            }}
            src={clip.track.src}
            poster={clip.track.poster}
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
            onEnded={() => onClipEnded(index)}
            className="absolute inset-0 h-full w-full object-cover"
          />
          {index === activeIndex &&
            clip.track.slots.map((_, slotIndex) => (
              <div
                key={`${clip.track.id}-${slotIndex}`}
                ref={(hole) => {
                  registerHole(slotIndex, hole);
                }}
                className="absolute hidden border-2 border-panel bg-panel/15"
              />
            ))}
        </div>
      ))}
      {needsUserStart && (
        <button
          type="button"
          onClick={onStart}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-panel px-6 py-3 text-sm font-semibold text-foreground hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-panel"
        >
          Play
        </button>
      )}
    </section>
  );
}
