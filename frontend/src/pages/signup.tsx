import { useRef, useState, type FormEvent } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";

import loginBgImg from "@/assets/login_background.jpg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="6"
        fill="#0A0A0B"
        stroke="#242428"
        strokeWidth="2"
      />
      <rect x="14" y="14" width="10" height="36" fill="#D4FF00" />
      <polygon points="14,14 50,14 45,23 14,23" fill="#D4FF00" />
      <polygon points="14,29 42,29 37,38 14,38" fill="#F4F4F0" />
      <rect x="42" y="42" width="8" height="8" fill="#D4FF00" />
    </svg>
  );
}

export default function Signup() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register, loginAsGuest } = useAuth();

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGuestLoading, setIsGuestLoading] = useState(false);

  const redirectTo =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname || "/dashboard";

  // Live password policy checks mirroring RegisterRequest (SEC-05)
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasDigit = /[0-9]/.test(password);

  const passwordRules = [
    { label: "8+ CHARS", met: hasMinLength },
    { label: "1 UPPERCASE", met: hasUppercase },
    { label: "1 NUMBER", met: hasDigit },
  ];

  function validateEmail(value: string): string {
    if (!value.trim()) return "Enter your email address.";
    if (!isValidEmail(value)) return "Enter a valid email address.";
    return "";
  }

  function validatePassword(value: string): string {
    if (value.length < 8) return "Password must be at least 8 characters.";
    if (!/[A-Z]/.test(value))
      return "Password must contain at least one uppercase letter.";
    if (!/[0-9]/.test(value))
      return "Password must contain at least one number.";
    return "";
  }

  function handleEmailBlur() {
    if (!email) return;
    const err = validateEmail(email);
    setEmailError(err);
    if (err) setLiveAnnouncement(`Email: ${err}`);
  }

  function handlePasswordBlur() {
    if (!password) return;
    const err = validatePassword(password);
    setPasswordError(err);
    if (err) setLiveAnnouncement(`Password: ${err}`);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitError("");
    setLiveAnnouncement("");

    const nextEmailError = validateEmail(email);
    const nextPasswordError = validatePassword(password);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError) {
      emailRef.current?.focus();
      return;
    }
    if (nextPasswordError) {
      passwordRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await register(email.trim(), password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      console.error("Error during registration:", err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Could not create account. Please try again.";
      setSubmitError(message);
      setLiveAnnouncement(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGuestLogin() {
    setSubmitError("");
    setIsGuestLoading(true);
    try {
      await loginAsGuest();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      console.error("Guest login error:", err);
      const message = "Could not start guest session. Please try again.";
      setSubmitError(message);
      setLiveAnnouncement(message);
    } finally {
      setIsGuestLoading(false);
    }
  }

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-background text-foreground lg:grid-cols-12">
      {/* Single polite live region for accessible error announcements */}
      <div aria-live="polite" className="visually-hidden">
        {liveAnnouncement}
      </div>

      {/* Left 6 Cols — Full-bleed Monochrome Editorial Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-[#0A0A0B] p-10 lg:col-span-6 lg:flex xl:p-14">
        <img
          src={loginBgImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center grayscale contrast-125 brightness-50"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-[#0A0A0B]/45 to-[#0A0A0B]/75"
        />

        <div className="relative z-10 flex items-center justify-between">
          <NavLink
            to="/"
            className="inline-flex items-center gap-2.5 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="size-7 shrink-0" />
            <span className="font-heading text-lg font-extrabold tracking-wider uppercase text-foreground">
              FORM <span className="text-primary">//</span> FITNESS
            </span>
          </NavLink>
          <span className="border border-border bg-[#0A0A0B]/85 px-2.5 py-1 font-mono text-[10px] font-medium tracking-[0.16em] uppercase text-muted-foreground">
            AUTH // 02
          </span>
        </div>

        <div className="relative z-10 max-w-lg space-y-4">
          <div className="font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-primary">
            NEW ATHLETE PROFILE
          </div>
          <h2 className="font-display text-5xl leading-[0.94] font-extrabold tracking-tight uppercase text-foreground xl:text-6xl">
            TRAIN WITH <span className="text-primary">PRECISION.</span>
            <br />
            LOG EVERY SESSION.
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Create an athlete account to persist session logs, track weekly
            tonnage, and refine every rep with real-time on-device pose AI.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-3 border-t border-border/80 pt-5 font-mono text-[11px] tracking-[0.14em] uppercase text-muted-foreground">
          <div>
            <span className="block font-bold text-foreground">17 JOINTS</span>
            <span className="text-[10px]">LIVE MESH</span>
          </div>
          <div>
            <span className="block font-bold text-primary">60 FPS</span>
            <span className="text-[10px]">ON-DEVICE</span>
          </div>
          <div>
            <span className="block font-bold text-foreground">PRIVATE</span>
            <span className="text-[10px]">ZERO UPLOAD</span>
          </div>
        </div>
      </aside>

      {/* Right 6 Cols — Matte Carbon Form Panel */}
      <main className="flex flex-col justify-between bg-background px-6 py-8 sm:px-10 lg:col-span-6 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between">
          <NavLink
            to="/"
            className="inline-flex items-center gap-2.5 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:invisible"
          >
            <BrandMark className="size-7 shrink-0" />
            <span className="font-heading text-base font-extrabold tracking-wider uppercase text-foreground">
              FORM <span className="text-primary">//</span> FITNESS
            </span>
          </NavLink>

          <NavLink
            to="/"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>HOME</span>
          </NavLink>
        </div>

        <div className="mx-auto w-full max-w-md py-10">
          <div className="mb-8 space-y-2">
            <div className="font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-primary">
              REGISTER // STUDIO
            </div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight uppercase text-foreground sm:text-5xl">
              CREATE YOUR ACCOUNT
            </h1>
            <p className="text-sm text-muted-foreground">
              Start tracking live pose form, rep quality, and training volume.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="space-y-2">
              <Label
                htmlFor="email"
                className="font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-muted-foreground"
              >
                Email
              </Label>
              <Input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                placeholder="athlete@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError("");
                }}
                onBlur={handleEmailBlur}
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                aria-invalid={emailError ? "true" : "false"}
                aria-describedby={emailError ? "email-error" : undefined}
                className="h-11 rounded-[4px] border-input bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary"
              />
              {emailError && (
                <p
                  id="email-error"
                  className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                >
                  <AlertCircle
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{emailError}</span>
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="new-password"
                className="font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-muted-foreground"
              >
                Password
              </Label>
              <div className="relative">
                <Input
                  ref={passwordRef}
                  id="new-password"
                  name="new-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError("");
                  }}
                  onBlur={handlePasswordBlur}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  required
                  aria-invalid={passwordError ? "true" : "false"}
                  aria-describedby={
                    passwordError ? "password-error" : undefined
                  }
                  className="h-11 rounded-[4px] border-input bg-card pr-11 pl-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-[4px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Live password requirement indicators (icon + text, never color alone) */}
              <ul
                aria-label="Password requirements"
                className="flex flex-wrap gap-1.5 pt-1"
              >
                {passwordRules.map((rule) => (
                  <li
                    key={rule.label}
                    className={
                      rule.met
                        ? "inline-flex items-center gap-1.5 rounded-[3px] border border-primary/50 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.1em] text-primary transition-colors"
                        : "inline-flex items-center gap-1.5 rounded-[3px] border border-border bg-card px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.1em] text-muted-foreground transition-colors"
                    }
                  >
                    {rule.met ? (
                      <CheckCircle2
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="size-3 shrink-0 opacity-60"
                        aria-hidden="true"
                      />
                    )}
                    <span>{rule.label}</span>
                  </li>
                ))}
              </ul>

              {passwordError && (
                <p
                  id="password-error"
                  className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                >
                  <AlertCircle
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{passwordError}</span>
                </p>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[4px] border border-destructive/50 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              className="h-11 w-full rounded-[4px] font-mono text-xs font-bold tracking-[0.14em] uppercase"
              disabled={isSubmitting || isGuestLoading}
            >
              {isSubmitting ? (
                <>
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>CREATING ACCOUNT…</span>
                </>
              ) : (
                "CREATE ACCOUNT"
              )}
            </Button>

            <div className="relative flex items-center py-2">
              <div className="grow border-t border-border" />
              <span className="mx-3 shrink font-mono text-[10px] tracking-[0.16em] uppercase text-muted-foreground">
                OR SKIP SIGNUP
              </span>
              <div className="grow border-t border-border" />
            </div>

            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => void handleGuestLogin()}
              disabled={isSubmitting || isGuestLoading}
              className="h-11 w-full gap-2 rounded-[4px] border-border bg-card font-mono text-xs font-medium tracking-[0.12em] uppercase hover:border-primary/60 hover:bg-secondary"
            >
              {isGuestLoading ? (
                <>
                  <Loader2
                    className="size-4 animate-spin text-primary"
                    aria-hidden="true"
                  />
                  <span>STARTING DEMO…</span>
                </>
              ) : (
                <>
                  <span>CONTINUE AS GUEST — INSTANT DEMO</span>
                  <ArrowRight
                    className="size-3.5 text-primary"
                    aria-hidden="true"
                  />
                </>
              )}
            </Button>
          </form>
        </div>

        <div className="mx-auto w-full max-w-md border-t border-border pt-5 text-center">
          <p className="text-sm text-muted-foreground">
            Already have an account?{" "}
            <NavLink
              to="/login"
              state={location.state}
              className="font-mono text-xs font-bold tracking-[0.1em] uppercase text-primary underline-offset-4 hover:underline"
            >
              SIGN IN
            </NavLink>
          </p>
        </div>
      </main>
    </div>
  );
}
