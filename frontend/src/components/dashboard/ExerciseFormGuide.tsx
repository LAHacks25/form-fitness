import { Camera, CheckCircle2, Target } from "lucide-react";
import { getExerciseConfig, type ExerciseId } from "@/lib/pose/types";

interface ExerciseFormGuideProps {
  exercise: ExerciseId | null;
}

/**
 * ExerciseFormGuide — compact coaching reference card shown beneath the live
 * studio monitor. Pulls single-source-of-truth muscle groups, camera setup
 * tips, and 3-point biomechanical checklist from EXERCISES config.
 */
export function ExerciseFormGuide({ exercise }: ExerciseFormGuideProps) {
  if (!exercise) {
    return (
      <section
        aria-label="Exercise form guide"
        className="rounded-2xl border border-border bg-card p-5"
      >
        <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
          <Target className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Exercise Form Guide</span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose an exercise above to view target muscles, camera positioning
          tips, and a 3-point biomechanical form checklist before starting your
          camera.
        </p>
      </section>
    );
  }

  const config = getExerciseConfig(exercise);

  return (
    <section
      aria-label={`${config.label} form guide`}
      className="rounded-2xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground">
            {config.label} Form Guide
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {config.muscles.map((muscle) => (
            <span
              key={muscle}
              className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
            >
              {muscle}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-3.5 grid gap-4 md:grid-cols-12">
        {/* Camera positioning tip */}
        <div className="rounded-xl border border-border bg-muted/30 p-3.5 md:col-span-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Camera className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Camera Setup</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-foreground/90">
            {config.cameraAngleTip}
          </p>
        </div>

        {/* 3-point form checklist */}
        <div className="md:col-span-7">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            3-Point Form Checklist
          </div>
          <ul className="mt-2 space-y-1.5">
            {config.formChecklist.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90"
              >
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
