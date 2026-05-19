import cv2

# COCO 17-keypoint skeleton edges that MoveNet emits.
# Each tuple is a pair of keypoint indices to connect.
# 0=nose, 1=l_eye, 2=r_eye, 3=l_ear, 4=r_ear,
# 5=l_shoulder, 6=r_shoulder, 7=l_elbow, 8=r_elbow,
# 9=l_wrist, 10=r_wrist, 11=l_hip, 12=r_hip,
# 13=l_knee, 14=r_knee, 15=l_ankle, 16=r_ankle.
SKELETON_EDGES = (
    (0, 1), (0, 2), (1, 3), (2, 4),                          # face
    (5, 6), (5, 7), (7, 9), (6, 8), (8, 10),                 # arms + shoulders
    (5, 11), (6, 12), (11, 12),                              # torso
    (11, 13), (13, 15), (12, 14), (14, 16),                  # legs
)

POINT_COLOR = (0, 255, 0)      # green dots (BGR)
EDGE_COLOR = (255, 200, 0)     # cyan-ish lines (BGR)


def draw(frame, keypoints, threshold=0.3):
    """
    Overlay pose keypoints + skeleton onto `frame`.

    `keypoints` is the array returned by `Perciever.collect(range(17), frameShape=frame.shape)` —
    shape `(N, 3)` with each row `[y_pixel, x_pixel, confidence]`. Keypoints with
    confidence < `threshold` are skipped (both as dots and as edge endpoints).
    """
    disp = frame.copy()

    # Skeleton edges first so dots render on top.
    for a, b in SKELETON_EDGES:
        if a >= len(keypoints) or b >= len(keypoints):
            continue
        y1, x1, c1 = keypoints[a]
        y2, x2, c2 = keypoints[b]
        if c1 < threshold or c2 < threshold:
            continue
        cv2.line(disp, (int(x1), int(y1)), (int(x2), int(y2)), EDGE_COLOR, 2)

    for kp in keypoints:
        y, x, c = kp
        if c < threshold:
            continue
        cv2.circle(disp, (int(x), int(y)), 5, POINT_COLOR, -1)

    return disp
