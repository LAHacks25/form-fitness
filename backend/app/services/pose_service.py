"""pose_service — exercise lookup helper. ZERO Flask imports."""


def exercise_cls_for(name: str, exercise_map: dict):
    if name not in exercise_map:
        raise KeyError(f'Unknown exercise: {name}')
    return exercise_map[name]
