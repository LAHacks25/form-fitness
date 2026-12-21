import { useState } from "react";
import { Camera, ChevronDown } from "lucide-react";
import { getExerciseConfig, type ExerciseId } from "@/lib/pose/types";
import { cn } from "@/lib/utils";

interface ExerciseFormGuideProps {
  exercise: ExerciseId | null;
  className?: string;
}

/**
 * ExerciseFormGuide — calm single-line helper strip below the video frame
 * displaying camera setup and key form cues, with an optional quiet expand.
 */
export function ExerciseFormGuide({
  exercise,
  className,
}: ExerciseFormGuideProps) {
  const [expanded, setExpanded] = useState(false);

  if (!exercise) {
    return (
      <section
        aria-label="Exercise form guide"
        className={cn(
          "flex items-center gap-2 px-1 py-1 text-xs text-muted-foreground",
          className
        )}
      >
        <Camera className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        <span className="truncate">
          Choose an exercise above to see camera positioning and form cues.
        </span>
      </section>
    );
  }

  const config = getExerciseConfig(exercise);

  return (
    <section
      aria-label={`${config.label} form guide`}
      className={cn("px-1 py-1", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <Camera
            className="h-3.5 w-3.5 shrink-0 opacity-70"
            aria-hidden="true"
          />
          <span className="truncate">
            {config.cameraAngleTip}
            <span className="mx-1.5 opacity-50" aria-hidden="true">
              ·
            </span>
            {config.shortCue}
          </span>
        </p>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <span>{expanded ? "Hide cues" : "Key cues"}</span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-200",
              expanded && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
      </div>

      {expanded && (
        <div className="mt-2.5 rounded-lg border border-border bg-card/60 px-4 py-3 text-xs text-muted-foreground">
          <ul className="space-y-1.5">
            {config.formChecklist.map((item) => (
              <li key={item} className="flex items-start gap-2 leading-relaxed">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60"
                />
                <span className="text-foreground/85">{item}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
            Targets: {config.muscles.join(" · ")}
          </p>
        </div>
      )}
    </section>
  );
}
