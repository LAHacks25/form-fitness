import numpy as np


def angle(a, b, c) -> float:
    """Compute interior 2D angle in degrees at vertex `b` between rays `b->a` and `b->c`.

    Slices `[:2]` on each point so 3-element `[y, x, confidence]` MoveNet
    keypoints never leak confidence as a Z coordinate. Returns `0.0` when
    either vector has zero norm.
    """
    a = np.asarray(a, dtype=np.float64)[:2]
    b = np.asarray(b, dtype=np.float64)[:2]
    c = np.asarray(c, dtype=np.float64)[:2]

    v = a - b
    w = c - b

    norm_v = np.linalg.norm(v)
    norm_w = np.linalg.norm(w)
    if norm_v == 0.0 or norm_w == 0.0:
        return 0.0

    cos_theta = np.dot(v, w) / (norm_v * norm_w)
    theta = np.arccos(np.clip(cos_theta, -1.0, 1.0))

    return float(np.degrees(theta))
