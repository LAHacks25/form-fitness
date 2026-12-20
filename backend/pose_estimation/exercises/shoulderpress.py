from collections import deque
import numpy as np

from pose_estimation.exercises.Exercise import Exercise
from pose_estimation.utils.angle import angle


class ShoulderPress(Exercise):
    CONFIDENCE_THRESHOLD = 0.45
    RACK_ENTER_THRESHOLD = 115.0
    BOTTOM_GOOD_THRESHOLD = 95.0
    LOCKOUT_THRESHOLD = 155.0

    def __init__(self, perceiver):
        super().__init__(perceiver)
        self.keypoints = {
            'left': [5, 7, 9],    # left shoulder, left elbow, left wrist
            'right': [6, 8, 10],  # right shoulder, right elbow, right wrist
        }
        self.bestKps = None

        self.reps = 0
        self.goodReps = 0
        self.formGrade = 'READY'
        self.feedback = 'Face the camera with both arms visible'
        self.minAngle = 180.0
        self.down = False
        self.angleWindow = deque(maxlen=5)

    def process(self, frame):
        self.perceiver.detect(frame)

        if not self.verify():
            self.formGrade = 'READY'
            self.feedback = 'Face the camera with both arms visible'
            return {
                'grade': self.formGrade,
                'reps': self.reps,
                'goodReps': self.goodReps,
                'feedback': self.feedback,
                'clear': False,
            }

        left_points = self.perceiver.collect(self.keypoints['left'], frame.shape)
        right_points = self.perceiver.collect(self.keypoints['right'], frame.shape)
        self.points = np.concatenate([left_points, right_points])

        left_angle = angle(*left_points)
        right_angle = angle(*right_points)
        avg_angle = (left_angle + right_angle) / 2.0
        self.angleWindow.append(avg_angle)
        smooth_angle = float(np.mean(self.angleWindow))

        # In image pixel coordinates y decreases upward: wrist_y < shoulder_y means overhead
        wrists_above_shoulders = (
            left_points[2][0] < left_points[0][0]
            and right_points[2][0] < right_points[0][0]
        )

        just_completed = False

        if smooth_angle <= self.RACK_ENTER_THRESHOLD:
            self.down = True
            self.minAngle = min(self.minAngle, smooth_angle)
        elif self.down:
            self.minAngle = min(self.minAngle, smooth_angle)

        if smooth_angle >= self.LOCKOUT_THRESHOLD and self.down:
            if wrists_above_shoulders:
                self.reps += 1
                if self.minAngle <= self.BOTTOM_GOOD_THRESHOLD:
                    self.goodReps += 1
                    self.formGrade = 'GOOD'
                    self.feedback = 'Great rep!'
                else:
                    self.formGrade = 'BAD'
                    self.feedback = 'Lower weights to shoulder level (90°)'
                just_completed = True
            else:
                # Arms extended downward (e.g. bicep curl) — do not count as shoulder press
                self.formGrade = 'BAD'
                self.feedback = 'Press weights overhead above shoulders'
                just_completed = True

            self.minAngle = 180.0
            self.down = False

        if not just_completed:
            if self.down:
                if smooth_angle <= self.BOTTOM_GOOD_THRESHOLD:
                    self.formGrade = 'GOOD'
                    self.feedback = 'Press straight overhead to full lockout'
                elif wrists_above_shoulders:
                    self.feedback = 'Extend arms fully overhead'
                else:
                    self.feedback = 'Lower weights to shoulder level (90°)'
            elif not wrists_above_shoulders:
                if self.reps == 0:
                    self.formGrade = 'READY'
                self.feedback = 'Press weights overhead above shoulders'
            elif self.reps == 0:
                self.formGrade = 'READY'
                self.feedback = 'Lower weights to shoulder level'

        return {
            'grade': self.formGrade,
            'reps': self.reps,
            'goodReps': self.goodReps,
            'feedback': self.feedback,
            'clear': True,
        }

    def verify(self):
        idxs = self.keypoints['left'] + self.keypoints['right']
        kpts = self.perceiver.collect(idxs)
        conf = float(np.mean([kp[2] for kp in kpts]))
        return conf >= self.CONFIDENCE_THRESHOLD
