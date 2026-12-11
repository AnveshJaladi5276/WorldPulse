"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { OTP_LENGTH } from "@/lib/auth/client";
import { fillCode, formatCountdown, maskEmail } from "@/lib/auth/format";
import { DemoNote } from "./EmailCard";
import { ArrowLeft, ArrowRight, Spinner } from "./icons";

interface OtpCardProps {
  cardRef: RefObject<HTMLDivElement | null>;
  email: string;
  demoCode: string | null;
  demo: boolean;
  /** Epoch ms when "Resend" becomes available. */
  resendAt: number;
  busy: "verifying" | "resending" | null;
  error: string | null;
  notice: string | null;
  success: boolean;
  /** Changes whenever the first box should take focus (landing, new code, error). */
  focusSignal: number;
  inert?: boolean;
  onVerify: (code: string) => void;
  onResend: () => void;
  onBack: () => void;
}

const EMPTY = Array.from({ length: OTP_LENGTH }, () => "");

/** Step 2: six code boxes, resend countdown, verify. */
export function OtpCard({ cardRef, ...p }: OtpCardProps) {
  const [digits, setDigits] = useState<string[]>(EMPTY);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const resendIn = Math.max(0, (p.resendAt - now) / 1000);

  useEffect(() => {
    if (p.focusSignal > 0) boxes.current[0]?.focus({ preventScroll: true });
  }, [p.focusSignal]);

  const focusBox = (i: number) => {
    const el = boxes.current[Math.max(0, Math.min(OTP_LENGTH - 1, i))];
    el?.focus();
    el?.select();
  };

  const put = (i: number, text: string) => {
    const r = fillCode(digits, i, text);
    setDigits(r.digits);
    focusBox(r.focus);
  };

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const next = [...digits];
      if (next[i]) next[i] = "";
      else if (i > 0) {
        next[i - 1] = "";
        focusBox(i - 1);
      }
      setDigits(next);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusBox(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusBox(i + 1);
    }
  };

  const onPaste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    put(i, e.clipboardData.getData("text"));
  };

  const code = digits.join("");
  const complete = code.length === OTP_LENGTH && digits.every(Boolean);
  const locked = p.busy !== null || p.success;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (complete && !locked) p.onVerify(code);
  };

  return (
    <div
      ref={cardRef}
      inert={p.inert}
      aria-hidden={p.inert || undefined}
      className="w-full rounded-[26px] border-[1.5px] border-wp-fg/75 bg-wp-card p-6 shadow-[var(--wp-shadow)] sm:px-10 sm:py-9"
    >
      <h2 className="font-display text-[clamp(1.7rem,2.6vw,2.2rem)] leading-tight font-extrabold">Verify code</h2>
      <p className="mt-1.5 text-[13px] text-wp-muted">Enter the {OTP_LENGTH}-digit verification code sent to your email address.</p>

      <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-wp-line bg-wp-field px-3.5 py-2.5 text-[13px]">
        <span className="min-w-0 truncate">
          <span className="text-wp-muted">Sent to: </span>
          <span className="font-semibold">{maskEmail(p.email)}</span>
        </span>
        <button type="button" onClick={p.onBack} disabled={locked} className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-70 disabled:opacity-50">
          Change
        </button>
      </div>

      {p.demo && (
        <DemoNote>
          {" "}
          Your code: <span className="font-label font-semibold tracking-[0.2em] text-wp-fg">{p.demoCode}</span>
        </DemoNote>
      )}

      <form className="mt-5" onSubmit={submit} noValidate>
        <fieldset disabled={locked}>
          <legend className="text-[13px] font-semibold">{OTP_LENGTH}-digit verification code</legend>
          <div className="mt-2.5 grid grid-cols-6 gap-2">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  boxes.current[i] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${i + 1} of ${OTP_LENGTH}`}
                aria-invalid={!!p.error}
                aria-describedby="otp-status"
                value={d}
                onChange={(e) => put(i, e.target.value.slice(-OTP_LENGTH))}
                onKeyDown={(e) => onKeyDown(i, e)}
                onPaste={(e) => onPaste(i, e)}
                onFocus={(e) => e.target.select()}
                className={`aspect-[1/1.05] w-full min-w-0 rounded-lg border bg-wp-field text-center font-label text-xl font-medium text-wp-fg caret-wp-fg transition-colors outline-none focus:border-wp-fg focus:ring-1 focus:ring-wp-fg ${
                  p.error ? "border-wp-danger" : "border-wp-line"
                }`}
              />
            ))}
          </div>
        </fieldset>

        <div className="mt-3 flex items-center justify-between text-xs text-wp-muted">
          <span>Didn&apos;t receive code?</span>
          {resendIn > 0 ? (
            <span aria-live="off">Resend in {formatCountdown(resendIn)}</span>
          ) : (
            <button
              type="button"
              onClick={p.onResend}
              disabled={locked}
              className="flex items-center gap-1.5 font-semibold text-wp-fg underline underline-offset-2 hover:opacity-70 disabled:opacity-50"
            >
              {p.busy === "resending" && <Spinner />}
              {p.busy === "resending" ? "Sending…" : "Resend code"}
            </button>
          )}
        </div>

        <p id="otp-status" role={p.error ? "alert" : "status"} className={`mt-3 min-h-5 text-[13px] ${p.error ? "text-wp-danger" : "text-wp-muted"}`}>
          {p.error ?? (p.success ? "Verified — opening your dashboard…" : p.notice)}
        </p>

        <button
          type="submit"
          disabled={!complete || locked}
          aria-busy={p.busy === "verifying"}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-wp-btn px-4 py-3 text-sm font-semibold text-wp-btn-fg transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-wp-fg/40 focus-visible:ring-offset-2 focus-visible:ring-offset-wp-card focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-wp-soft disabled:text-wp-muted"
        >
          {p.busy === "verifying" || p.success ? (
            <>
              <Spinner /> {p.success ? "Signing in…" : "Verifying…"}
            </>
          ) : (
            <>
              Verify code <ArrowRight />
            </>
          )}
        </button>
      </form>

      <button
        type="button"
        onClick={p.onBack}
        disabled={locked}
        className="mx-auto mt-5 flex items-center gap-1.5 text-[13px] font-semibold hover:opacity-70 disabled:opacity-50"
      >
        <ArrowLeft /> Back to email entry
      </button>
    </div>
  );
}
