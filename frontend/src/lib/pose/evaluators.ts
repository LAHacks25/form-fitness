import type { ExerciseId, FormGrade, PoseFrameResult } from "./types";

export type EvalResult = Omit<
  PoseFrameResult,
  "engine" | "fps" | "isPaddedSquare"
>;

export interface ExerciseEvaluator {
  process(keypoints: number[][], width: number, height: number): EvalResult;
  reset(): void;
}

const EMA_ALPHA = 0.35;
const MIN_CONFIDENCE = 0.3;

/**
 * Compute the interior 2D angle (in degrees, 0..180) at vertex `b` formed by
 * segments `b -> a` and `b -> c`. Zero-division safe and clamped to [-1, 1].
 */
export function computeAngle2D(
  a: [number, number],
  b: [number, number],
  c: [number, number]
): number {
  const bax = a[0] - b[0];
  const bay = a[1] - b[1];
  const bcx = c[0] - b[0];
  const bcy = c[1] - b[1];

  const magBA = Math.hypot(bax, bay);
  const magBC = Math.hypot(bcx, bcy);

  if (
    magBA === 0 ||
    magBC === 0 ||
    !Number.isFinite(magBA) ||
    !Number.isFinite(magBC)
  ) {
    return 0;
  }

  const cosTheta = (bax * bcx + bay * bcy) / (magBA * magBC);
  const clamped = Math.max(-1, Math.min(1, cosTheta));
  return (Math.acos(clamped) * 180) / Math.PI;
}

class EmaFilter {
  private value: number | null = null;
  private readonly alpha: number;

  constructor(alpha: number = EMA_ALPHA) {
    this.alpha = alpha;
  }

  update(raw: number): number {
    if (!Number.isFinite(raw)) {
      return this.value ?? 0;
    }
    if (this.value === null) {
      this.value = raw;
    } else {
      this.value = this.alpha * raw + (1 - this.alpha) * this.value;
    }
    return this.value;
  }

  reset(): void {
    this.value = null;
  }
}

function toPixelPoint(
  kp: number[],
  width: number,
  height: number
): [number, number] {
  const safeW = width > 0 ? width : 1;
  const safeH = height > 0 ? height : 1;
  return [kp[1] * safeW, kp[0] * safeH];
}

function sideScore(keypoints: number[][], indices: readonly number[]): number | null {
  if (keypoints.length < 17) return null;
  let total = 0;
  for (const idx of indices) {
    const kp = keypoints[idx];
    if (!kp || kp.length < 3 || kp[2] < MIN_CONFIDENCE) {
      return null;
    }
    total += kp[2];
  }
  return total / indices.length;
}

/**
 * Dynamically pick the higher-confidence side on each frame (no permanent lock-in).
 */
function pickBestSide<T extends readonly number[]>(
  keypoints: number[][],
  leftIndices: T,
  rightIndices: T
): T | null {
  const leftScore = sideScore(keypoints, leftIndices);
  const rightScore = sideScore(keypoints, rightIndices);

  if (leftScore === null && rightScore === null) return null;
  if (leftScore !== null && rightScore === null) return leftIndices;
  if (rightScore !== null && leftScore === null) return rightIndices;
  return (leftScore as number) >= (rightScore as number)
    ? leftIndices
    : rightIndices;
}

// ---------------------------------------------------------------------------
// 1. Pushups Evaluator
// ---------------------------------------------------------------------------
class PushupsEvaluator implements ExerciseEvaluator {
  private reps = 0;
  private goodReps = 0;
  private phase: "up" | "down" = "up";
  private minBodyAngleInRep = 180;
  private lastRepGrade: FormGrade = "";
  private lastRepFeedback = "";

  private readonly elbowEma = new EmaFilter();
  private readonly bodyEma = new EmaFilter();

  // [shoulder, elbow, wrist, hip, ankle]
  private static readonly LEFT: readonly [number, number, number, number, number] = [5, 7, 9, 11, 15];
  private static readonly RIGHT: readonly [number, number, number, number, number] = [6, 8, 10, 12, 16];

  reset(): void {
    this.reps = 0;
    this.goodReps = 0;
    this.phase = "up";
    this.minBodyAngleInRep = 180;
    this.lastRepGrade = "";
    this.lastRepFeedback = "";
    this.elbowEma.reset();
    this.bodyEma.reset();
  }

  process(keypoints: number[][], width: number, height: number): EvalResult {
    const side = pickBestSide(
      keypoints,
      PushupsEvaluator.LEFT,
      PushupsEvaluator.RIGHT
    );

    if (!side) {
      return {
        reps: this.reps,
        goodReps: this.goodReps,
        grade: "READY",
        feedback: "Step back so full body is visible",
        keypoints,
      };
    }

    const [sIdx, eIdx, wIdx, hIdx, aIdx] = side;
    const shoulder = toPixelPoint(keypoints[sIdx], width, height);
    const elbow = toPixelPoint(keypoints[eIdx], width, height);
    const wrist = toPixelPoint(keypoints[wIdx], width, height);
    const hip = toPixelPoint(keypoints[hIdx], width, height);
    const ankle = toPixelPoint(keypoints[aIdx], width, height);

    const elbowAngle = this.elbowEma.update(computeAngle2D(shoulder, elbow, wrist));
    const bodyAngle = this.bodyEma.update(computeAngle2D(shoulder, hip, ankle));

    let grade: FormGrade;
    let feedback: string;

    if (this.phase === "up") {
      if (elbowAngle <= 100) {
        this.phase = "down";
        this.minBodyAngleInRep = bodyAngle;
        if (bodyAngle < 150) {
          grade = "BAD";
          feedback = "Keep hips straight — engage core";
        } else {
          grade = "GOOD";
          feedback = "Great depth — press back up!";
        }
      } else if (bodyAngle < 150) {
        grade = "BAD";
        feedback = "Keep hips straight — engage core";
      } else if (elbowAngle < 135) {
        grade = "READY";
        feedback = "Lower chest closer to floor";
      } else if (this.lastRepGrade) {
        grade = this.lastRepGrade;
        feedback = this.lastRepFeedback;
      } else {
        grade = "READY";
        feedback = "Lower chest closer to floor";
      }
    } else {
      // phase === "down"
      this.minBodyAngleInRep = Math.min(this.minBodyAngleInRep, bodyAngle);

      if (elbowAngle >= 145) {
        this.reps += 1;
        const goodAlignment = this.minBodyAngleInRep >= 150;
        if (goodAlignment) {
          this.goodReps += 1;
          this.lastRepGrade = "GOOD";
          this.lastRepFeedback = "Great pushup form!";
        } else {
          this.lastRepGrade = "BAD";
          this.lastRepFeedback = "Keep hips straight — engage core";
        }
        this.phase = "up";
        grade = this.lastRepGrade;
        feedback = this.lastRepFeedback;
      } else if (bodyAngle < 150) {
        grade = "BAD";
        feedback = "Keep hips straight — engage core";
      } else {
        grade = "GOOD";
        feedback = "Press back up cleanly!";
      }
    }

    return {
      reps: this.reps,
      goodReps: this.goodReps,
      grade,
      feedback,
      keypoints,
      primaryAngle: Math.round(elbowAngle),
    };
  }
}

// ---------------------------------------------------------------------------
// 2. Leg Raises Evaluator
// ---------------------------------------------------------------------------
class LegRaiseEvaluator implements ExerciseEvaluator {
  private reps = 0;
  private goodReps = 0;
  private phase: "down" | "up" = "down";
  private minKneeAngleInRep = 180;
  private lastRepGrade: FormGrade = "";
  private lastRepFeedback = "";

  private readonly hipEma = new EmaFilter();
  private readonly kneeEma = new EmaFilter();

  // [shoulder, hip, knee, ankle]
  private static readonly LEFT: readonly [number, number, number, number] = [5, 11, 13, 15];
  private static readonly RIGHT: readonly [number, number, number, number] = [6, 12, 14, 16];

  reset(): void {
    this.reps = 0;
    this.goodReps = 0;
    this.phase = "down";
    this.minKneeAngleInRep = 180;
    this.lastRepGrade = "";
    this.lastRepFeedback = "";
    this.hipEma.reset();
    this.kneeEma.reset();
  }

  process(keypoints: number[][], width: number, height: number): EvalResult {
    const side = pickBestSide(
      keypoints,
      LegRaiseEvaluator.LEFT,
      LegRaiseEvaluator.RIGHT
    );

    if (!side) {
      return {
        reps: this.reps,
        goodReps: this.goodReps,
        grade: "READY",
        feedback: "Step back so full body is visible",
        keypoints,
      };
    }

    const [sIdx, hIdx, kIdx, aIdx] = side;
    const shoulder = toPixelPoint(keypoints[sIdx], width, height);
    const hip = toPixelPoint(keypoints[hIdx], width, height);
    const knee = toPixelPoint(keypoints[kIdx], width, height);
    const ankle = toPixelPoint(keypoints[aIdx], width, height);

    const hipAngle = this.hipEma.update(computeAngle2D(shoulder, hip, knee));
    const kneeAngle = this.kneeEma.update(computeAngle2D(hip, knee, ankle));

    let grade: FormGrade;
    let feedback: string;

    if (this.phase === "down") {
      if (hipAngle <= 115) {
        this.phase = "up";
        this.minKneeAngleInRep = kneeAngle;
        if (kneeAngle < 145) {
          grade = "BAD";
          feedback = "Keep knees straight — avoid bending";
        } else {
          grade = "GOOD";
          feedback = "Lower legs slowly with control";
        }
      } else if (kneeAngle < 145) {
        grade = "BAD";
        feedback = "Keep knees straight as you lift";
      } else if (this.lastRepGrade) {
        grade = this.lastRepGrade;
        feedback = this.lastRepFeedback;
      } else {
        grade = "READY";
        feedback = "Lift legs smoothly with knees straight";
      }
    } else {
      // phase === "up"
      this.minKneeAngleInRep = Math.min(this.minKneeAngleInRep, kneeAngle);

      if (hipAngle >= 148) {
        this.reps += 1;
        const straightKnees = this.minKneeAngleInRep >= 145;
        if (straightKnees) {
          this.goodReps += 1;
          this.lastRepGrade = "GOOD";
          this.lastRepFeedback = "Great leg raise form!";
        } else {
          this.lastRepGrade = "BAD";
          this.lastRepFeedback = "Keep knees straight — avoid bending";
        }
        this.phase = "down";
        grade = this.lastRepGrade;
        feedback = this.lastRepFeedback;
      } else if (kneeAngle < 145) {
        grade = "BAD";
        feedback = "Keep knees straight — avoid bending";
      } else {
        grade = "GOOD";
        feedback = "Lower legs slowly with control";
      }
    }

    return {
      reps: this.reps,
      goodReps: this.goodReps,
      grade,
      feedback,
      keypoints,
      primaryAngle: Math.round(hipAngle),
    };
  }
}

// ---------------------------------------------------------------------------
// 3. Shoulder Press Evaluator
// ---------------------------------------------------------------------------
class ShoulderPressEvaluator implements ExerciseEvaluator {
  private reps = 0;
  private goodReps = 0;
  private phase: "top" | "bottom" = "top";
  private minElbowInRep = 180;
  private maxAsymmetryInRep = 0;
  private lastRepGrade: FormGrade = "";
  private lastRepFeedback = "";

  private readonly leftElbowEma = new EmaFilter();
  private readonly rightElbowEma = new EmaFilter();

  private static readonly LEFT_ARM = [5, 7, 9] as const;
  private static readonly RIGHT_ARM = [6, 8, 10] as const;

  reset(): void {
    this.reps = 0;
    this.goodReps = 0;
    this.phase = "top";
    this.minElbowInRep = 180;
    this.maxAsymmetryInRep = 0;
    this.lastRepGrade = "";
    this.lastRepFeedback = "";
    this.leftElbowEma.reset();
    this.rightElbowEma.reset();
  }

  private evaluateArm(
    keypoints: number[][],
    indices: readonly [number, number, number],
    width: number,
    height: number,
    filter: EmaFilter
  ): {
    angle: number;
    wristNearOrAboveShoulder: boolean;
    wristAboveShoulder: boolean;
  } | null {
    if (sideScore(keypoints, indices) === null) return null;
    const [sIdx, eIdx, wIdx] = indices;
    const shoulder = toPixelPoint(keypoints[sIdx], width, height);
    const elbow = toPixelPoint(keypoints[eIdx], width, height);
    const wrist = toPixelPoint(keypoints[wIdx], width, height);

    const upperArmLen = Math.max(
      1,
      Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1])
    );
    const angle = filter.update(computeAngle2D(shoulder, elbow, wrist));

    // Smaller y = higher on screen.
    // Rack position: wrist must be near/above shoulder AND above elbow (rules out hanging arms & curls).
    const wristNearOrAboveShoulder =
      wrist[1] <= shoulder[1] + upperArmLen * 0.4 &&
      wrist[1] <= elbow[1] + upperArmLen * 0.15;

    // Overhead lockout: wrist must be clearly above the shoulder line (rules out bicep curls).
    const wristAboveShoulder = wrist[1] < shoulder[1] - upperArmLen * 0.15;

    return { angle, wristNearOrAboveShoulder, wristAboveShoulder };
  }

  process(keypoints: number[][], width: number, height: number): EvalResult {
    const left = this.evaluateArm(
      keypoints,
      ShoulderPressEvaluator.LEFT_ARM,
      width,
      height,
      this.leftElbowEma
    );
    const right = this.evaluateArm(
      keypoints,
      ShoulderPressEvaluator.RIGHT_ARM,
      width,
      height,
      this.rightElbowEma
    );

    if (!left && !right) {
      return {
        reps: this.reps,
        goodReps: this.goodReps,
        grade: "READY",
        feedback: "Face the camera with both arms visible",
        keypoints,
      };
    }

    const arms = [left, right].filter(
      (a): a is NonNullable<typeof a> => a !== null
    );
    const elbowAngle =
      arms.reduce((sum, arm) => sum + arm.angle, 0) / arms.length;
    const allNearOrAboveShoulder = arms.every(
      (arm) => arm.wristNearOrAboveShoulder
    );
    const allAboveShoulder = arms.every((arm) => arm.wristAboveShoulder);
    const asymmetry =
      left && right ? Math.abs(left.angle - right.angle) : 0;

    let grade: FormGrade;
    let feedback: string;

    if (this.phase === "top") {
      // Allow entering bottom phase below 105° so shallow presses (96..105°)
      // still register as BAD-depth reps while proper depth is <= 95°.
      if (elbowAngle <= 105 && allNearOrAboveShoulder) {
        this.phase = "bottom";
        this.minElbowInRep = elbowAngle;
        this.maxAsymmetryInRep = asymmetry;
        if (elbowAngle <= 95) {
          grade = "GOOD";
          feedback = "Good rack depth — press overhead!";
        } else {
          grade = "READY";
          feedback = "Lower elbows slightly to 90°";
        }
      } else if (!allNearOrAboveShoulder) {
        grade = "READY";
        feedback = "Raise hands to shoulder height to begin";
      } else if (this.lastRepGrade) {
        grade = this.lastRepGrade;
        feedback = this.lastRepFeedback;
      } else {
        grade = "READY";
        feedback = "Lower weights to shoulder rack (90°)";
      }
    } else {
      // phase === "bottom"
      this.minElbowInRep = Math.min(this.minElbowInRep, elbowAngle);
      this.maxAsymmetryInRep = Math.max(this.maxAsymmetryInRep, asymmetry);

      if (elbowAngle >= 152) {
        if (allAboveShoulder) {
          this.reps += 1;
          const goodDepth = this.minElbowInRep <= 95;
          const balanced = this.maxAsymmetryInRep <= 30;
          if (goodDepth && balanced) {
            this.goodReps += 1;
            this.lastRepGrade = "GOOD";
            this.lastRepFeedback = "Great shoulder press form!";
          } else if (!balanced) {
            this.lastRepGrade = "BAD";
            this.lastRepFeedback = "Press both arms evenly overhead";
          } else {
            this.lastRepGrade = "BAD";
            this.lastRepFeedback = "Lower elbows to 90° before pressing";
          }
          this.phase = "top";
          grade = this.lastRepGrade;
          feedback = this.lastRepFeedback;
        } else {
          // User dropped arms down instead of pressing overhead (e.g. bicep curl / rest)
          this.phase = "top";
          grade = "READY";
          feedback = "Press overhead above shoulders — don't drop arms";
        }
      } else if (!allNearOrAboveShoulder) {
        this.phase = "top";
        grade = "READY";
        feedback = "Keep hands at or above shoulder height";
      } else if (asymmetry > 30) {
        grade = "BAD";
        feedback = "Press both arms evenly";
      } else if (this.minElbowInRep <= 95) {
        grade = "GOOD";
        feedback = "Drive straight up to overhead lockout!";
      } else {
        grade = "READY";
        feedback = "Lower elbows to 90° then press overhead";
      }
    }

    return {
      reps: this.reps,
      goodReps: this.goodReps,
      grade,
      feedback,
      keypoints,
      primaryAngle: Math.round(elbowAngle),
    };
  }
}

// ---------------------------------------------------------------------------
// 4. Squats Evaluator
// ---------------------------------------------------------------------------
class SquatsEvaluator implements ExerciseEvaluator {
  private reps = 0;
  private goodReps = 0;
  private phase: "up" | "down" = "up";
  private minKneeAngleInRep = 180;
  private minTorsoAngleInRep = 180;
  private lastRepGrade: FormGrade = "";
  private lastRepFeedback = "";

  private readonly kneeEma = new EmaFilter();
  private readonly torsoEma = new EmaFilter();

  // [shoulder, hip, knee, ankle]
  private static readonly LEFT: readonly [number, number, number, number] = [5, 11, 13, 15];
  private static readonly RIGHT: readonly [number, number, number, number] = [6, 12, 14, 16];

  reset(): void {
    this.reps = 0;
    this.goodReps = 0;
    this.phase = "up";
    this.minKneeAngleInRep = 180;
    this.minTorsoAngleInRep = 180;
    this.lastRepGrade = "";
    this.lastRepFeedback = "";
    this.kneeEma.reset();
    this.torsoEma.reset();
  }

  process(keypoints: number[][], width: number, height: number): EvalResult {
    const side = pickBestSide(
      keypoints,
      SquatsEvaluator.LEFT,
      SquatsEvaluator.RIGHT
    );

    if (!side) {
      return {
        reps: this.reps,
        goodReps: this.goodReps,
        grade: "READY",
        feedback: "Step back so full body is visible",
        keypoints,
      };
    }

    const [sIdx, hIdx, kIdx, aIdx] = side;
    const shoulder = toPixelPoint(keypoints[sIdx], width, height);
    const hip = toPixelPoint(keypoints[hIdx], width, height);
    const knee = toPixelPoint(keypoints[kIdx], width, height);
    const ankle = toPixelPoint(keypoints[aIdx], width, height);

    const kneeAngle = this.kneeEma.update(computeAngle2D(hip, knee, ankle));
    const torsoAngle = this.torsoEma.update(computeAngle2D(shoulder, hip, knee));

    let grade: FormGrade;
    let feedback: string;

    if (this.phase === "up") {
      if (kneeAngle <= 105) {
        this.phase = "down";
        this.minKneeAngleInRep = kneeAngle;
        this.minTorsoAngleInRep = torsoAngle;
        if (torsoAngle < 65) {
          grade = "BAD";
          feedback = "Keep chest upright — avoid leaning forward";
        } else if (kneeAngle <= 100) {
          grade = "GOOD";
          feedback = "Great parallel depth — drive up!";
        } else {
          grade = "READY";
          feedback = "Drop slightly deeper to parallel";
        }
      } else if (kneeAngle < 140) {
        grade = "READY";
        feedback = "Squat deeper — hips to parallel";
      } else if (this.lastRepGrade) {
        grade = this.lastRepGrade;
        feedback = this.lastRepFeedback;
      } else {
        grade = "READY";
        feedback = "Drop hips to parallel — keep chest up";
      }
    } else {
      // phase === "down"
      this.minKneeAngleInRep = Math.min(this.minKneeAngleInRep, kneeAngle);
      this.minTorsoAngleInRep = Math.min(this.minTorsoAngleInRep, torsoAngle);

      if (kneeAngle >= 155) {
        this.reps += 1;
        const parallelDepth = this.minKneeAngleInRep <= 100;
        const uprightTorso = this.minTorsoAngleInRep >= 65;

        if (parallelDepth && uprightTorso) {
          this.goodReps += 1;
          this.lastRepGrade = "GOOD";
          this.lastRepFeedback = "Great squat form!";
        } else if (!uprightTorso) {
          this.lastRepGrade = "BAD";
          this.lastRepFeedback = "Keep chest upright — avoid leaning forward";
        } else {
          this.lastRepGrade = "BAD";
          this.lastRepFeedback = "Squat deeper — hit parallel";
        }
        this.phase = "up";
        grade = this.lastRepGrade;
        feedback = this.lastRepFeedback;
      } else if (torsoAngle < 65) {
        grade = "BAD";
        feedback = "Keep chest upright — engage core";
      } else if (this.minKneeAngleInRep <= 100) {
        grade = "GOOD";
        feedback = "Drive through heels to stand tall!";
      } else {
        grade = "READY";
        feedback = "Lower hips to parallel";
      }
    }

    return {
      reps: this.reps,
      goodReps: this.goodReps,
      grade,
      feedback,
      keypoints,
      primaryAngle: Math.round(kneeAngle),
    };
  }
}

export function createExerciseEvaluator(
  exercise: ExerciseId
): ExerciseEvaluator {
  switch (exercise) {
    case "pushups":
      return new PushupsEvaluator();
    case "legraise":
      return new LegRaiseEvaluator();
    case "shoulderpress":
      return new ShoulderPressEvaluator();
    case "squats":
      return new SquatsEvaluator();
  }
}
