import { Camera, Crosshair, ListChecks } from "lucide-react";
import { getExerciseConfig, type ExerciseId } from "@/lib/pose/types";
import { cn } from "@/lib/utils";

interface ExerciseFormGuideProps {
  exercise: ExerciseId | null;
  className?: string;
}

/**
 * ExerciseFormGuide — flush 3-column hardware hairline specification strip
 * underneath the studio viewport displaying TARGET MUSCLES, CAMERA SETUP,
 * and FORM CHECKPOINTS.
 */
export function ExerciseFormGuide({
  exercise,
  className,
}: ExerciseFormGuideProps) {
  if (!exercise) {
    return (
      <section
        aria-label="Exercise form guide"
        className={cn(
          "grid grid-cols-1 divide-y divide-border bg-[#121214] md:grid-cols-3 md:divide-x md:divide-y-0",
          className
        )}
      >
        <div className="p-4">
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
            <Crosshair className="h-3 w-3 text-[#D4FF00]" aria-hidden="true" />
            <span>TARGET MUSCLES</span>
          </div>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
            STANDBY // SELECT MOVEMENT
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
            <Camera className="h-3 w-3 text-[#8A8A93]" aria-hidden="true" />
            <span>CAMERA SETUP</span>
          </div>
          <p className="mt-2 font-sans text-xs leading-relaxed text-[#8A8A93]">
            Choose a movement above to load camera framing and biomechanical
            alignment rules.
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
            <ListChecks className="h-3 w-3 text-[#8A8A93]" aria-hidden="true" />
            <span>FORM CHECKPOINTS</span>
          </div>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-[#8A8A93]">
            03 METRICS ARMED ON SELECT
          </p>
        </div>
      </section>
    );
  }

  const config = getExerciseConfig(exercise);

  return (
    <section
      aria-label={`${config.label} form guide`}
      className={cn(
        "grid grid-cols-1 divide-y divide-border bg-[#121214] md:grid-cols-12 md:divide-x md:divide-y-0",
        className
      )}
    >
      {/* Column 1: TARGET MUSCLES */}
      <div className="p-4 md:col-span-3">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
          <Crosshair className="h-3 w-3 text-[#D4FF00]" aria-hidden="true" />
          <span>TARGET MUSCLES</span>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {config.muscles.map((muscle) => (
            <span
              key={muscle}
              className="rounded-sm border border-[#242428] bg-[#18181B] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#F4F4F0]"
            >
              {muscle}
            </span>
          ))}
        </div>
      </div>

      {/* Column 2: CAMERA SETUP */}
      <div className="p-4 md:col-span-4">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
          <Camera className="h-3 w-3 text-[#D4FF00]" aria-hidden="true" />
          <span>CAMERA SETUP</span>
        </div>
        <p className="mt-2 font-sans text-xs leading-relaxed text-[#F4F4F0]/90">
          {config.cameraAngleTip}
        </p>
      </div>

      {/* Column 3: FORM CHECKPOINTS */}
      <div className="p-4 md:col-span-5">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
          <ListChecks className="h-3 w-3 text-[#D4FF00]" aria-hidden="true" />
          <span>FORM CHECKPOINTS</span>
        </div>
        <ul className="mt-2 space-y-1.5">
          {config.formChecklist.map((item, idx) => (
            <li
              key={item}
              className="flex items-start gap-2 font-sans text-xs leading-snug text-[#F4F4F0]/90"
            >
              <span className="mt-0.5 shrink-0 font-mono text-[10px] font-bold text-[#D4FF00]">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
