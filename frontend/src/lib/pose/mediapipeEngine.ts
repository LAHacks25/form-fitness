import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";

// Matches installed @mediapipe/tasks-vision version in package.json (1.5.0)
const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";

const POSE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

// Maps MediaPipe 33-landmark pose indices to COCO 17-keypoint order:
// [nose, L-eye, R-eye, L-ear, R-ear, L-shoulder, R-shoulder, L-elbow, R-elbow,
//  L-wrist, R-wrist, L-hip, R-hip, L-knee, R-knee, L-ankle, R-ankle]
export const MEDIAPIPE_TO_COCO_INDICES = [
  0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28,
] as const;

let landmarkerInstance: PoseLandmarker | null = null;
let initPromise: Promise<PoseLandmarker> | null = null;
let lastVideoTimestampMs = -1;

export function mapMediaPipeToCoco17(
  landmarks: readonly NormalizedLandmark[]
): number[][] {
  return MEDIAPIPE_TO_COCO_INDICES.map((mpIdx) => {
    const lm = landmarks[mpIdx];
    if (!lm) return [0, 0, 0];
    return [lm.y, lm.x, lm.visibility ?? 0];
  });
}

async function createLandmarkerWithFallback(
  vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>
): Promise<PoseLandmarker> {
  const basePoseOptions = {
    runningMode: "VIDEO" as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  };

  try {
    return await PoseLandmarker.createFromOptions(vision, {
      ...basePoseOptions,
      baseOptions: {
        modelAssetPath: POSE_LANDMARKER_MODEL_URL,
        delegate: "GPU",
      },
    });
  } catch (gpuError) {
    console.warn(
      "MediaPipe GPU delegate unavailable, falling back to CPU:",
      gpuError
    );
    return await PoseLandmarker.createFromOptions(vision, {
      ...basePoseOptions,
      baseOptions: {
        modelAssetPath: POSE_LANDMARKER_MODEL_URL,
        delegate: "CPU",
      },
    });
  }
}

export async function initPoseLandmarker(): Promise<PoseLandmarker> {
  if (landmarkerInstance) {
    return landmarkerInstance;
  }

  if (!initPromise) {
    initPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
        const instance = await createLandmarkerWithFallback(vision);
        landmarkerInstance = instance;
        lastVideoTimestampMs = -1;
        return instance;
      } catch (err) {
        initPromise = null;
        throw err;
      }
    })();
  }

  return initPromise;
}

export function isPoseLandmarkerReady(): boolean {
  return landmarkerInstance !== null;
}

/**
 * Run pose inference on a video element and return 17 COCO keypoints `[y, x, visibility]`,
 * or `null` if the model isn't ready, the video frame isn't available, or no person is detected.
 */
export function detectVideoFrame(
  video: HTMLVideoElement,
  timestampMs: number
): number[][] | null {
  if (!landmarkerInstance) return null;
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  // MediaPipe requires strictly increasing timestamps for VIDEO mode.
  const safeTs =
    timestampMs > lastVideoTimestampMs ? timestampMs : lastVideoTimestampMs + 1;
  lastVideoTimestampMs = safeTs;

  try {
    const result = landmarkerInstance.detectForVideo(video, safeTs);
    const pose = result.landmarks?.[0];
    if (!pose || pose.length < 29) {
      return null;
    }
    return mapMediaPipeToCoco17(pose);
  } catch (err) {
    console.error("PoseLandmarker detectForVideo error:", err);
    return null;
  }
}

export function disposePoseLandmarker(): void {
  if (landmarkerInstance) {
    landmarkerInstance.close();
    landmarkerInstance = null;
  }
  initPromise = null;
  lastVideoTimestampMs = -1;
}
