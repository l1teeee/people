import type { TrackClip, TrackFrame, TrackSlot } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonEmptyString(
  record: Record<string, unknown>,
  field: string,
): string {
  const value = record[field];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Invalid ${field}: expected non-empty string`);
  }
  return value;
}

function readPositiveNumber(
  record: Record<string, unknown>,
  field: string,
): number {
  const value = record[field];
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid ${field}: expected finite number > 0`);
  }
  return value;
}

function parseFrame(value: unknown, path: string): TrackFrame {
  if (value === null) {
    return null;
  }
  if (!Array.isArray(value) || value.length !== 4) {
    throw new Error(`Invalid ${path}: expected null or array of 4 numbers`);
  }
  const [x, y, width, height] = value;
  if (
    typeof x !== "number" ||
    !Number.isFinite(x) ||
    typeof y !== "number" ||
    !Number.isFinite(y) ||
    typeof width !== "number" ||
    !Number.isFinite(width) ||
    typeof height !== "number" ||
    !Number.isFinite(height)
  ) {
    throw new Error(`Invalid ${path}: expected 4 finite numbers`);
  }
  return [x, y, width, height];
}

function parseSlot(
  value: unknown,
  slotIndex: number,
  frameCount: number,
): TrackSlot {
  const slotPath = `slots[${slotIndex}]`;
  if (!isRecord(value)) {
    throw new Error(`Invalid ${slotPath}: expected object`);
  }
  const aspect = value.aspect;
  if (typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0) {
    throw new Error(`Invalid ${slotPath}.aspect: expected finite number > 0`);
  }
  const rawFrames = value.frames;
  if (!Array.isArray(rawFrames) || rawFrames.length !== frameCount) {
    throw new Error(
      `Invalid ${slotPath}.frames: expected array of length ${frameCount}`,
    );
  }
  const frames: TrackFrame[] = rawFrames.map((frame, frameIndex) =>
    parseFrame(frame, `${slotPath}.frames[${frameIndex}]`),
  );
  return { aspect, frames };
}

export function parseTrackClip(value: unknown): TrackClip {
  if (!isRecord(value)) {
    throw new Error("Invalid root: expected object");
  }
  const id = readNonEmptyString(value, "id");
  const src = readNonEmptyString(value, "src");
  const poster = readNonEmptyString(value, "poster");
  const width = readPositiveNumber(value, "width");
  const height = readPositiveNumber(value, "height");
  const fps = readPositiveNumber(value, "fps");
  const frameCount = readPositiveNumber(value, "frameCount");

  const rawSlots = value.slots;
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) {
    throw new Error("Invalid slots: expected non-empty array");
  }

  const slots: TrackSlot[] = rawSlots.map((slot, index) =>
    parseSlot(slot, index, frameCount),
  );

  return {
    id,
    src,
    poster,
    width,
    height,
    fps,
    frameCount,
    slots,
  };
}
