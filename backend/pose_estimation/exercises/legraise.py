from collections import deque
import numpy as np

from pose_estimation.exercises.Exercise import Exercise
from pose_estimation.utils.angle import angle


class LegRaise(Exercise):
    CONFIDENCE_THRESHOLD = 0.45
    KNEE_STRAIGHT_MIN_ANGLE = 145.0
    HIP_UP_THRESHOLD = 115.0
    HIP_DOWN_THRESHOLD = 150.0

    def __init__(self, perceiver):
        super().__init__(perceiver)

        self.keypoints = {
            'leftHip': [5, 11, 13],    # shoulder, hip, knee
            'rightHip': [6, 12, 14],
            'leftKnee': [11, 13, 15],  # hip, knee, ankle
            'rightKnee': [12, 14, 16],
        }

        self.side = None
        self.bestKps = None

        self.formGrade = 'READY'
        self.feedback = 'Lie sideways so full body is visible'
        self.reps = 0
        self.goodReps = 0
        self.up = False
        self.repFormGood = True

        self.kneeWindow = deque(maxlen=5)
        self.hipWindow = deque(maxlen=5)

    def _side_confidence(self, side: str) -> float:
        hip_key = 'leftHip' if side == 'L' else 'rightHip'
        knee_key = 'leftKnee' if side == 'L' else 'rightKnee'
        hip_kps = self.perceiver.collect(self.keypoints[hip_key])
        knee_kps = self.perceiver.collect(self.keypoints[knee_key])
        hip_conf = float(np.mean([kp[2] for kp in hip_kps]))
        knee_conf = float(np.mean([kp[2] for kp in knee_kps]))
        return (hip_conf + knee_conf) / 2.0

    def process(self, frame):
        self.perceiver.detect(frame)

        if self.side is None or self._side_confidence(self.side) < self.CONFIDENCE_THRESHOLD:
            if not self.verify():
                self.formGrade = 'READY'
                self.feedback = 'Lie sideways so full body is visible'
                return {
                    'grade': self.formGrade,
                    'reps': self.reps,
                    'goodReps': self.goodReps,
                    'feedback': self.feedback,
                    'clear': False,
                }

        knee_angle = self.grade(frame)
        self.kneeWindow.append(knee_angle)
        smooth_knee = float(np.mean(self.kneeWindow))
        legs_straight = smooth_knee >= self.KNEE_STRAIGHT_MIN_ANGLE

        self.formGrade = 'GOOD' if legs_straight else 'BAD'
        self.update_reps(frame, legs_straight=legs_straight)

        return {
            'grade': self.formGrade,
            'reps': self.reps,
            'goodReps': self.goodReps,
            'feedback': self.feedback,
            'clear': True,
        }

    def verify(self):
        left_conf = self._side_confidence('L')
        right_conf = self._side_confidence('R')

        if left_conf >= right_conf:
            candidate_side = 'L'
            candidate_kps = [self.keypoints['leftHip'], self.keypoints['leftKnee']]
            best_conf = left_conf
        else:
            candidate_side = 'R'
            candidate_kps = [self.keypoints['rightHip'], self.keypoints['rightKnee']]
            best_conf = right_conf

        if best_conf < self.CONFIDENCE_THRESHOLD:
            self.side = None
            self.bestKps = None
            return False

        if self.side != candidate_side:
            self.kneeWindow.clear()
            self.hipWindow.clear()

        self.side = candidate_side
        self.bestKps = candidate_kps
        return True

    def grade(self, frame):
        self.kneePoints = self.perceiver.collect(self.bestKps[1], frame.shape)
        return angle(*self.kneePoints)

    def update_reps(self, frame, legs_straight: bool = True):
        self.hipPoints = self.perceiver.collect(self.bestKps[0], frame.shape)
        hip_angle = angle(*self.hipPoints)
        self.hipWindow.append(hip_angle)
        smooth_hip = float(np.mean(self.hipWindow))

        just_completed = False

        if smooth_hip <= self.HIP_UP_THRESHOLD:
            if not self.up:
                self.up = True
                self.repFormGood = legs_straight
            else:
                self.repFormGood = self.repFormGood and legs_straight
        elif self.up:
            self.repFormGood = self.repFormGood and legs_straight
            if smooth_hip >= self.HIP_DOWN_THRESHOLD:
                self.reps += 1
                if self.repFormGood and legs_straight:
                    self.goodReps += 1
                    self.formGrade = 'GOOD'
                    self.feedback = 'Great rep!'
                else:
                    self.formGrade = 'BAD'
                    self.feedback = 'Keep your legs straight'
                self.up = False
                self.repFormGood = True
                just_completed = True

        if not just_completed:
            if not legs_straight:
                self.feedback = 'Keep your legs straight'
            elif self.up:
                self.feedback = 'Lower legs slowly with control'
            elif self.HIP_UP_THRESHOLD < smooth_hip < 145.0:
                self.feedback = 'Raise legs higher toward 90°'
            elif self.reps == 0:
                self.feedback = 'Raise legs up keeping knees straight'
