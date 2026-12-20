import { describe, it, expect, vi } from "vitest";
import {
  computeAngle2D,
  createExerciseEvaluator,
  type ExerciseEvaluator,
} from "../evaluators";
import { EXERCISES, getExerciseConfig } from "../types";
import { playRepCue } from "../audioCues";
import { drawPoseOverlay } from "../skeletonDrawer";

const W = 640;
const H = 480;

/** Helper to create a blank 17-keypoint COCO array `[y, x, conf]`. */
function blankKeypoints(): number[][] {
  return Array.from({ length: 17 }, () => [0, 0, 0]);
}

/** Feed the same pose multiple frames so the EMA (alpha=0.35) converges cleanly. */
function feedFrames(
  evaluator: ExerciseEvaluator,
  kp: number[][],
  count = 12
) {
  let result = evaluator.process(kp, W, H);
  for (let i = 1; i < count; i++) {
    result = evaluator.process(kp, W, H);
  }
  return result;
}

/**
 * Construct a side-view pushup pose for either left (`side='left'`) or right (`side='right'`).
 * Coordinates are normalized [y, x] in a 640x480 landscape frame (aspect ratio 4:3).
 */
function makePushupPose(opts: {
  elbowAngleDeg: number;
  bodyAngleDeg: number;
  side?: "left" | "right";
  conf?: number;
}): number[][] {
  const { elbowAngleDeg, bodyAngleDeg, side = "left", conf = 0.95 } = opts;
  const kp = blankKeypoints();

  // Work in pixel coordinates, then normalize to [y/H, x/W]
  const hipPx: [number, number] = [320, 300];
  const torsoLen = 140;
  const legLen = 140;

  // Shoulder to the right of hip along horizontal line
  const shoulderPx: [number, number] = [hipPx[0] + torsoLen, hipPx[1]];

  // Ankle placed relative to hip so angle(shoulder, hip, ankle) == bodyAngleDeg
  const bodyRad = (bodyAngleDeg * Math.PI) / 180;
  const anklePx: [number, number] = [
    hipPx[0] + legLen * Math.cos(bodyRad),
    hipPx[1] + legLen * Math.sin(bodyRad),
  ];

  // Upper arm points straight down from shoulder; forearm rotates by elbowAngleDeg
  const upperArmLen = 80;
  const forearmLen = 80;
  const elbowPx: [number, number] = [shoulderPx[0], shoulderPx[1] + upperArmLen];
  // Vector from elbow to shoulder is (0, -1). Rotate by elbowAngleDeg to get wrist.
  const elbowRad = (elbowAngleDeg * Math.PI) / 180;
  const wristPx: [number, number] = [
    elbowPx[0] + forearmLen * Math.sin(elbowRad),
    elbowPx[1] - forearmLen * Math.cos(elbowRad),
  ];

  const set = (idx: number, pt: [number, number], c = conf) => {
    kp[idx] = [pt[1] / H, pt[0] / W, c];
  };

  if (side === "left") {
    set(5, shoulderPx);
    set(7, elbowPx);
    set(9, wristPx);
    set(11, hipPx);
    set(15, anklePx);
  } else {
    set(6, shoulderPx);
    set(8, elbowPx);
    set(10, wristPx);
    set(12, hipPx);
    set(16, anklePx);
  }

  return kp;
}

/**
 * Construct a side-view leg raise pose with exact hip angle (shoulder-hip-knee)
 * and knee angle (hip-knee-ankle).
 */
function makeLegRaisePose(opts: {
  hipAngleDeg: number;
  kneeAngleDeg: number;
  conf?: number;
}): number[][] {
  const { hipAngleDeg, kneeAngleDeg, conf = 0.95 } = opts;
  const kp = blankKeypoints();

  const hipPx: [number, number] = [320, 360];
  const shoulderPx: [number, number] = [180, 360]; // lying flat on left

  // Vector hip -> shoulder is (-1, 0) (angle = 180 deg)
  const hipRad = (hipAngleDeg * Math.PI) / 180;
  const thighLen = 110;
  const kneePx: [number, number] = [
    hipPx[0] - thighLen * Math.cos(hipRad),
    hipPx[1] - thighLen * Math.sin(hipRad),
  ];

  // Vector knee -> hip
  const khx = hipPx[0] - kneePx[0];
  const khy = hipPx[1] - kneePx[1];
  const khAngle = Math.atan2(khy, khx);
  const shinLen = 110;
  const ankleAngle = khAngle + (kneeAngleDeg * Math.PI) / 180;
  const anklePx: [number, number] = [
    kneePx[0] + shinLen * Math.cos(ankleAngle),
    kneePx[1] + shinLen * Math.sin(ankleAngle),
  ];

  const set = (idx: number, pt: [number, number]) => {
    kp[idx] = [pt[1] / H, pt[0] / W, conf];
  };

  set(5, shoulderPx);
  set(11, hipPx);
  set(13, kneePx);
  set(15, anklePx);
  return kp;
}

/**
 * Construct a front-view shoulder press or bicep curl pose for BOTH arms.
 */
function makeBothArmsPose(opts: {
  leftElbowDeg: number;
  rightElbowDeg?: number;
  wristsOverhead: boolean;
  isBicepCurl?: boolean;
  conf?: number;
}): number[][] {
  const {
    leftElbowDeg,
    rightElbowDeg = leftElbowDeg,
    wristsOverhead,
    isBicepCurl = false,
    conf = 0.95,
  } = opts;
  const kp = blankKeypoints();

  const upperLen = 85;
  const foreLen = 85;

  const set = (idx: number, pt: [number, number]) => {
    kp[idx] = [pt[1] / H, pt[0] / W, conf];
  };

  const buildArm = (
    shoulderIdx: number,
    elbowIdx: number,
    wristIdx: number,
    shoulderPx: [number, number],
    dirX: -1 | 1,
    elbowDeg: number
  ) => {
    let elbowPx: [number, number];
    let wristPx: [number, number];

    if (isBicepCurl) {
      // Elbows pinned straight down below shoulders
      elbowPx = [shoulderPx[0], shoulderPx[1] + upperLen];
      // Vector elbow -> shoulder is (0, -1). Rotate by elbowDeg outward/downward
      const rad = (elbowDeg * Math.PI) / 180;
      wristPx = [
        elbowPx[0] + dirX * foreLen * Math.sin(rad),
        elbowPx[1] - foreLen * Math.cos(rad),
      ];
    } else if (wristsOverhead) {
      // Arms raised overhead above shoulders
      elbowPx = [shoulderPx[0] + dirX * 25, shoulderPx[1] - upperLen];
      // Vector elbow -> shoulder points roughly downward
      const esAngle = Math.atan2(
        shoulderPx[1] - elbowPx[1],
        shoulderPx[0] - elbowPx[0]
      );
      const rad = (elbowDeg * Math.PI) / 180;
      wristPx = [
        elbowPx[0] + foreLen * Math.cos(esAngle - dirX * rad),
        elbowPx[1] + foreLen * Math.sin(esAngle - dirX * rad),
      ];
    } else {
      // Shoulder press rack position: elbows out horizontally at shoulder level,
      // wrists pointing straight up above elbows & shoulders
      elbowPx = [shoulderPx[0] + dirX * upperLen, shoulderPx[1]];
      const esAngle = Math.atan2(
        shoulderPx[1] - elbowPx[1],
        shoulderPx[0] - elbowPx[0]
      );
      const rad = (elbowDeg * Math.PI) / 180;
      // Rotate upward (-y) from elbow->shoulder direction
      wristPx = [
        elbowPx[0] + foreLen * Math.cos(esAngle + dirX * rad),
        elbowPx[1] + foreLen * Math.sin(esAngle + dirX * rad),
      ];
    }

    set(shoulderIdx, shoulderPx);
    set(elbowIdx, elbowPx);
    set(wristIdx, wristPx);
  };

  buildArm(5, 7, 9, [260, 220], -1, leftElbowDeg);
  buildArm(6, 8, 10, [380, 220], 1, rightElbowDeg);
  return kp;
}

/**
 * Construct a side-view squat pose with exact knee angle (hip-knee-ankle)
 * and torso uprightness angle (shoulder-hip-knee).
 */
function makeSquatPose(opts: {
  kneeAngleDeg: number;
  torsoAngleDeg: number;
  conf?: number;
}): number[][] {
  const { kneeAngleDeg, torsoAngleDeg, conf = 0.95 } = opts;
  const kp = blankKeypoints();

  const anklePx: [number, number] = [320, 420];
  const shinLen = 110;
  const thighLen = 110;
  const torsoLen = 120;

  // Knee sits directly above ankle
  const kneePx: [number, number] = [anklePx[0], anklePx[1] - shinLen];

  // Vector knee -> ankle is (0, +1) (angle = +PI/2). Rotate clockwise (+rad) for hip behind knee
  const kaAngle = Math.PI / 2;
  const kneeRad = (kneeAngleDeg * Math.PI) / 180;
  const hipPx: [number, number] = [
    kneePx[0] + thighLen * Math.cos(kaAngle + kneeRad),
    kneePx[1] + thighLen * Math.sin(kaAngle + kneeRad),
  ];

  // Vector hip -> knee
  const hkAngle = Math.atan2(kneePx[1] - hipPx[1], kneePx[0] - hipPx[0]);
  const torsoRad = (torsoAngleDeg * Math.PI) / 180;
  // Place shoulder upward/forward from hip at torsoAngleDeg relative to hip->knee
  const shoulderPx: [number, number] = [
    hipPx[0] + torsoLen * Math.cos(hkAngle - torsoRad),
    hipPx[1] + torsoLen * Math.sin(hkAngle - torsoRad),
  ];

  const set = (idx: number, pt: [number, number]) => {
    kp[idx] = [pt[1] / H, pt[0] / W, conf];
  };

  set(5, shoulderPx);
  set(11, hipPx);
  set(13, kneePx);
  set(15, anklePx);
  return kp;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("computeAngle2D", () => {
  it("computes exact right, straight, and zero angles", () => {
    expect(computeAngle2D([0, 1], [0, 0], [1, 0])).toBeCloseTo(90, 5);
    expect(computeAngle2D([-1, 0], [0, 0], [1, 0])).toBeCloseTo(180, 5);
    expect(computeAngle2D([2, 0], [0, 0], [5, 0])).toBeCloseTo(0, 5);
  });

  it("returns 0 safely when a segment has zero length (zero-division safe)", () => {
    expect(computeAngle2D([10, 10], [10, 10], [20, 30])).toBe(0);
    expect(computeAngle2D([10, 20], [5, 5], [5, 5])).toBe(0);
  });
});

describe("EXERCISES & getExerciseConfig", () => {
  it("exports all 4 exercises with required contract metadata", () => {
    expect(EXERCISES.map((e) => e.id)).toEqual([
      "pushups",
      "legraise",
      "shoulderpress",
      "squats",
    ]);
    expect(getExerciseConfig("pushups").workoutLabel).toBe("Push Up");
    expect(getExerciseConfig("legraise").workoutLabel).toBe("Leg Raise");
    expect(getExerciseConfig("shoulderpress").workoutLabel).toBe(
      "Shoulder Press"
    );
    expect(getExerciseConfig("squats").workoutLabel).toBe("Squat");
  });
});

describe("PushupsEvaluator", () => {
  it("counts a GOOD pushup rep with straight body alignment and full depth", () => {
    const ev = createExerciseEvaluator("pushups");

    // Start in top plank
    feedFrames(ev, makePushupPose({ elbowAngleDeg: 170, bodyAngleDeg: 175 }));
    // Drop to bottom (<= 100 deg elbow) with straight body (>= 150 deg)
    feedFrames(ev, makePushupPose({ elbowAngleDeg: 85, bodyAngleDeg: 172 }));
    // Push back up (>= 145 deg elbow)
    const res = feedFrames(
      ev,
      makePushupPose({ elbowAngleDeg: 168, bodyAngleDeg: 175 })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(1);
    expect(res.grade).toBe("GOOD");
    expect(res.feedback).toMatch(/great pushup form/i);
  });

  it("grades a sagging-hip pushup as BAD while still counting the rep", () => {
    const ev = createExerciseEvaluator("pushups");

    feedFrames(ev, makePushupPose({ elbowAngleDeg: 170, bodyAngleDeg: 165 }));
    // Sag hips severely (< 150 deg) at bottom
    feedFrames(ev, makePushupPose({ elbowAngleDeg: 85, bodyAngleDeg: 125 }));
    const res = feedFrames(
      ev,
      makePushupPose({ elbowAngleDeg: 168, bodyAngleDeg: 165 })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(0);
    expect(res.grade).toBe("BAD");
    expect(res.feedback).toMatch(/hips straight/i);
  });

  it("dynamically switches between left and right sides without lock-in", () => {
    const ev = createExerciseEvaluator("pushups");

    // Rep 1 on right side
    feedFrames(
      ev,
      makePushupPose({ elbowAngleDeg: 170, bodyAngleDeg: 170, side: "right" })
    );
    feedFrames(
      ev,
      makePushupPose({ elbowAngleDeg: 85, bodyAngleDeg: 170, side: "right" })
    );
    const r1 = feedFrames(
      ev,
      makePushupPose({ elbowAngleDeg: 170, bodyAngleDeg: 170, side: "right" })
    );
    expect(r1.reps).toBe(1);

    // Rep 2 on left side (right side now 0 confidence)
    feedFrames(
      ev,
      makePushupPose({ elbowAngleDeg: 85, bodyAngleDeg: 170, side: "left" })
    );
    const r2 = feedFrames(
      ev,
      makePushupPose({ elbowAngleDeg: 170, bodyAngleDeg: 170, side: "left" })
    );
    expect(r2.reps).toBe(2);
    expect(r2.goodReps).toBe(2);
  });

  it("returns READY with visibility feedback when body is not visible and resets cleanly", () => {
    const ev = createExerciseEvaluator("pushups");
    const res = ev.process(blankKeypoints(), W, H);
    expect(res.grade).toBe("READY");
    expect(res.reps).toBe(0);
    expect(res.feedback).toMatch(/visible/i);

    // Complete 1 rep then reset
    feedFrames(ev, makePushupPose({ elbowAngleDeg: 170, bodyAngleDeg: 170 }));
    feedFrames(ev, makePushupPose({ elbowAngleDeg: 85, bodyAngleDeg: 170 }));
    expect(
      feedFrames(ev, makePushupPose({ elbowAngleDeg: 170, bodyAngleDeg: 170 }))
        .reps
    ).toBe(1);

    ev.reset();
    const afterReset = ev.process(blankKeypoints(), W, H);
    expect(afterReset.reps).toBe(0);
    expect(afterReset.goodReps).toBe(0);
  });
});

describe("LegRaiseEvaluator", () => {
  it("counts a GOOD leg raise with straight knees", () => {
    const ev = createExerciseEvaluator("legraise");

    feedFrames(ev, makeLegRaisePose({ hipAngleDeg: 170, kneeAngleDeg: 175 }));
    feedFrames(ev, makeLegRaisePose({ hipAngleDeg: 95, kneeAngleDeg: 170 }));
    const res = feedFrames(
      ev,
      makeLegRaisePose({ hipAngleDeg: 165, kneeAngleDeg: 175 })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(1);
    expect(res.grade).toBe("GOOD");
  });

  it("grades a bent-knee leg raise as BAD", () => {
    const ev = createExerciseEvaluator("legraise");

    feedFrames(ev, makeLegRaisePose({ hipAngleDeg: 170, kneeAngleDeg: 170 }));
    feedFrames(ev, makeLegRaisePose({ hipAngleDeg: 95, kneeAngleDeg: 115 }));
    const res = feedFrames(
      ev,
      makeLegRaisePose({ hipAngleDeg: 165, kneeAngleDeg: 165 })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(0);
    expect(res.grade).toBe("BAD");
    expect(res.feedback).toMatch(/knees straight/i);
  });
});

describe("ShoulderPressEvaluator", () => {
  it("counts a GOOD overhead shoulder press with both arms", () => {
    const ev = createExerciseEvaluator("shoulderpress");

    // Start overhead
    feedFrames(
      ev,
      makeBothArmsPose({ leftElbowDeg: 170, wristsOverhead: true })
    );
    // Lower to shoulder rack (<= 95 deg)
    feedFrames(
      ev,
      makeBothArmsPose({ leftElbowDeg: 85, wristsOverhead: false })
    );
    // Press overhead to lockout (>= 152 deg, wrists above shoulders)
    const res = feedFrames(
      ev,
      makeBothArmsPose({ leftElbowDeg: 170, wristsOverhead: true })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(1);
    expect(res.grade).toBe("GOOD");
  });

  it("does NOT count bicep curls as shoulder press reps", () => {
    const ev = createExerciseEvaluator("shoulderpress");

    // Repeated bicep curl cycles: arms hanging down (175 deg) -> curled up (50 deg) -> hanging down (175 deg)
    for (let cycle = 0; cycle < 3; cycle++) {
      feedFrames(
        ev,
        makeBothArmsPose({
          leftElbowDeg: 175,
          wristsOverhead: false,
          isBicepCurl: true,
        })
      );
      feedFrames(
        ev,
        makeBothArmsPose({
          leftElbowDeg: 50,
          wristsOverhead: false,
          isBicepCurl: true,
        })
      );
      feedFrames(
        ev,
        makeBothArmsPose({
          leftElbowDeg: 175,
          wristsOverhead: false,
          isBicepCurl: true,
        })
      );
    }

    const res = ev.process(
      makeBothArmsPose({
        leftElbowDeg: 175,
        wristsOverhead: false,
        isBicepCurl: true,
      }),
      W,
      H
    );
    expect(res.reps).toBe(0);
    expect(res.goodReps).toBe(0);
  });

  it("grades a shallow shoulder press (>95° min elbow) as BAD", () => {
    const ev = createExerciseEvaluator("shoulderpress");

    feedFrames(
      ev,
      makeBothArmsPose({ leftElbowDeg: 170, wristsOverhead: true })
    );
    // Only dip to 101° (triggers bottom <=105°, fails good depth <=95°)
    feedFrames(
      ev,
      makeBothArmsPose({ leftElbowDeg: 101, wristsOverhead: false })
    );
    const res = feedFrames(
      ev,
      makeBothArmsPose({ leftElbowDeg: 170, wristsOverhead: true })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(0);
    expect(res.grade).toBe("BAD");
  });
});

describe("SquatsEvaluator", () => {
  it("counts a GOOD parallel squat with upright torso", () => {
    const ev = createExerciseEvaluator("squats");

    feedFrames(ev, makeSquatPose({ kneeAngleDeg: 172, torsoAngleDeg: 165 }));
    feedFrames(ev, makeSquatPose({ kneeAngleDeg: 90, torsoAngleDeg: 85 }));
    const res = feedFrames(
      ev,
      makeSquatPose({ kneeAngleDeg: 170, torsoAngleDeg: 165 })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(1);
    expect(res.grade).toBe("GOOD");
    expect(res.feedback).toMatch(/great squat form/i);
  });

  it("grades excessive forward lean (torso < 65°) as BAD", () => {
    const ev = createExerciseEvaluator("squats");

    feedFrames(ev, makeSquatPose({ kneeAngleDeg: 172, torsoAngleDeg: 165 }));
    feedFrames(ev, makeSquatPose({ kneeAngleDeg: 92, torsoAngleDeg: 45 }));
    const res = feedFrames(
      ev,
      makeSquatPose({ kneeAngleDeg: 170, torsoAngleDeg: 165 })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(0);
    expect(res.grade).toBe("BAD");
    expect(res.feedback).toMatch(/upright/i);
  });

  it("grades a shallow squat (minKnee > 100°) as BAD", () => {
    const ev = createExerciseEvaluator("squats");

    feedFrames(ev, makeSquatPose({ kneeAngleDeg: 172, torsoAngleDeg: 165 }));
    feedFrames(ev, makeSquatPose({ kneeAngleDeg: 103, torsoAngleDeg: 90 }));
    const res = feedFrames(
      ev,
      makeSquatPose({ kneeAngleDeg: 170, torsoAngleDeg: 165 })
    );

    expect(res.reps).toBe(1);
    expect(res.goodReps).toBe(0);
    expect(res.grade).toBe("BAD");
    expect(res.feedback).toMatch(/parallel/i);
  });
});

describe("audioCues & skeletonDrawer safety", () => {
  it("playRepCue safely no-ops without AudioContext in jsdom", () => {
    expect(() => playRepCue(true)).not.toThrow();
    expect(() => playRepCue(false)).not.toThrow();
  });

  it("drawPoseOverlay draws without throwing on mocked 2D context", () => {
    const ctx = {
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      arc: vi.fn(),
      measureText: vi.fn(() => ({ width: 24 })),
      fillText: vi.fn(),
      lineCap: "butt",
      lineJoin: "miter",
      strokeStyle: "",
      fillStyle: "",
      lineWidth: 1,
      shadowColor: "",
      shadowBlur: 0,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
    } as unknown as CanvasRenderingContext2D;

    const kp = makePushupPose({ elbowAngleDeg: 95, bodyAngleDeg: 172 });
    expect(() =>
      drawPoseOverlay(ctx, kp, {
        videoWidth: 640,
        videoHeight: 480,
        canvasWidth: 1280,
        canvasHeight: 720,
        grade: "GOOD",
        mirrored: true,
        primaryAngle: 95,
      })
    ).not.toThrow();
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 1280, 720);
    expect(ctx.stroke).toHaveBeenCalled();
  });
});
