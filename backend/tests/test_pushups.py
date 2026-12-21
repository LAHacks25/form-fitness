"""
REF-07 regression test.

Asserts that Pushups.process() calls perceiver.detect() exactly once per
frame — the redundant call that was previously inside update_reps() has
been removed.
"""
import numpy as np
import pytest
from unittest.mock import MagicMock


def make_mock_perceiver():
    """
    Build a Mock perceiver whose:
    - detect() returns the mock itself (matches real API)
    - collect() returns arrays that satisfy verify(), grade(), and update_reps()
      without crashing.

    The real perceiver returns shape (N, 3) arrays with [y, x, confidence].
    For verify(): we return a (3, 3) array with high-confidence values so
    both left and right sides clear the 0.5 threshold.
    For update_reps() (2 keypoints): return (2, 3) array.
    """
    mock = MagicMock()
    mock.detect.return_value = mock

    # Default collect: return 3-row array (covers verify's 3-point keypoint groups)
    # and also works for grade's 3-point group.
    three_kps = np.array([[0.5, 0.5, 0.9], [0.6, 0.6, 0.9], [0.7, 0.7, 0.9]])
    two_kps = np.array([[0.3, 0.3, 0.9], [0.8, 0.8, 0.9]])

    def collect_side_effect(indices, frameShape=None):
        if len(indices) == 2:
            return two_kps
        return three_kps

    mock.collect.side_effect = collect_side_effect
    return mock


def test_update_reps_does_not_call_detect():
    """
    REF-07: After one call to process(), detect should have been called
    exactly once (inside process(), not a second time inside update_reps()).
    """
    from pose_estimation.exercises.pushups import Pushups

    mock_perceiver = make_mock_perceiver()
    pushups = Pushups(mock_perceiver)

    fake_frame = np.zeros((480, 640, 3), dtype=np.uint8)
    pushups.process(fake_frame)

    assert mock_perceiver.detect.call_count == 1, (
        f"Expected detect() called exactly once after process(), "
        f"but got {mock_perceiver.detect.call_count}. "
        "The redundant detect() call inside update_reps() was likely re-introduced."
    )


def test_detect_called_once_per_process_call():
    """
    Calling process() a second time should result in exactly 2 total detect()
    calls — one per process() invocation.
    """
    from pose_estimation.exercises.pushups import Pushups

    mock_perceiver = make_mock_perceiver()
    pushups = Pushups(mock_perceiver)

    fake_frame = np.zeros((480, 640, 3), dtype=np.uint8)
    pushups.process(fake_frame)
    assert mock_perceiver.detect.call_count == 1

    pushups.process(fake_frame)
    assert mock_perceiver.detect.call_count == 2, (
        f"Expected 2 detect() calls after 2 process() calls, "
        f"got {mock_perceiver.detect.call_count}."
    )
