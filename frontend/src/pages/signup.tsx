import { useRef, useState, type FormEvent } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
      <defs>
        <linearGradient
          id="ff-signup-bg"
          x1="8"
          y1="6"
          x2="56"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1b182c" />
          <stop offset="100%" stopColor="#0f0e1a" />
        </linearGradient>
        <linearGradient
          id="ff-signup-bolt"
          x1="16"
          y1="12"
          x2="48"
          y2="52"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="50%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="16"
        fill="url(#ff-signup-bg)"
        stroke="#8b5cf6"
        strokeOpacity="0.45"
        strokeWidth="2.5"
      />
      <rect x="11" y="23" width="5" height="18" rx="2.5" fill="#8b5cf6" />
      <rect x="48" y="23" width="5" height="18" rx="2.5" fill="#34d399" />
      <path
        d="M35.5 13L20.5 34.5H31L27.5 51L43.5 29.5H33L35.5 13Z"
        fill="url(#ff-signup-bolt)"
        stroke="#ffffff"
        strokeOpacity="0.22"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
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
    { label: "8+ characters", met: hasMinLength },
    { label: "1 uppercase", met: hasUppercase },
    { label: "1 number", met: hasDigit },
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
    <div className="bg-ambient-spotlight flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      {/* Single polite live region for accessible error announcements */}
      <div aria-live="polite" className="visually-hidden">
        {liveAnnouncement}
      </div>

      <div className="w-full max-w-md space-y-5">
        {/* Brand header with back-to-home link */}
        <div className="flex items-center justify-between">
          <NavLink
            to="/"
            className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="size-8 shrink-0" />
            <span className="font-heading text-base font-bold tracking-tight text-foreground">
              Form Fitness
            </span>
          </NavLink>

          <NavLink
            to="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Home
          </NavLink>
        </div>

        <Card className="glass-surface border border-white/10 py-6 shadow-2xl">
          <CardHeader className="space-y-1.5 px-6 pb-2">
            <CardTitle className="text-2xl font-bold tracking-tight">
              Create your free account
            </CardTitle>
            <CardDescription>
              Start tracking live pose form, rep quality, and workout progress
              in seconds.
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleSubmit} noValidate>
            <CardContent className="space-y-4 px-6 pt-2">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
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
                  className="h-10 rounded-lg bg-background/70 px-3"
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
                <Label htmlFor="new-password">Password</Label>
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
                    className="h-10 rounded-lg bg-background/70 pr-10 pl-3"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Live password strength requirement pills */}
                <ul
                  aria-label="Password requirements"
                  className="flex flex-wrap gap-1.5 pt-1"
                >
                  {passwordRules.map((rule) => (
                    <li
                      key={rule.label}
                      className={
                        rule.met
                          ? "inline-flex items-center gap-1 rounded-full border border-accent-emerald/40 bg-accent-emerald/15 px-2.5 py-0.5 text-[11px] font-medium text-accent-emerald transition-colors"
                          : "inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors"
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
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs font-medium text-destructive"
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
                className="h-10 w-full rounded-lg font-semibold"
                disabled={isSubmitting || isGuestLoading}
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Creating account…</span>
                  </>
                ) : (
                  "Create Account"
                )}
              </Button>

              <div className="relative flex items-center py-1">
                <div className="grow border-t border-border" />
                <span className="mx-3 shrink text-xs text-muted-foreground">
                  Or skip signup
                </span>
                <div className="grow border-t border-border" />
              </div>

              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => void handleGuestLogin()}
                disabled={isSubmitting || isGuestLoading}
                className="h-10 w-full gap-2 rounded-lg border-border/90 bg-background/50 font-medium hover:border-accent-emerald/50 hover:bg-background/80"
              >
                {isGuestLoading ? (
                  <>
                    <Loader2
                      className="size-4 animate-spin text-accent-emerald"
                      aria-hidden="true"
                    />
                    <span>Starting instant demo…</span>
                  </>
                ) : (
                  <>
                    <Sparkles
                      className="size-4 text-accent-emerald"
                      aria-hidden="true"
                    />
                    <span>Continue as Guest (Instant Demo)</span>
                  </>
                )}
              </Button>
            </CardContent>

            <CardFooter className="mt-5 justify-center border-t border-border/70 bg-transparent px-6 pt-4 pb-0">
              <p className="text-center text-sm text-muted-foreground">
                Already have an account?{" "}
                <NavLink
                  to="/login"
                  state={location.state}
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Sign in here
                </NavLink>
              </p>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
