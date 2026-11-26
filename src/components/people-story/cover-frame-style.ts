import type { CSSProperties } from "react";
import type { NormalizedPoint } from "@/lib/tracking/types";

// Reproduces object-fit cover centered on the focus point with the video's exact aspect, so percent-positioned holes stay aligned; the 1px bleed on every side hides sub-pixel gaps at the section edges.
export function coverFrameStyle(
  aspect: number,
  focus: NormalizedPoint,
): CSSProperties {
  const width = `max(calc(100cqw + 2px), calc((100cqh + 2px) * ${aspect}))`;
  const height = `calc(${width} / ${aspect})`;
  return {
    width,
    height,
    left: `clamp(calc(100cqw - ${width} + 1px), calc(50cqw - ${width} * ${focus.x}), -1px)`,
    top: `clamp(calc(100cqh - ${height} + 1px), calc(50cqh - ${height} * ${focus.y}), -1px)`,
  };
}
