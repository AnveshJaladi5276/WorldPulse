"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { EMAIL_PATTERN, OTP_LENGTH } from "@/lib/auth/client";
import { createAuthClient } from "@/lib/auth/fastApiClient";

type Step = "email" | "sending" | "code" | "verifying" | "success";

interface LoginScreenProps {
  /** True once the login is fully revealed; moves focus into the form. */
  active: boolean;
  onReplay: () => void;
}

/**
 * WORLD PULSE login: email → one-time code. In demo mode no email is sent and this is said
 * plainly on screen, with the generated code shown so the flow can be tried.
 */
export function LoginScreen({ active, onReplay }: LoginScreenProps) {
  const client = useMemo(() => createAuthClient(), []);
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const emailInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (active && step === "email") emailInput.current?.focus({ preventScroll: true });
  }, [active, step]);
  useEffect(() => {
    if (step === "code") codeInput.current?.focus();
  }, [step]);
  useEffect(() => {
    if (resendAt <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [resendAt]);
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    const value = email.trim();
    if (!EMAIL_PATTERN.test(value)) {
      setError("Please enter a valid email address.");
      emailInput.current?.focus();
      return;
    }
    setError(null);
    setStep("sending");
    const res = await client.requestOtp(value);
    if (!res.ok) {
      setError(res.error);
      setStep("email");
      return;
    }
    setDemoCode(res.demoCode ?? null);
    setCode("");
    const t = Date.now();
    setNow(t);
    setResendAt(t + res.resendInSec * 1000);
    setStep("code");
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (code.length !== OTP_LENGTH) {
      setError(`Enter the ${OTP_LENGTH}-digit code.`);
      return;
    }
    setError(null);
    setStep("verifying");
    const res = await client.verifyOtp(email.trim(), code);
    if (res.ok) setStep("success");
    else {
      setError(res.error);
      setStep("code");
    }
  }

  const busy = step === "sending" || step === "verifying";

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center px-6 py-10 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- exact traced artwork, static SVG */}
      <img src="/assets/logo/pulse-logo.png" alt="PULSE logo" width={883} height={664} className="mb-8 h-auto w-28 opacity-95 sm:w-32" />

      <p className="text-sm tracking-[0.3em] text-mute uppercase">Welcome to</p>
      <h2 className="mt-2 text-[clamp(1.9rem,8vw,3rem)] font-semibold tracking-[0.12em] whitespace-nowrap text-cream">WORLD PULSE</h2>
      <p className="mt-3 text-base text-cream-soft/80">The World, In Every Pulse</p>

      {client.mode === "demo" && (
        <p className="mt-6 rounded-full border border-cream/20 px-4 py-1.5 text-xs text-cream/80" role="note">
          Demo mode — no email is sent
        </p>
      )}

      {step === "success" ? (
        <div className="mt-8 w-full" role="status">
          <p className="text-lg text-cream">You&apos;re signed in.</p>
          <p className="mt-2 text-sm text-mute">
            {client.mode === "demo" ? "Demo sign-in only — the dashboard arrives in a later phase." : "Loading your dashboard…"}
          </p>
        </div>
      ) : step === "email" || step === "sending" ? (
        <form className="mt-8 w-full max-w-sm text-left" onSubmit={sendCode} noValidate>
          <label htmlFor="login-email" className="sr-only">
            Email address
          </label>
          <input
            ref={emailInput}
            id="login-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            aria-invalid={!!error}
            aria-describedby={error ? "login-error" : undefined}
            className="w-full rounded-xl border border-cream/25 bg-ink/70 px-4 py-3.5 text-base text-cream placeholder:text-mute focus:border-cream/70 focus:outline-none disabled:opacity-60"
          />
          <SubmitButton busy={step === "sending"} label="Send OTP" busyLabel="Sending…" />
        </form>
      ) : (
        <form className="mt-8 w-full max-w-sm text-left" onSubmit={verify} noValidate>
          <p className="mb-3 text-center text-sm text-cream/80">
            {client.mode === "demo" ? (
              <>
                Demo code for <span className="text-cream">{email.trim()}</span>:{" "}
                <span className="font-mono tracking-widest text-cream">{demoCode}</span>
              </>
            ) : (
              <>
                We sent a {OTP_LENGTH}-digit code to <span className="text-cream">{email.trim()}</span>.
              </>
            )}
          </p>
          <label htmlFor="login-code" className="sr-only">
            {OTP_LENGTH}-digit code
          </label>
          <input
            ref={codeInput}
            id="login-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={OTP_LENGTH}
            placeholder={"•".repeat(OTP_LENGTH)}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH))}
            disabled={busy}
            aria-invalid={!!error}
            aria-describedby={error ? "login-error" : undefined}
            className="w-full rounded-xl border border-cream/25 bg-ink/70 px-4 py-3.5 text-center font-mono text-2xl tracking-[0.5em] text-cream placeholder:text-mute focus:border-cream/70 focus:outline-none disabled:opacity-60"
          />
          <SubmitButton busy={step === "verifying"} label="Verify" busyLabel="Verifying…" />
          <div className="mt-4 flex justify-between text-sm text-mute">
            <button
              type="button"
              className="underline-offset-4 hover:text-cream hover:underline"
              onClick={() => {
                setStep("email");
                setError(null);
              }}
            >
              Use a different email
            </button>
            <button
              type="button"
              disabled={resendIn > 0 || busy}
              className="underline-offset-4 enabled:hover:text-cream enabled:hover:underline disabled:opacity-50"
              onClick={() => sendCode()}
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
          </div>
        </form>
      )}

      <p id="login-error" role="alert" className="mt-4 min-h-5 text-sm text-red-300">
        {error}
      </p>

      <button type="button" onClick={onReplay} className="mt-6 text-xs tracking-widest text-mute uppercase hover:text-cream">
        Replay intro
      </button>
    </div>
  );
}

function SubmitButton({ busy, label, busyLabel }: { busy: boolean; label: string; busyLabel: string }) {
  return (
    <button
      type="submit"
      disabled={busy}
      aria-busy={busy}
      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-cream px-4 py-3.5 text-base font-semibold text-void transition hover:bg-cream-soft focus-visible:ring-2 focus-visible:ring-cream focus-visible:ring-offset-2 focus-visible:ring-offset-void focus-visible:outline-none disabled:opacity-70"
    >
      {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-void/30 border-t-void" aria-hidden />}
      {busy ? busyLabel : label}
    </button>
  );
}
