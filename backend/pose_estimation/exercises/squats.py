from collections import deque
import numpy as np

from pose_estimation.exercises.Exercise import Exercise
from pose_estimation.utils.angle import angle


class Squats(Exercise):
    CONFIDENCE_THRESHOLD = 0.45
    KNEE_DOWN_THRESHOLD = 105.0
    KNEE_PARALLEL_THRESHOLD = 100.0
    KNEE_UP_THRESHOLD = 155.0
    HIP_UPRIGHT_MIN_ANGLE = 55.0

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
        self.feedback = 'Stand sideways so full body is visible'
        self.reps = 0
        self.goodReps = 0
        self.down = False
        self.minKneeAngle = 180.0
        self.minHipAngle = 180.0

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
                self.feedback = 'Stand sideways so full body is visible'
                return {
                    'grade': self.formGrade,
                    'reps': self.reps,
                    'goodReps': self.goodReps,
                    'feedback': self.feedback,
                    'clear': False,
                }

        hip_angle, knee_angle = self.grade(frame)
        self.hipWindow.append(hip_angle)
        self.kneeWindow.append(knee_angle)
        smooth_hip = float(np.mean(self.hipWindow))
        smooth_knee = float(np.mean(self.kneeWindow))

        self.update_reps(frame, smooth_hip=smooth_hip, smooth_knee=smooth_knee)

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
        self.hipPoints = self.perceiver.collect(self.bestKps[0], frame.shape)
        self.kneePoints = self.perceiver.collect(self.bestKps[1], frame.shape)
        return angle(*self.hipPoints), angle(*self.kneePoints)

    def update_reps(self, frame, smooth_hip: float = 180.0, smooth_knee: float = 180.0):
        just_completed = False

        if smooth_knee <= self.KNEE_DOWN_THRESHOLD:
            if not self.down:
                self.down = True
                self.minKneeAngle = smooth_knee
                self.minHipAngle = smooth_hip
            else:
                self.minKneeAngle = min(self.minKneeAngle, smooth_knee)
                self.minHipAngle = min(self.minHipAngle, smooth_hip)
        elif self.down:
            self.minKneeAngle = min(self.minKneeAngle, smooth_knee)
            self.minHipAngle = min(self.minHipAngle, smooth_hip)
            if smooth_knee >= self.KNEE_UP_THRESHOLD:
                self.reps += 1
                hit_parallel = self.minKneeAngle <= self.KNEE_PARALLEL_THRESHOLD
                torso_upright = self.minHipAngle >= self.HIP_UPRIGHT_MIN_ANGLE
                if hit_parallel and torso_upright:
                    self.goodReps += 1
                    self.formGrade = 'GOOD'
                    self.feedback = 'Great rep!'
                elif not torso_upright:
                    self.formGrade = 'BAD'
                    self.feedback = 'Keep chest up and torso upright'
                else:
                    self.formGrade = 'BAD'
                    self.feedback = 'Squat deeper — hit parallel'
                self.down = False
                self.minKneeAngle = 180.0
                self.minHipAngle = 180.0
                just_completed = True

        if not just_completed:
            if smooth_hip < self.HIP_UPRIGHT_MIN_ANGLE:
                self.formGrade = 'BAD'
                self.feedback = 'Keep chest up and torso upright'
            elif self.down:
                if self.minKneeAngle <= self.KNEE_PARALLEL_THRESHOLD:
                    self.formGrade = 'GOOD'
                    self.feedback = 'Drive up through your heels'
                else:
                    self.formGrade = 'BAD'
                    self.feedback = 'Squat deeper — hit parallel'
            elif self.KNEE_DOWN_THRESHOLD < smooth_knee < 145.0:
                self.feedback = 'Squat deeper — hit parallel'
            elif self.reps == 0:
                self.formGrade = 'READY'
                self.feedback = 'Lower hips back and down'
