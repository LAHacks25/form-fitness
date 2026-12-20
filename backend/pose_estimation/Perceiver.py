import cv2
import numpy as np
import tensorflow as tf


class Perciever:
    def __init__(self, model_module):
        self.model = model_module
        self.input_size = 192
        self.keypoints = None

    def detect(self, frame):
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        resized = tf.image.resize_with_pad(
            tf.expand_dims(rgb, axis=0), self.input_size, self.input_size
        )
        input_tensor = tf.cast(resized, dtype=tf.int32)

        marked = self.model.signatures['serving_default'](input_tensor)
        output = marked['output_0']
        self.keypoints = output.numpy() if hasattr(output, 'numpy') else np.asarray(output)

        return self

    def collect(self, indices, frameShape=None):
        if self.keypoints is None:
            raise Exception('Must detect keypoints first.')

        selected = np.array(
            [self.keypoints[0, 0, idx] for idx in indices], dtype=np.float64
        )

        if frameShape is not None:
            h, w = float(frameShape[0]), float(frameShape[1])
            # Undo tf.image.resize_with_pad letterboxing into original pixel space.
            # MoveNet returns normalized [y, x, conf] relative to the padded square
            # whose side corresponds to max(h, w) in original pixel coordinates.
            max_dim = max(h, w)
            pad_y = (max_dim - h) / 2.0
            pad_x = (max_dim - w) / 2.0
            selected[:, 0] = selected[:, 0] * max_dim - pad_y
            selected[:, 1] = selected[:, 1] * max_dim - pad_x

        return selected


Perceiver = Perciever
