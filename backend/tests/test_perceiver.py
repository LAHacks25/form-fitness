"""
Regression tests for the Perciever refactor (REF-03).

Perciever must accept an injected model module (no internal hub.load),
expose self.keypoints = None on construction, and populate keypoints
after detect() runs against a stub MoveNet.
"""
import numpy as np
import pytest

from pose_estimation.Perceiver import Perciever


def test_perciever_requires_model_module_argument():
    """Perciever() with no args must raise TypeError — the refactor made it mandatory."""
    with pytest.raises(TypeError):
        Perciever()  # type: ignore[call-arg]


def test_perciever_constructs_with_stub_module(stub_movenet):
    """Passing a fake module constructs successfully; keypoints starts as None."""
    p = Perciever(stub_movenet)
    assert p.keypoints is None
    assert p.input_size == 192


def test_perciever_detect_populates_keypoints():
    """After detect(), keypoints is a numpy array (Pitfall 2 — explicit initial None).

    Builds a fake model whose serving_default returns a TF tensor (matching
    real MoveNet output), bypassing the autouse stub which returns numpy.
    """
    import tensorflow as tf

    class FakeSig:
        def __call__(self, *args, **kwargs):
            return {"output_0": tf.constant(np.zeros((1, 1, 17, 3), dtype=np.float32))}

    class FakeModule:
        def __init__(self):
            self.signatures = {"serving_default": FakeSig()}

    p = Perciever(FakeModule())
    frame = np.zeros((480, 640, 3), dtype=np.uint8)
    p.detect(frame)
    assert p.keypoints is not None
    assert isinstance(p.keypoints, np.ndarray)


def test_perciever_does_not_call_hub_load_in_init(stub_movenet, monkeypatch):
    """Sanity: importing/instantiating Perciever must not trigger hub.load anywhere."""
    import tensorflow_hub as hub

    calls = []
    monkeypatch.setattr(hub, "load", lambda *a, **kw: calls.append(("load", a, kw)) or stub_movenet)

    Perciever(stub_movenet)
    assert calls == [], "Perciever.__init__ must not call hub.load — REF-03"
