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

// COCO-17 body skeleton edges (omitting face lines for minimal clarity)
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

// Primary articulation joints rendered slightly larger than secondary joints
const PRIMARY_JOINTS = new Set<number>([5, 6, 7, 8, 11, 12, 13, 14]);

// Articulation joints checked in priority order when positioning the angle pill
const ANGLE_ANCHOR_CANDIDATES = [7, 8, 13, 14, 11, 12] as const;

interface Palette {
  stroke: string;
  glow: string;
  glowBlur: number;
  dotFill: string;
  badgeText: string;
}

function getGradePalette(grade: FormGrade): Palette {
  switch (grade) {
    case "GOOD":
      return {
        stroke: "#B8E600",
        glow: "rgba(184, 230, 0, 0.25)",
        glowBlur: 4,
        dotFill: "#B8E600",
        badgeText: "#B8E600",
      };
    case "BAD":
      return {
        stroke: "#F87171",
        glow: "rgba(248, 113, 113, 0.25)",
        glowBlur: 4,
        dotFill: "#F87171",
        badgeText: "#F87171",
      };
    default:
      return {
        stroke: "rgba(244, 244, 242, 0.8)",
        glow: "rgba(244, 244, 242, 0.14)",
        glowBlur: 3,
        dotFill: "rgba(244, 244, 242, 0.9)",
        badgeText: "rgba(244, 244, 242, 0.9)",
      };
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draw a minimal pose skeleton overlay aligned 1:1 to an `object-cover` video
 * element. Supports both MediaPipe normalized coordinates and backend MoveNet
 * padded-square coordinates.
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
  const lineScale = Math.max(
    0.85,
    Math.min(1.4, Math.min(canvasWidth, canvasHeight) / 480)
  );

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Pass 1: Clean 2px skeleton lines with subtle minimal glow
  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = 2 * lineScale;
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = palette.glowBlur * lineScale;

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

  // Pass 2: Small solid joint dots (skip eyes/ears 1..4 to keep face clean)
  ctx.shadowBlur = 0;
  for (let i = 0; i < 17; i++) {
    if (i >= 1 && i <= 4) continue;
    const p = points[i];
    if (p.conf < CONFIDENCE_THRESHOLD) continue;

    const radius = (PRIMARY_JOINTS.has(i) ? 3.5 : 2.5) * lineScale;

    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = palette.dotFill;
    ctx.fill();
    ctx.strokeStyle = "rgba(11, 11, 12, 0.55)";
    ctx.lineWidth = 1 * lineScale;
    ctx.stroke();
  }

  // Pass 3: Clean small pill angle readout near primary articulation joint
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
      const fontSize = Math.round(11 * lineScale);
      ctx.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
      const textWidth = ctx.measureText(label).width;
      const padH = 7 * lineScale;
      const boxW = textWidth + padH * 2;
      const boxH = 20 * lineScale;

      const bx = Math.max(
        8,
        Math.min(canvasWidth - boxW - 8, bestAnchor.x + 12 * lineScale)
      );
      const by = Math.max(
        8,
        Math.min(canvasHeight - boxH - 8, bestAnchor.y - boxH / 2)
      );

      drawRoundedRectPath(ctx, bx, by, boxW, boxH, boxH / 2);
      ctx.fillStyle = "rgba(11, 11, 12, 0.72)";
      ctx.fill();

      ctx.fillStyle = palette.badgeText;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + boxW / 2, by + boxH / 2 + 0.5);
    }
  }

  ctx.restore();
}
