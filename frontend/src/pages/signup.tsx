import { useRef, useState, type FormEvent } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";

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
        rx="14"
        fill="#0B0B0C"
        stroke="#242428"
        strokeWidth="2"
      />
      <rect x="18" y="16" width="7" height="32" rx="1.5" fill="#F4F4F2" />
      <rect x="18" y="16" width="28" height="7" rx="1.5" fill="#F4F4F2" />
      <rect x="18" y="29" width="21" height="7" rx="1.5" fill="#F4F4F2" />
      <circle cx="44" cy="44" r="4" fill="#B8E600" />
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
    <div className="flex min-h-dvh flex-col justify-center bg-background px-6 py-12 text-foreground">
      {/* Single polite live region for accessible error announcements */}
      <div aria-live="polite" className="visually-hidden">
        {liveAnnouncement}
      </div>

      <main className="mx-auto w-full max-w-sm">
        <div className="mb-8">
          <NavLink
            to="/"
            className="inline-flex items-center gap-2 rounded-md text-sm font-semibold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="size-6 shrink-0" />
            <span>Form Fitness</span>
          </NavLink>
        </div>

        <div className="mb-8 space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Create an account
          </h1>
          <p className="text-sm text-muted-foreground">
            Save your sessions and track form progress over time.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-sm font-medium text-foreground">
              Email
            </Label>
            <Input
              ref={emailRef}
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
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
              className="h-10 rounded-lg border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground/70"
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

          <div className="space-y-1.5">
            <Label
              htmlFor="new-password"
              className="text-sm font-medium text-foreground"
            >
              Password
            </Label>
            <div className="relative">
              <Input
                ref={passwordRef}
                id="new-password"
                name="new-password"
                type={showPassword ? "text" : "password"}
                placeholder="Create a password"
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
                aria-describedby={passwordError ? "password-error" : undefined}
                className="h-10 rounded-lg border-input bg-card pr-10 pl-3 text-sm text-foreground placeholder:text-muted-foreground/70"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
              className="flex flex-wrap gap-2 pt-1"
            >
              {passwordRules.map((rule) => (
                <li
                  key={rule.label}
                  className={
                    rule.met
                      ? "inline-flex items-center gap-1.5 text-xs text-foreground transition-colors"
                      : "inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors"
                  }
                >
                  {rule.met ? (
                    <CheckCircle2
                      className="size-3.5 shrink-0 text-accent-volt"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="size-3.5 shrink-0 opacity-50"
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
            className="w-full"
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
              "Create account"
            )}
          </Button>

          <div className="relative flex items-center py-2">
            <div className="grow border-t border-border" />
            <span className="mx-3 shrink text-xs text-muted-foreground">
              or
            </span>
            <div className="grow border-t border-border" />
          </div>

          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => void handleGuestLogin()}
            disabled={isSubmitting || isGuestLoading}
            className="w-full"
          >
            {isGuestLoading ? (
              <>
                <Loader2
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                <span>Starting guest session…</span>
              </>
            ) : (
              "Continue as guest"
            )}
          </Button>
        </form>

        <p className="mt-8 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <NavLink
            to="/login"
            state={location.state}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </NavLink>
        </p>
      </main>
    </div>
  );
}
