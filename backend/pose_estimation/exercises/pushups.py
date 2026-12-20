from collections import deque
import numpy as np

from pose_estimation.exercises.Exercise import Exercise
from pose_estimation.utils.angle import angle


class Pushups(Exercise):
    CONFIDENCE_THRESHOLD = 0.4
    BODY_ALIGN_MIN_ANGLE = 155.0
    ELBOW_DOWN_THRESHOLD = 100.0
    ELBOW_UP_THRESHOLD = 145.0

    def __init__(self, perceiver):
        super().__init__(perceiver)

        self.keypoints = {
            'left': [5, 11, 15],   # shoulder, hip, ankle
            'right': [6, 12, 16],
            'armL': [5, 7, 9],     # shoulder, elbow, wrist
            'armR': [6, 8, 10],
        }

        self.side = None
        self.bestKps = None

        self.formGrade = 'READY'
        self.feedback = 'Position your full body in frame'
        self.reps = 0
        self.goodReps = 0
        self.down = False
        self.repFormGood = True

        self.smoothingWindow = deque(maxlen=5)
        self.elbowWindow = deque(maxlen=5)

    def _side_confidence(self, side: str) -> float:
        form_key = 'left' if side == 'L' else 'right'
        arm_key = 'arm' + side
        form_kps = self.perceiver.collect(self.keypoints[form_key])
        arm_kps = self.perceiver.collect(self.keypoints[arm_key])
        form_conf = float(np.mean([kp[2] for kp in form_kps]))
        arm_conf = float(np.mean([kp[2] for kp in arm_kps]))
        return (form_conf + arm_conf) / 2.0

    def process(self, frame):
        self.perceiver.detect(frame)

        # Dynamically re-verify whenever no side is locked or current side loses confidence
        if self.side is None or self._side_confidence(self.side) < self.CONFIDENCE_THRESHOLD:
            if not self.verify():
                self.formGrade = 'READY'
                self.feedback = 'Position your full body in frame'
                return {
                    'grade': self.formGrade,
                    'reps': self.reps,
                    'goodReps': self.goodReps,
                    'feedback': self.feedback,
                    'clear': False,
                }

        theta = self.grade(frame)
        self.smoothingWindow.append(theta)
        smooth_body = float(np.mean(self.smoothingWindow))
        aligned = smooth_body >= self.BODY_ALIGN_MIN_ANGLE

        self.formGrade = 'GOOD' if aligned else 'BAD'
        self.update_reps(frame, aligned=aligned)

        return {
            'grade': self.formGrade,
            'reps': self.reps,
            'goodReps': self.goodReps,
            'feedback': self.feedback,
            'clear': True,
        }

    def verify(self):
        left_total_conf = self._side_confidence('L')
        right_total_conf = self._side_confidence('R')

        if left_total_conf >= right_total_conf:
            candidate_side = 'L'
            candidate_kps = self.keypoints['left']
            overall_conf = left_total_conf
        else:
            candidate_side = 'R'
            candidate_kps = self.keypoints['right']
            overall_conf = right_total_conf

        if overall_conf < self.CONFIDENCE_THRESHOLD:
            self.side = None
            self.bestKps = None
            return False

        if self.side != candidate_side:
            self.smoothingWindow.clear()
            self.elbowWindow.clear()

        self.side = candidate_side
        self.bestKps = candidate_kps
        return True

    def grade(self, frame):
        self.points = self.perceiver.collect(self.bestKps, frame.shape)
        return angle(*self.points)

    def update_reps(self, frame, aligned: bool = True):
        arm_kps = self.perceiver.collect(self.keypoints['arm' + self.side], frame.shape)
        elbow_angle = angle(*arm_kps)
        self.elbowWindow.append(elbow_angle)
        smooth_elbow = float(np.mean(self.elbowWindow))

        just_completed = False

        if smooth_elbow <= self.ELBOW_DOWN_THRESHOLD:
            if not self.down:
                self.down = True
                self.repFormGood = aligned
            else:
                self.repFormGood = self.repFormGood and aligned
        elif self.down:
            self.repFormGood = self.repFormGood and aligned
            if smooth_elbow >= self.ELBOW_UP_THRESHOLD:
                self.reps += 1
                if self.repFormGood and aligned:
                    self.goodReps += 1
                    self.formGrade = 'GOOD'
                    self.feedback = 'Great rep!'
                else:
                    self.formGrade = 'BAD'
                    self.feedback = 'Keep hips aligned'
                self.down = False
                self.repFormGood = True
                just_completed = True

        if not just_completed:
            if not aligned:
                self.feedback = 'Keep hips aligned'
            elif self.down:
                self.feedback = 'Push back up — keep core tight'
            elif self.ELBOW_DOWN_THRESHOLD < smooth_elbow < 140.0:
                self.feedback = 'Go deeper — bend elbows to 90°'
            elif self.reps == 0:
                self.feedback = 'Lower chest toward the floor'
