"""Build the home page clips, posters and per-slot person tracks.

Setup and run from the repo root:
  uv venv --python 3.12 scripts/tracking/.venv
  uv pip install --python scripts/tracking/.venv torch torchvision --index-url https://download.pytorch.org/whl/cu128
  uv pip install --python scripts/tracking/.venv -r scripts/tracking/requirements.txt
  scripts/tracking/.venv/Scripts/python.exe scripts/tracking/build_media.py
  scripts/tracking/.venv/Scripts/python.exe scripts/tracking/build_media.py --assign-only   # retune slots from cached detections
"""

import argparse
import json
import subprocess
from dataclasses import dataclass
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from ultralytics import YOLO

REPO_ROOT = Path(__file__).resolve().parents[2]
TRACKING_DIR = REPO_ROOT / "scripts" / "tracking"
CACHE_DIR = TRACKING_DIR / "cache"
OUTPUT_DIR = REPO_ROOT / "public" / "media"
MODEL_PATH = TRACKING_DIR / "yolo11m.pt"
FPS = 30
SLOT_ASPECTS = (1.8, 1.3, 0.7, 1.3, 1.5, 0.5, 1.0, 1.5, 0.5, 1.8, 1.3)
CROP_HEIGHT_FACTOR = 1.15
MIN_SEGMENT_FRAMES = 30
MAX_OVERLAP_FRACTION = 0.25
MAX_GAP_FRAMES = 15
CONTINUATION_DISTANCE_FACTOR = 1.0
CONTINUATION_WINDOW_FRAMES = 15
SMOOTHING_WINDOW = 15
DETECTION_IMAGE_SIZE = 1280
DETECTION_CONFIDENCE = 0.2


@dataclass(frozen=True)
class ClipSpec:
    clip_id: str
    source: Path
    start_seconds: float
    duration_seconds: float
    output_width: int
    min_person_height: float  # fraction of frame height


CLIPS = (
    ClipSpec("crossing", REPO_ROOT / "media" / "source" / "12476940_1920_1080_30fps.mp4", 16.0, 20.0, 1920, 0.05),
    ClipSpec("station", REPO_ROOT / "media" / "source" / "20660921-hd_1920_1080_30fps.mp4", 1.0, 20.0, 1280, 0.07),
)

Box = tuple[float, float, float, float]
Rect = tuple[float, float, float, float]
Track = dict[int, Box]


@dataclass(frozen=True)
class Segment:
    track_index: int
    start_frame: int
    end_frame: int


def encode_clip(spec: ClipSpec) -> Path:
    if not spec.source.exists():
        raise FileNotFoundError(spec.source)
    output = OUTPUT_DIR / f"{spec.clip_id}.mp4"
    subprocess.run([
        imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-ss", str(spec.start_seconds),
        "-i", str(spec.source), "-t", str(spec.duration_seconds), "-an",
        "-vf", f"fps=30,scale={spec.output_width}:-2", "-c:v", "libx264",
        "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(output),
    ], check=True)
    return output


def write_poster(clip_path: Path, poster_path: Path) -> None:
    subprocess.run([
        imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-i", str(clip_path),
        "-frames:v", "1", "-q:v", "3", "-update", "1", str(poster_path),
    ], check=True)


def detect_tracks(clip_path: Path) -> tuple[dict[int, Track], int, int, int]:
    model = YOLO(str(MODEL_PATH))
    tracks: dict[int, Track] = {}
    frame_width = 0
    frame_height = 0
    frame_count = 0
    results = model.track(
        source=str(clip_path), stream=True, persist=True, classes=[0],
        tracker="bytetrack.yaml", imgsz=DETECTION_IMAGE_SIZE,
        conf=DETECTION_CONFIDENCE, verbose=False,
    )
    for frame_index, result in enumerate(results):
        frame_height, frame_width = result.orig_shape
        frame_count = frame_index + 1
        boxes = result.boxes
        if boxes.id is None:
            continue
        for track_id, coordinates in zip(boxes.id.tolist(), boxes.xyxy.tolist()):
            box: Box = tuple(float(value) for value in coordinates)
            tracks.setdefault(int(track_id), {})[frame_index] = box
    return tracks, frame_width, frame_height, frame_count


def save_detections(path: Path, tracks: dict[int, Track], frame_width: int, frame_height: int, frame_count: int) -> None:
    data = {"width": frame_width, "height": frame_height, "frameCount": frame_count, "tracks": tracks}
    with path.open("w", encoding="utf-8") as file:
        json.dump(data, file, separators=(",", ":"))


def load_detections(path: Path) -> tuple[dict[int, Track], int, int, int]:
    with path.open("r", encoding="utf-8") as file:
        data = json.load(file)
    tracks: dict[int, Track] = {
        int(track_id): {int(frame): tuple(box) for frame, box in track.items()}
        for track_id, track in data["tracks"].items()
    }
    return tracks, data["width"], data["height"], data["frameCount"]


def split_and_fill_gaps(raw: dict[int, Track]) -> list[Track]:
    tracks: list[Track] = []
    for track_id in sorted(raw):
        current: Track = {}
        previous_frame: int | None = None
        previous_box: Box | None = None
        for frame, box in sorted(raw[track_id].items()):
            if previous_frame is not None and previous_box is not None:
                gap = frame - previous_frame - 1
                if gap > MAX_GAP_FRAMES:
                    tracks.append(current)
                    current = {}
                else:
                    for offset in range(1, gap + 1):
                        fraction = offset / (gap + 1)
                        interpolated: Box = tuple(
                            start + (end - start) * fraction
                            for start, end in zip(previous_box, box)
                        )
                        current[previous_frame + offset] = interpolated
            current[frame] = box
            previous_frame = frame
            previous_box = box
        if current:
            tracks.append(current)
    return tracks


def box_center(box: Box) -> tuple[float, float, float]:
    x1, y1, x2, y2 = box
    return (x1 + x2) / 2, (y1 + y2) / 2, y2 - y1


def crop_rect(box: Box, aspect: float) -> Rect:
    x1, y1, x2, y2 = box
    height = (y2 - y1) * CROP_HEIGHT_FACTOR
    width = height * aspect
    return ((x1 + x2 - width) / 2, (y1 + y2 - height) / 2, width, height)


def is_eligible(box: Box, aspect: float, frame_width: int, frame_height: int, min_person_height: float) -> bool:
    x1, y1, x2, y2 = box
    _, _, width, height = crop_rect(box, aspect)
    return (
        y2 - y1 >= min_person_height * frame_height
        and x1 >= 0 and y1 >= 0
        and x2 <= frame_width and y2 <= frame_height
        and width <= frame_width and height <= frame_height
    )


def eligible_run_lengths(track: Track, aspect: float, frame_count: int, frame_width: int, frame_height: int, min_person_height: float) -> np.ndarray:
    runs = np.zeros(frame_count, dtype=int)
    next_run = 0
    for frame in range(frame_count - 1, -1, -1):
        box = track.get(frame)
        if box is not None and is_eligible(box, aspect, frame_width, frame_height, min_person_height):
            next_run += 1
        else:
            next_run = 0
        runs[frame] = next_run
    return runs


def overlap_fraction(a: Rect, b: Rect) -> float:
    width = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])
    height = min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
    if width <= 0 or height <= 0:
        return 0.0
    return width * height / min(a[2] * a[3], b[2] * b[3])


def assign_slots(tracks: list[Track], frame_count: int, frame_width: int, frame_height: int, min_person_height: float) -> list[list[Segment]]:
    runs = {
        (index, aspect): eligible_run_lengths(track, aspect, frame_count, frame_width, frame_height, min_person_height)
        for index, track in enumerate(tracks) for aspect in set(SLOT_ASPECTS)
    }
    present: list[list[int]] = [[] for _ in range(frame_count)]
    for index, track in enumerate(tracks):
        for frame in track:
            present[frame].append(index)
    segments: list[list[Segment]] = [[] for _ in SLOT_ASPECTS]
    active: list[Segment | None] = [None for _ in SLOT_ASPECTS]
    assigned_frames: list[int] = [0 for _ in SLOT_ASPECTS]
    last_seen: list[tuple[int, tuple[float, float, float]] | None] = [None for _ in SLOT_ASPECTS]
    used: set[int] = set()
    for frame in range(frame_count):
        for slot, segment in enumerate(active):
            if segment is not None and segment.end_frame == frame:
                last_seen[slot] = (frame - 1, box_center(tracks[segment.track_index][frame - 1]))
                active[slot] = None
        busy = {segment.track_index for segment in active if segment is not None}
        active_rects = [
            crop_rect(tracks[segment.track_index][frame], SLOT_ASPECTS[slot])
            for slot, segment in enumerate(active) if segment is not None
        ]
        free_slots = [slot for slot, segment in enumerate(active) if segment is None]
        for slot in sorted(free_slots, key=lambda slot: (assigned_frames[slot], slot)):
            aspect = SLOT_ASPECTS[slot]
            candidates = [index for index in present[frame] if index not in busy and runs[index, aspect][frame] >= 1]
            best_index: int | None = None
            previous = last_seen[slot]
            if previous is not None and frame - previous[0] <= CONTINUATION_WINDOW_FRAMES:
                last_x, last_y, last_height = previous[1]
                distances = []
                for index in candidates:
                    cx, cy, _ = box_center(tracks[index][frame])
                    distance = ((cx - last_x) ** 2 + (cy - last_y) ** 2) ** 0.5
                    if distance <= CONTINUATION_DISTANCE_FACTOR * last_height:
                        distances.append((distance, index))
                if distances:
                    best_index = min(distances)[1]
            if best_index is None:
                non_overlapping = [
                    index for index in candidates
                    if all(overlap_fraction(crop_rect(tracks[index][frame], aspect), other) <= MAX_OVERLAP_FRACTION for other in active_rects)
                ]
                preferred = [index for index in non_overlapping if index not in used and runs[index, aspect][frame] >= MIN_SEGMENT_FRAMES]
                tier = preferred or non_overlapping or candidates
                if tier:
                    best_index = min(tier, key=lambda index: (-runs[index, aspect][frame], index))
            if best_index is not None:
                best_run = int(runs[best_index, aspect][frame])
                best_rect = crop_rect(tracks[best_index][frame], aspect)
                segment = Segment(best_index, frame, frame + best_run)
                segments[slot].append(segment)
                active[slot] = segment
                assigned_frames[slot] += segment.end_frame - segment.start_frame
                used.add(best_index)
                busy.add(best_index)
                active_rects.append(best_rect)
    return segments


def build_slot_frames(tracks: list[Track], segments_per_slot: list[list[Segment]], frame_count: int, frame_width: int, frame_height: int) -> list[list[list[float]]]:
    slot_frames: list[list[list[float]]] = []
    for slot, segments in enumerate(segments_per_slot):
        centers_x = np.zeros(frame_count)
        centers_y = np.zeros(frame_count)
        heights = np.zeros(frame_count)
        covered = np.zeros(frame_count, dtype=bool)
        for segment in segments:
            for frame in range(segment.start_frame, segment.end_frame):
                centers_x[frame], centers_y[frame], heights[frame] = box_center(tracks[segment.track_index][frame])
                covered[frame] = True
        for frame in range(frame_count):
            if not covered[frame]:
                raise RuntimeError(f"slot {slot} has no person at frame {frame}")
        half = SMOOTHING_WINDOW // 2
        weights = np.ones(SMOOTHING_WINDOW) / SMOOTHING_WINDOW
        centers_x = np.convolve(np.pad(centers_x, half, mode="edge"), weights, mode="valid")
        centers_y = np.convolve(np.pad(centers_y, half, mode="edge"), weights, mode="valid")
        heights = np.convolve(np.pad(heights, half, mode="edge"), weights, mode="valid")
        frames: list[list[float]] = []
        for cx, cy, height in zip(centers_x, centers_y, heights):
            h = height * CROP_HEIGHT_FACTOR
            w = h * SLOT_ASPECTS[slot]
            x = np.clip(cx - w / 2, 0, frame_width - w)
            y = np.clip(cy - h / 2, 0, frame_height - h)
            frames.append([round(float(value), 4) for value in (x / frame_width, y / frame_height, w / frame_width, h / frame_height)])
        slot_frames.append(frames)
    return slot_frames


def write_tracks_json(spec: ClipSpec, frame_width: int, frame_height: int, frame_count: int, slot_frames: list[list[list[float]]]) -> Path:
    output = OUTPUT_DIR / f"{spec.clip_id}.tracks.json"
    data = {
        "id": spec.clip_id,
        "src": f"/media/{spec.clip_id}.mp4",
        "poster": f"/media/{spec.clip_id}-poster.jpg",
        "width": frame_width,
        "height": frame_height,
        "fps": FPS,
        "frameCount": frame_count,
        "slots": [{"aspect": aspect, "frames": slot_frames[index]} for index, aspect in enumerate(SLOT_ASPECTS)],
    }
    with output.open("w", encoding="utf-8") as file:
        json.dump(data, file, separators=(",", ":"))
    return output


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--assign-only", action="store_true", help="Reuse cached detections; skip encoding and detection")
    args = parser.parse_args()
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    if not args.assign_only:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
    for spec in CLIPS:
        cache_path = CACHE_DIR / f"{spec.clip_id}.detections.json"
        if args.assign_only:
            raw_tracks, width, height, frame_count = load_detections(cache_path)
        else:
            clip_path = encode_clip(spec)
            write_poster(clip_path, OUTPUT_DIR / f"{spec.clip_id}-poster.jpg")
            raw_tracks, width, height, frame_count = detect_tracks(clip_path)
            save_detections(cache_path, raw_tracks, width, height, frame_count)
        tracks = split_and_fill_gaps(raw_tracks)
        segments = assign_slots(tracks, frame_count, width, height, spec.min_person_height)
        slot_frames = build_slot_frames(tracks, segments, frame_count, width, height)
        write_tracks_json(spec, width, height, frame_count, slot_frames)
        print(f"{spec.clip_id}: {frame_count} frames, {len(tracks)} tracks")
        for slot, aspect in enumerate(SLOT_ASPECTS):
            coverage = sum(frame is not None for frame in slot_frames[slot]) / frame_count * 100
            print(f"  slot {slot} aspect {aspect}: {len(segments[slot])} segments, {coverage:.1f}% covered")


if __name__ == "__main__":
    main()
