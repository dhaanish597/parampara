/**
 * Hand skeleton geometry for the episode viewer: MediaPipe 21-landmark topology,
 * a deterministic demo track generator (seeded demo data only), and a canvas drawer.
 */

export interface Keypoint {
  readonly x: number;
  readonly y: number;
}

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const FINGER_ANGLES = [-0.9, -0.35, 0, 0.35, 0.7] as const;
const SEGMENT_LENGTH = 0.055;
const SEGMENTS_PER_FINGER = 4;

/** Deterministic 21-point hand pose for time `tMs`; same input always yields the same output. */
export function demoKeypointFrame(tMs: number, durationMs: number): Keypoint[] {
  const phase = durationMs > 0 ? (tMs / durationMs) * Math.PI * 2 : 0;
  const wrist: Keypoint = { x: 0.5 + 0.12 * Math.sin(phase), y: 0.72 + 0.05 * Math.cos(phase * 2) };
  const pts: Keypoint[] = [wrist];
  FINGER_ANGLES.forEach((base, f) => {
    const curl = 0.25 * (1 + Math.sin(phase * 3 + f));
    let angle = base - Math.PI / 2;
    let { x, y } = wrist;
    for (let s = 0; s < SEGMENTS_PER_FINGER; s++) {
      angle += curl * 0.4;
      x += Math.cos(angle) * SEGMENT_LENGTH;
      y += Math.sin(angle) * SEGMENT_LENGTH;
      pts.push({ x, y });
    }
  });
  return pts;
}

export function drawSkeleton(ctx: CanvasRenderingContext2D, pts: readonly Keypoint[], w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#22d3ee";
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    const pa = pts[a];
    const pb = pts[b];
    if (!pa || !pb) continue;
    ctx.moveTo(pa.x * w, pa.y * h);
    ctx.lineTo(pb.x * w, pb.y * h);
  }
  ctx.stroke();
  ctx.fillStyle = "#f97316";
  for (const p of pts) {
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
