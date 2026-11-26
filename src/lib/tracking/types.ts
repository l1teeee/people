export type NormalizedRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type NormalizedPoint = { x: number; y: number };

export type TrackFrame = readonly [number, number, number, number] | null;

export type TrackSlot = {
  aspect: number;
  frames: readonly TrackFrame[];
};

export type TrackClip = {
  id: string;
  src: string;
  poster: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  slots: readonly TrackSlot[];
};
