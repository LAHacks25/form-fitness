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

// COCO-17 body skeleton edges (omitting cluttered eye-to-eye lines for machined clarity)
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

// Primary articulation joints rendered with hollow crosshair target rings
// (left/right shoulders, elbows, hips, knees)
const PRIMARY_JOINTS = new Set<number>([5, 6, 7, 8, 11, 12, 13, 14]);

// Articulation joints checked in priority order when positioning the angle badge
const ANGLE_ANCHOR_CANDIDATES = [7, 8, 13, 14, 11, 12] as const;

interface Palette {
  stroke: string;
  glow: string;
  glowBlur: number;
  dotCore: string;
  badgeBorder: string;
  badgeText: string;
  isWarning: boolean;
}

function getGradePalette(grade: FormGrade): Palette {
  switch (grade) {
    case "GOOD":
      return {
        stroke: "#D4FF00", // Volt Acid Lime
        glow: "rgba(212, 255, 0, 0.45)",
        glowBlur: 6,
        dotCore: "#F4F4F0",
        badgeBorder: "#D4FF00",
        badgeText: "#D4FF00",
        isWarning: false,
      };
    case "BAD":
      return {
        stroke: "#FF453A", // Signal Vermilion
        glow: "rgba(255, 69, 58, 0.45)",
        glowBlur: 6,
        dotCore: "#F4F4F0",
        badgeBorder: "#FF453A",
        badgeText: "#FF453A",
        isWarning: true,
      };
    default:
      return {
        stroke: "rgba(244, 244, 240, 0.85)", // Bone White @ 0.85
        glow: "rgba(244, 244, 240, 0.2)",
        glowBlur: 4,
        dotCore: "#F4F4F0",
        badgeBorder: "rgba(244, 244, 240, 0.65)",
        badgeText: "#F4F4F0",
        isWarning: false,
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
 * Draw machined biomechanical telemetry skeleton overlay aligned 1:1 to an
 * `object-cover` video element. Supports both MediaPipe normalized coordinates
 * and backend MoveNet padded-square coordinates.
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
    Math.min(1.5, Math.min(canvasWidth, canvasHeight) / 480)
  );

  ctx.save();
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";

  // Pass 1: Crisp 2.5px biomechanical vector lines with tight 6px telemetry glow
  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = 2.5 * lineScale;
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

  // Pass 2: Sharp unblurred core reinforcement for precision vector clarity
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2 * lineScale;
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

  // Pass 3: Machined joint markers (skip eyes/ears 1..4 to keep face clean)
  for (let i = 0; i < 17; i++) {
    if (i >= 1 && i <= 4) continue;
    const p = points[i];
    if (p.conf < CONFIDENCE_THRESHOLD) continue;

    if (PRIMARY_JOINTS.has(i)) {
      const ringRadius = 7 * lineScale;
      const tickInner = 5 * lineScale;
      const tickOuter = 10.5 * lineScale;
      const coreRadius = 2.2 * lineScale;

      // Subtle dark backing inside hollow reticle for contrast on bright scenes
      ctx.beginPath();
      ctx.arc(p.x, p.y, ringRadius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(10, 10, 11, 0.58)";
      ctx.fill();

      // Hollow target ring
      ctx.beginPath();
      ctx.arc(p.x, p.y, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 1.75 * lineScale;
      ctx.stroke();

      // Warning outer ring marker on BAD form
      if (palette.isWarning) {
        ctx.save();
        ctx.setLineDash([3 * lineScale, 2.5 * lineScale]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11 * lineScale, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255, 69, 58, 0.8)";
        ctx.lineWidth = 1.25 * lineScale;
        ctx.stroke();
        ctx.restore();
      }

      // Precision 4-point crosshair ticks
      ctx.beginPath();
      ctx.moveTo(p.x - tickOuter, p.y);
      ctx.lineTo(p.x - tickInner, p.y);
      ctx.moveTo(p.x + tickInner, p.y);
      ctx.lineTo(p.x + tickOuter, p.y);
      ctx.moveTo(p.x, p.y - tickOuter);
      ctx.lineTo(p.x, p.y - tickInner);
      ctx.moveTo(p.x, p.y + tickInner);
      ctx.lineTo(p.x, p.y + tickOuter);
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 1.25 * lineScale;
      ctx.stroke();

      // Solid white center point
      ctx.beginPath();
      ctx.arc(p.x, p.y, coreRadius, 0, Math.PI * 2);
      ctx.fillStyle = palette.dotCore;
      ctx.fill();
    } else {
      // Secondary joints (nose, wrists, ankles): compact machined ring + core
      const ringRadius = (i === 0 ? 3.5 : 4.2) * lineScale;
      const coreRadius = (i === 0 ? 1.5 : 1.8) * lineScale;

      ctx.beginPath();
      ctx.arc(p.x, p.y, ringRadius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(10, 10, 11, 0.65)";
      ctx.fill();
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 1.5 * lineScale;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, coreRadius, 0, Math.PI * 2);
      ctx.fillStyle = palette.dotCore;
      ctx.fill();
    }
  }

  // Pass 4: Sharp 2px dark carbon angle telemetry badge near primary joint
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
      ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
      const textWidth = ctx.measureText(label).width;
      const padH = 7 * lineScale;
      const boxW = textWidth + padH * 2;
      const boxH = 22 * lineScale;

      const bx = Math.max(
        8,
        Math.min(canvasWidth - boxW - 8, bestAnchor.x + 15 * lineScale)
      );
      const by = Math.max(
        8,
        Math.min(canvasHeight - boxH - 8, bestAnchor.y - boxH / 2)
      );

      // Subtle leader line connecting joint reticle edge to telemetry readout
      const anchorEdgeX = bestAnchor.x + 10 * lineScale;
      if (bx > anchorEdgeX) {
        ctx.beginPath();
        ctx.moveTo(anchorEdgeX, bestAnchor.y);
        ctx.lineTo(bx, by + boxH / 2);
        ctx.strokeStyle = palette.badgeBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      drawRoundedRectPath(ctx, bx, by, boxW, boxH, 2 * lineScale);
      ctx.fillStyle = "#0A0A0B";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.badgeBorder;
      ctx.stroke();

      ctx.fillStyle = palette.badgeText;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + boxW / 2, by + boxH / 2 + 0.5);
    }
  }

  ctx.restore();
}
