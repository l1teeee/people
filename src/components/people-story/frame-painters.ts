import type { NormalizedRect } from "@/lib/tracking/types";

export function paintTile(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  rect: NormalizedRect | null,
): void {
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("Canvas 2D context is not available");
  }
  const backingWidth = Math.round(canvas.clientWidth * window.devicePixelRatio);
  const backingHeight = Math.round(
    canvas.clientHeight * window.devicePixelRatio,
  );
  if (canvas.width !== backingWidth) {
    canvas.width = backingWidth;
  }
  if (canvas.height !== backingHeight) {
    canvas.height = backingHeight;
  }
  if (rect === null) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  context.drawImage(
    video,
    rect.x * video.videoWidth,
    rect.y * video.videoHeight,
    rect.width * video.videoWidth,
    rect.height * video.videoHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}

export function positionHole(
  hole: HTMLDivElement,
  rect: NormalizedRect | null,
): void {
  if (rect === null) {
    hole.style.display = "none";
    return;
  }
  hole.style.display = "block";
  hole.style.left = `${rect.x * 100}%`;
  hole.style.top = `${rect.y * 100}%`;
  hole.style.width = `${rect.width * 100}%`;
  hole.style.height = `${rect.height * 100}%`;
}
