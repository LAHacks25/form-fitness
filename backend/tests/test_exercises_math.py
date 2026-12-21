"""Unit tests for pose estimation math, Perceiver unpadding, and exercise trackers."""
import math
import numpy as np
import pytest

from pose_estimation.Perceiver import Perceiver, Perciever
from pose_estimation.utils.angle import angle
from pose_estimation.exercises.pushups import Pushups
from pose_estimation.exercises.legraise import LegRaise
from pose_estimation.exercises.shoulderpress import ShoulderPress
from pose_estimation.exercises.squats import Squats


class SyntheticPerceiver:
    """Deterministic test double for Perceiver storing 17x3 pixel keypoints."""

    def __init__(self):
        self.keypoints_px = np.zeros((17, 3), dtype=np.float64)
        self.detect_calls = 0

    def set_kp(self, idx: int, y: float, x: float, conf: float = 0.95):
        self.keypoints_px[idx] = [y, x, conf]

    def set_all(self, mapping: dict, default_conf: float = 0.0):
        self.keypoints_px[:] = [0.0, 0.0, default_conf]
        for idx, (y, x, conf) in mapping.items():
            self.keypoints_px[idx] = [y, x, conf]

    def detect(self, frame):
        self.detect_calls += 1
        return self

    def collect(self, indices, frameShape=None):
        return np.array([self.keypoints_px[i] for i in indices], dtype=np.float64)


def _point_at_angle(vertex, ray1_point, degrees, length=100.0):
    """Return a 2D point (y, x) forming `degrees` with `ray1_point` at `vertex`."""
    vy, vx = vertex
    r1y, r1x = ray1_point[0] - vy, ray1_point[1] - vx
    base_rad = math.atan2(r1y, r1x)
    target_rad = base_rad + math.radians(degrees)
    return (vy + length * math.sin(target_rad), vx + length * math.cos(target_rad))


# ---------------------------------------------------------------------------
# angle() unit tests
# ---------------------------------------------------------------------------

@pytest.mark.fast
def test_angle_2d_standard_values():
    assert angle([0, 0], [0, 100], [100, 100]) == pytest.approx(90.0, abs=1e-6)
    assert angle([0, 0], [0, 100], [0, 200]) == pytest.approx(180.0, abs=1e-6)
    assert angle([0, 0], [0, 100], [0, 0]) == pytest.approx(0.0, abs=1e-6)
    assert angle([0, 100], [100, 100], [0, 200]) == pytest.approx(45.0, abs=1e-6)


@pytest.mark.fast
def test_angle_ignores_confidence_third_element():
    """3-element [y, x, conf] keypoints must produce the exact same 2D angle."""
    a_2d, b_2d, c_2d = [0.0, 0.0], [0.0, 100.0], [100.0, 100.0]
    a_3d, b_3d, c_3d = [0.0, 0.0, 0.12], [0.0, 100.0, 0.99], [100.0, 100.0, 0.35]

    assert angle(a_3d, b_3d, c_3d) == pytest.approx(angle(a_2d, b_2d, c_2d), abs=1e-6)
    assert angle(a_3d, b_3d, c_3d) == pytest.approx(90.0, abs=1e-6)


@pytest.mark.fast
def test_angle_zero_norm_returns_zero():
    assert angle([50, 50, 0.9], [50, 50, 0.9], [100, 50, 0.9]) == 0.0
    assert angle([10, 20, 0.9], [50, 50, 0.9], [50, 50, 0.9]) == 0.0
    assert angle([0, 0], [0, 0], [0, 0]) == 0.0


# ---------------------------------------------------------------------------
# Perceiver letterbox unpadding + alias tests
# ---------------------------------------------------------------------------

@pytest.mark.fast
def test_perceiver_alias_and_letterbox_unpadding(stub_movenet):
    assert Perceiver is Perciever

    p = Perceiver(stub_movenet)
    kps = np.zeros((1, 1, 17, 3), dtype=np.float32)

    # Landscape 640x480: max_dim=640, pad_y=(640-480)/2=80, pad_x=0.
    # Original pixel (y=120, x=160) -> padded norm y=(120+80)/640=0.3125, x=160/640=0.25
    # Original pixel (y=280, x=320) -> padded norm y=(280+80)/640=0.5625, x=320/640=0.50
    kps[0, 0, 5] = [0.3125, 0.25, 0.95]
    kps[0, 0, 7] = [0.5625, 0.50, 0.95]
    kps[0, 0, 9] = [0.3125, 0.75, 0.95]  # original (y=120, x=480) -> exact 90 deg at idx 7
    p.keypoints = kps

    pts = p.collect([5, 7, 9], frameShape=(480, 640, 3))
    assert pts[0, 0] == pytest.approx(120.0, abs=1e-3)
    assert pts[0, 1] == pytest.approx(160.0, abs=1e-3)
    assert pts[1, 0] == pytest.approx(280.0, abs=1e-3)
    assert pts[1, 1] == pytest.approx(320.0, abs=1e-3)
    assert angle(*pts) == pytest.approx(90.0, abs=1e-3)

    # Portrait 480x640 (h=640, w=480): max_dim=640, pad_y=0, pad_x=80
    kps[0, 0, 6] = [0.5, (240 + 80) / 640.0, 0.9]
    pts_portrait = p.collect([6], frameShape=(640, 480, 3))
    assert pts_portrait[0, 0] == pytest.approx(320.0, abs=1e-3)
    assert pts_portrait[0, 1] == pytest.approx(240.0, abs=1e-3)


# ---------------------------------------------------------------------------
# Pushups tests
# ---------------------------------------------------------------------------

def _pushup_frame(perceiver: SyntheticPerceiver, elbow_deg: float, body_deg: float, side='L', conf=0.9):
    shoulder = (200.0, 200.0)
    hip = (200.0, 350.0)
    ankle = _point_at_angle(hip, shoulder, body_deg, length=150.0)
    elbow = (280.0, 200.0)
    wrist = _point_at_angle(elbow, shoulder, elbow_deg, length=80.0)

    if side == 'L':
        perceiver.set_all({
            5: (*shoulder, conf),
            7: (*elbow, conf),
            9: (*wrist, conf),
            11: (*hip, conf),
            15: (*ankle, conf),
        })
    else:
        perceiver.set_all({
            6: (*shoulder, conf),
            8: (*elbow, conf),
            10: (*wrist, conf),
            12: (*hip, conf),
            16: (*ankle, conf),
        })


@pytest.mark.fast
def test_pushups_good_rep_and_no_jitter_double_count():
    p = SyntheticPerceiver()
    ex = Pushups(p)
    frame = np.zeros((480, 640, 3), dtype=np.uint8)

    # Top position
    for _ in range(5):
        _pushup_frame(p, elbow_deg=170.0, body_deg=175.0)
        res = ex.process(frame)
    assert res['clear'] is True
    assert ex.reps == 0

    # Bottom + jitter around 100° must NOT double-count
    for deg in [90.0, 90.0, 90.0, 90.0, 90.0, 105.0, 95.0, 108.0, 92.0]:
        _pushup_frame(p, elbow_deg=deg, body_deg=175.0)
        ex.process(frame)
    assert ex.down is True
    assert ex.reps == 0

    # Ascent to lockout -> counts 1 good rep
    for _ in range(5):
        _pushup_frame(p, elbow_deg=165.0, body_deg=175.0)
        res = ex.process(frame)

    assert ex.reps == 1
    assert ex.goodReps == 1
    assert res['grade'] == 'GOOD'
    assert res['feedback'] == 'Great rep!'


@pytest.mark.fast
def test_pushups_bad_alignment_and_dynamic_side_switch():
    p = SyntheticPerceiver()
    ex = Pushups(p)
    frame = np.zeros((480, 640, 3), dtype=np.uint8)

    # Low confidence must NOT lock side
    _pushup_frame(p, elbow_deg=170.0, body_deg=175.0, side='R', conf=0.2)
    res = ex.process(frame)
    assert res['clear'] is False
    assert ex.side is None
    assert res['grade'] == 'READY'

    # Lock right side, then drop right confidence and bring up left -> switches to L
    _pushup_frame(p, elbow_deg=170.0, body_deg=175.0, side='R', conf=0.9)
    ex.process(frame)
    assert ex.side == 'R'

    _pushup_frame(p, elbow_deg=170.0, body_deg=130.0, side='L', conf=0.9)
    ex.process(frame)
    assert ex.side == 'L'

    # Complete rep with sagging hips (body_deg=130 < 155)
    for _ in range(5):
        _pushup_frame(p, elbow_deg=85.0, body_deg=130.0, side='L', conf=0.9)
        ex.process(frame)
    for _ in range(5):
        _pushup_frame(p, elbow_deg=165.0, body_deg=130.0, side='L', conf=0.9)
        res = ex.process(frame)

    assert ex.reps == 1
    assert ex.goodReps == 0
    assert res['grade'] == 'BAD'
    assert 'hips' in res['feedback'].lower()


# ---------------------------------------------------------------------------
# LegRaise tests
# ---------------------------------------------------------------------------

def _legraise_frame(perceiver: SyntheticPerceiver, hip_deg: float, knee_deg: float, side='L', conf=0.9):
    shoulder = (350.0, 120.0)
    hip = (350.0, 260.0)
    knee = _point_at_angle(hip, shoulder, hip_deg, length=120.0)
    ankle = _point_at_angle(knee, hip, knee_deg, length=120.0)

    if side == 'L':
        perceiver.set_all({
            5: (*shoulder, conf),
            11: (*hip, conf),
            13: (*knee, conf),
            15: (*ankle, conf),
        })
    else:
        perceiver.set_all({
            6: (*shoulder, conf),
            12: (*hip, conf),
            14: (*knee, conf),
            16: (*ankle, conf),
        })


@pytest.mark.fast
def test_legraise_symmetric_confidence_and_good_rep():
    p = SyntheticPerceiver()
    ex = LegRaise(p)
    frame = np.zeros((480, 640, 3), dtype=np.uint8)

    # 0.40 on left must NOT pass (symmetric >= 0.45 required)
    _legraise_frame(p, hip_deg=170.0, knee_deg=175.0, side='L', conf=0.40)
    res = ex.process(frame)
    assert res['clear'] is False
    assert ex.side is None

    # Good straight-leg raise: down (170°) -> up (95°) -> controlled descent (165°)
    for _ in range(5):
        _legraise_frame(p, hip_deg=170.0, knee_deg=170.0, side='L', conf=0.9)
        ex.process(frame)
    for _ in range(5):
        _legraise_frame(p, hip_deg=95.0, knee_deg=165.0, side='L', conf=0.9)
        ex.process(frame)
    for _ in range(5):
        _legraise_frame(p, hip_deg=165.0, knee_deg=170.0, side='L', conf=0.9)
        res = ex.process(frame)

    assert ex.reps == 1
    assert ex.goodReps == 1
    assert res['grade'] == 'GOOD'
    assert res['feedback'] == 'Great rep!'


@pytest.mark.fast
def test_legraise_bent_knees_graded_bad_and_no_div_by_zero():
    p = SyntheticPerceiver()
    ex = LegRaise(p)
    frame = np.zeros((480, 640, 3), dtype=np.uint8)

    # Zero-angle degenerate pose must never raise ZeroDivisionError
    p.set_all({
        5: (300.0, 200.0, 0.9),
        11: (300.0, 200.0, 0.9),
        13: (300.0, 200.0, 0.9),
        15: (300.0, 200.0, 0.9),
    })
    ex.process(frame)

    # Reset cleanly for bent-knee rep
    ex = LegRaise(p)
    for _ in range(5):
        _legraise_frame(p, hip_deg=170.0, knee_deg=110.0)
        ex.process(frame)
    for _ in range(5):
        _legraise_frame(p, hip_deg=95.0, knee_deg=110.0)
        ex.process(frame)
    for _ in range(5):
        _legraise_frame(p, hip_deg=165.0, knee_deg=110.0)
        res = ex.process(frame)

    assert ex.reps == 1
    assert ex.goodReps == 0
    assert res['grade'] == 'BAD'
    assert 'straight' in res['feedback'].lower()


# ---------------------------------------------------------------------------
# ShoulderPress tests
# ---------------------------------------------------------------------------

def _shoulderpress_frame(perceiver: SyntheticPerceiver, elbow_deg: float, overhead: bool, conf=0.9):
    # Left arm: shoulder (240, 200), right arm: shoulder (240, 440)
    l_sh = (240.0, 200.0)
    r_sh = (240.0, 440.0)

    if overhead:
        # Elbow slightly out/up, wrist ABOVE shoulder (smaller y)
        l_el = (230.0, 140.0)
        r_el = (230.0, 500.0)
        l_wr = _point_at_angle(l_el, l_sh, elbow_deg, length=80.0)
        r_wr = _point_at_angle(r_el, r_sh, -elbow_deg, length=80.0)
        # Ensure wrists are above shoulders (y < 240)
        if l_wr[0] >= l_sh[0]:
            l_wr = _point_at_angle(l_el, l_sh, -elbow_deg, length=80.0)
        if r_wr[0] >= r_sh[0]:
            r_wr = _point_at_angle(r_el, r_sh, elbow_deg, length=80.0)
    else:
        # Arms hanging down (bicep curl position): wrist BELOW shoulder (larger y)
        l_el = (320.0, 200.0)
        r_el = (320.0, 440.0)
        l_wr = _point_at_angle(l_el, l_sh, elbow_deg, length=80.0)
        r_wr = _point_at_angle(r_el, r_sh, -elbow_deg, length=80.0)

    perceiver.set_all({
        5: (*l_sh, conf),
        7: (*l_el, conf),
        9: (*l_wr, conf),
        6: (*r_sh, conf),
        8: (*r_el, conf),
        10: (*r_wr, conf),
    })


@pytest.mark.fast
def test_shoulderpress_coco_indices_good_rep_and_bicep_curl_rejected():
    p = SyntheticPerceiver()
    ex = ShoulderPress(p)
    frame = np.zeros((480, 640, 3), dtype=np.uint8)

    # Verify swapped COCO indices are fixed
    assert ex.keypoints['left'] == [5, 7, 9]
    assert ex.keypoints['right'] == [6, 8, 10]

    # Bicep curl (arms down, wrists below shoulders at extension) must NOT count
    for _ in range(5):
        _shoulderpress_frame(p, elbow_deg=170.0, overhead=False)
        ex.process(frame)
    for _ in range(5):
        _shoulderpress_frame(p, elbow_deg=65.0, overhead=False)
        ex.process(frame)
    for _ in range(5):
        _shoulderpress_frame(p, elbow_deg=170.0, overhead=False)
        res = ex.process(frame)
    assert ex.reps == 0
    assert 'overhead' in res['feedback'].lower()

    # Proper overhead shoulder press: bottom 85° -> overhead lockout 170°
    for _ in range(5):
        _shoulderpress_frame(p, elbow_deg=85.0, overhead=True)
        ex.process(frame)
    for _ in range(5):
        _shoulderpress_frame(p, elbow_deg=170.0, overhead=True)
        res = ex.process(frame)

    assert ex.reps == 1
    assert ex.goodReps == 1
    assert res['grade'] == 'GOOD'
    assert res['feedback'] == 'Great rep!'


@pytest.mark.fast
def test_shoulderpress_shallow_rep_graded_bad():
    p = SyntheticPerceiver()
    ex = ShoulderPress(p)
    frame = np.zeros((480, 640, 3), dtype=np.uint8)

    for _ in range(5):
        _shoulderpress_frame(p, elbow_deg=170.0, overhead=True)
        ex.process(frame)
    # Only drop to 105° (enters rack <= 115°, but misses <= 95° depth)
    for _ in range(5):
        _shoulderpress_frame(p, elbow_deg=105.0, overhead=True)
        ex.process(frame)
    for _ in range(5):
        _shoulderpress_frame(p, elbow_deg=170.0, overhead=True)
        res = ex.process(frame)

    assert ex.reps == 1
    assert ex.goodReps == 0
    assert res['grade'] == 'BAD'


# ---------------------------------------------------------------------------
# Squats tests
# ---------------------------------------------------------------------------

def _squat_frame(perceiver: SyntheticPerceiver, knee_deg: float, hip_deg: float, side='L', conf=0.9):
    ankle = (450.0, 320.0)
    knee = (330.0, 320.0)
    hip = _point_at_angle(knee, ankle, -knee_deg, length=120.0)
    shoulder = _point_at_angle(hip, knee, hip_deg, length=130.0)

    if side == 'L':
        perceiver.set_all({
            5: (*shoulder, conf),
            11: (*hip, conf),
            13: (*knee, conf),
            15: (*ankle, conf),
        })
    else:
        perceiver.set_all({
            6: (*shoulder, conf),
            12: (*hip, conf),
            14: (*knee, conf),
            16: (*ankle, conf),
        })


@pytest.mark.fast
def test_squats_good_parallel_rep():
    p = SyntheticPerceiver()
    ex = Squats(p)
    frame = np.zeros((480, 640, 3), dtype=np.uint8)

    # Stand -> hit parallel (knee 90°, upright torso hip 80°) -> stand
    for _ in range(5):
        _squat_frame(p, knee_deg=175.0, hip_deg=175.0)
        ex.process(frame)
    for _ in range(5):
        _squat_frame(p, knee_deg=90.0, hip_deg=80.0)
        ex.process(frame)
    for _ in range(5):
        _squat_frame(p, knee_deg=175.0, hip_deg=175.0)
        res = ex.process(frame)

    assert ex.reps == 1
    assert ex.goodReps == 1
    assert res['grade'] == 'GOOD'
    assert res['feedback'] == 'Great rep!'


@pytest.mark.fast
def test_squats_shallow_and_collapsed_torso_graded_bad():
    p = SyntheticPerceiver()
    ex = Squats(p)
    frame = np.zeros((480, 640, 3), dtype=np.uint8)

    # Shallow squat: knee drops to 103° (<= 105° triggers down, > 100° misses parallel)
    for _ in range(5):
        _squat_frame(p, knee_deg=175.0, hip_deg=175.0)
        ex.process(frame)
    for _ in range(5):
        _squat_frame(p, knee_deg=103.0, hip_deg=95.0)
        ex.process(frame)
    for _ in range(5):
        _squat_frame(p, knee_deg=175.0, hip_deg=175.0)
        res = ex.process(frame)

    assert ex.reps == 1
    assert ex.goodReps == 0
    assert res['grade'] == 'BAD'
    assert 'parallel' in res['feedback'].lower()

    # Collapsed torso squat: knee hits 90° but hip collapses to 40° (< 55°)
    for _ in range(5):
        _squat_frame(p, knee_deg=90.0, hip_deg=40.0)
        ex.process(frame)
    for _ in range(5):
        _squat_frame(p, knee_deg=175.0, hip_deg=175.0)
        res = ex.process(frame)

    assert ex.reps == 2
    assert ex.goodReps == 0
    assert res['grade'] == 'BAD'
    assert 'upright' in res['feedback'].lower()
