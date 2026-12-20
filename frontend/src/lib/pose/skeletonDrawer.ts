import type { FormGrade } from "./types";

export interface DrawPoseOverlayOptions {
  videoWidth: number;
  videoHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  grade: FormGrade;
  isPaddedSquare?: boolean;
  mirrored?: boolean;
  primaryAngle?: number;
}

const CONFIDENCE_THRESHOLD = 0.3;

// COCO-17 body skeleton edges (omitting cluttered eye-to-eye lines for cleaner athletic look)
const SKELETON_EDGES: readonly [number, number][] = [
  [5, 6],   // shoulders
  [5, 7],   // left upper arm
  [7, 9],   // left forearm
  [6, 8],   // right upper arm
  [8, 10],  // right forearm
  [5, 11],  // left torso
  [6, 12],  // right torso
  [11, 12], // hips
  [11, 13], // left thigh
  [13, 15], // left shin
  [12, 14], // right thigh
  [14, 16], // right shin
];

// Articulation joints checked in priority order when positioning the angle badge
const ANGLE_ANCHOR_CANDIDATES = [7, 8, 13, 14, 11, 12] as const;

interface Palette {
  stroke: string;
  glow: string;
  dotCore: string;
  badgeBorder: string;
}

function getGradePalette(grade: FormGrade): Palette {
  switch (grade) {
    case "GOOD":
      return {
        stroke: "#34d399", // emerald-400
        glow: "rgba(52, 211, 153, 0.5)",
        dotCore: "#ecfdf5",
        badgeBorder: "rgba(52, 211, 153, 0.75)",
      };
    case "BAD":
      return {
        stroke: "#fb7185", // rose-400
        glow: "rgba(251, 113, 133, 0.5)",
        dotCore: "#fff1f2",
        badgeBorder: "rgba(251, 113, 133, 0.75)",
      };
    default:
      return {
        stroke: "#a78bfa", // violet-400
        glow: "rgba(167, 139, 250, 0.5)",
        dotCore: "#f5f3ff",
        badgeBorder: "rgba(167, 139, 250, 0.75)",
      };
  }
}

/**
 * Draw glowing athletic skeleton overlay aligned 1:1 to an `object-cover` video element.
 * Supports both MediaPipe normalized coordinates and backend MoveNet padded-square coordinates.
 */
export function drawPoseOverlay(
  ctx: CanvasRenderingContext2D,
  keypoints: number[][],
  options: DrawPoseOverlayOptions
): void {
  const {
    videoWidth,
    videoHeight,
    canvasWidth,
    canvasHeight,
    grade,
    isPaddedSquare = false,
    mirrored = false,
    primaryAngle,
  } = options;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (
    !keypoints ||
    keypoints.length < 17 ||
    videoWidth <= 0 ||
    videoHeight <= 0 ||
    canvasWidth <= 0 ||
    canvasHeight <= 0
  ) {
    return;
  }

  // Compute object-cover transform from video space -> canvas space
  const scale = Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight);
  const renderedWidth = videoWidth * scale;
  const renderedHeight = videoHeight * scale;
  const offsetX = (canvasWidth - renderedWidth) / 2;
  const offsetY = (canvasHeight - renderedHeight) / 2;

  const side = Math.max(videoWidth, videoHeight);
  const padX = (side - videoWidth) / 2;
  const padY = (side - videoHeight) / 2;

  const points: Array<{ x: number; y: number; conf: number }> = new Array(17);
  for (let i = 0; i < 17; i++) {
    const kp = keypoints[i];
    if (!kp || kp.length < 3) {
      points[i] = { x: 0, y: 0, conf: 0 };
      continue;
    }

    const vx = isPaddedSquare ? kp[1] * side - padX : kp[1] * videoWidth;
    const vy = isPaddedSquare ? kp[0] * side - padY : kp[0] * videoHeight;

    let cx = vx * scale + offsetX;
    const cy = vy * scale + offsetY;
    if (mirrored) {
      cx = canvasWidth - cx;
    }

    points[i] = { x: cx, y: cy, conf: kp[2] };
  }

  const palette = getGradePalette(grade);
  const lineScale = Math.max(0.85, Math.min(1.5, Math.min(canvasWidth, canvasHeight) / 480));

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Pass 1: outer athletic neon glow
  ctx.strokeStyle = palette.glow;
  ctx.lineWidth = 8 * lineScale;
  ctx.shadowColor = palette.stroke;
  ctx.shadowBlur = 14 * lineScale;

  for (const [a, b] of SKELETON_EDGES) {
    const pa = points[a];
    const pb = points[b];
    if (pa.conf < CONFIDENCE_THRESHOLD || pb.conf < CONFIDENCE_THRESHOLD) {
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  // Pass 2: crisp inner bone core
  ctx.shadowBlur = 0;
  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = 3 * lineScale;

  for (const [a, b] of SKELETON_EDGES) {
    const pa = points[a];
    const pb = points[b];
    if (pa.conf < CONFIDENCE_THRESHOLD || pb.conf < CONFIDENCE_THRESHOLD) {
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  // Pass 3: layered joint dots (skip eyes/ears 1..4 to keep face clean)
  for (let i = 0; i < 17; i++) {
    if (i >= 1 && i <= 4) continue;
    const p = points[i];
    if (p.conf < CONFIDENCE_THRESHOLD) continue;

    const outerRadius = (i === 0 ? 5.5 : 6.5) * lineScale;
    const innerRadius = (i === 0 ? 2.5 : 3.2) * lineScale;

    // Outer glow halo
    ctx.beginPath();
    ctx.arc(p.x, p.y, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = palette.glow;
    ctx.fill();

    // Solid colored ring
    ctx.beginPath();
    ctx.arc(p.x, p.y, outerRadius * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = palette.stroke;
    ctx.fill();

    // Crisp bright center
    ctx.beginPath();
    ctx.arc(p.x, p.y, innerRadius, 0, Math.PI * 2);
    ctx.fillStyle = palette.dotCore;
    ctx.fill();
  }

  // Optional subtle angle badge near the highest-confidence primary joint
  if (typeof primaryAngle === "number" && Number.isFinite(primaryAngle)) {
    let bestAnchor: { x: number; y: number; conf: number } | null = null;
    for (const idx of ANGLE_ANCHOR_CANDIDATES) {
      const candidate = points[idx];
      if (
        candidate.conf >= CONFIDENCE_THRESHOLD &&
        (!bestAnchor || candidate.conf > bestAnchor.conf)
      ) {
        bestAnchor = candidate;
      }
    }

    if (bestAnchor) {
      const label = `${Math.round(primaryAngle)}°`;
      const fontSize = Math.round(12 * lineScale);
      ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const textWidth = ctx.measureText(label).width;
      const padH = 8 * lineScale;
      const boxW = textWidth + padH * 2;
      const boxH = 22 * lineScale;

      const bx = Math.max(
        8,
        Math.min(canvasWidth - boxW - 8, bestAnchor.x + 12 * lineScale)
      );
      const by = Math.max(
        8,
        Math.min(canvasHeight - boxH - 8, bestAnchor.y - boxH / 2)
      );
      const radius = boxH / 2;

      ctx.beginPath();
      ctx.moveTo(bx + radius, by);
      ctx.lineTo(bx + boxW - radius, by);
      ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + radius);
      ctx.lineTo(bx + boxW, by + boxH - radius);
      ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - radius, by + boxH);
      ctx.lineTo(bx + radius, by + boxH);
      ctx.quadraticCurveTo(bx, by + boxH, bx, by + boxH - radius);
      ctx.lineTo(bx, by + radius);
      ctx.quadraticCurveTo(bx, by, bx + radius, by);
      ctx.closePath();

      ctx.fillStyle = "rgba(9, 9, 11, 0.78)";
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = palette.badgeBorder;
      ctx.stroke();

      ctx.fillStyle = "#fafafa";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + boxW / 2, by + boxH / 2 + 0.5);
    }
  }

  ctx.restore();
}
