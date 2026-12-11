"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EMAIL_PATTERN } from "@/lib/auth/client";
import { createAuthClient } from "@/lib/auth/fastApiClient";
import { saveSignIn } from "@/lib/auth/session";
import { ThemeSelector } from "@/components/theme/ThemeSelector";
import { BrandCopy, BrandMark, BrandSections } from "./BrandPanel";
import { EmailCard } from "./EmailCard";
import { OtpCard } from "./OtpCard";
import { RocketTransition } from "./RocketTransition";

type Step = "email" | "otp";
/** idle → (sending) → flying → idle on the code step. */
type Phase = "idle" | "sending" | "flying" | "verifying" | "resending" | "success";

const RM = "(prefers-reduced-motion: reduce)";
const subscribeRM = (cb: () => void) => {
  const mq = window.matchMedia(RM);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

interface AuthPageProps {
  /** True once the page is on screen (after the intro); focuses the email field. */
  active: boolean;
  /** Plays the intro again, when there is one. */
  onReplay?: () => void;
}

/**
 * WORLD PULSE sign-in: email → rocket-carried code page → verify → dashboard.
 * Talks only to the AuthClient interface; demo mode is labelled on every step.
 */
export function AuthPage({ active, onReplay }: AuthPageProps) {
  const router = useRouter();
  const client = useMemo(() => createAuthClient(), []);
  const demo = client.mode === "demo";
  const reducedMotion = useSyncExternalStore(subscribeRM, () => window.matchMedia(RM).matches, () => false);

  const [step, setStep] = useState<Step>("email");
  const [phase, setPhase] = useState<Phase>("idle");
  const [trail, setTrail] = useState(false);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [issue, setIssue] = useState(0); // bumps on every new code: resets the boxes
  const [focusSignal, setFocusSignal] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const emailCardRef = useRef<HTMLDivElement>(null);
  const otpCardRef = useRef<HTMLDivElement>(null);

  const flying = phase === "flying";

  const requestCode = useCallback(async () => {
    const value = email.trim();
    if (!EMAIL_PATTERN.test(value)) {
      setEmailError("Please enter a valid email address.");
      return;
    }
    setEmailError(null);
    setPhase("sending");
    const res = await client.requestOtp(value);
    if (!res.ok) {
      setEmailError(res.error);
      setPhase("idle");
      return;
    }
    setDemoCode(res.demoCode ?? null);
    setResendAt(Date.now() + res.resendInSec * 1000);
    setCodeError(null);
    setNotice(demo ? null : `We sent a code to your email.`);
    setIssue((n) => n + 1);
    // Make sure the card's landing spot is on screen (stacked layout on phones).
    const slot = slotRef.current;
    if (slot) {
      const r = slot.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.45) slot.scrollIntoView({ block: "start", behavior: "instant" });
    }
    setStep("otp");
    if (reducedMotion) {
      setPhase("idle");
      setFocusSignal((n) => n + 1);
    } else {
      setTrail(true);
      setPhase("flying");
    }
  }, [client, demo, email, reducedMotion]);

  const onLanded = useCallback(() => {
    setPhase("idle");
    setFocusSignal((n) => n + 1);
  }, []);
  const onTrailDone = useCallback(() => setTrail(false), []);

  const verify = useCallback(
    async (code: string) => {
      setCodeError(null);
      setNotice(null);
      setPhase("verifying");
      const res = await client.verifyOtp(email.trim(), code);
      if (!res.ok) {
        setCodeError(res.error);
        setPhase("idle");
        setFocusSignal((n) => n + 1);
        return;
      }
      setPhase("success");
      saveSignIn({ email: email.trim(), mode: client.mode, signedInAt: Date.now() });
      router.push("/dashboard");
    },
    [client, email, router],
  );

  const resend = useCallback(async () => {
    setCodeError(null);
    setNotice(null);
    setPhase("resending");
    const res = await client.requestOtp(email.trim());
    if (!res.ok) {
      setCodeError(res.error);
      setPhase("idle");
      return;
    }
    setDemoCode(res.demoCode ?? null);
    setResendAt(Date.now() + res.resendInSec * 1000);
    setIssue((n) => n + 1);
    setNotice(demo ? "A new demo code was generated." : "A new code is on its way.");
    setPhase("idle");
    setFocusSignal((n) => n + 1);
  }, [client, demo, email]);

  const back = useCallback(() => {
    setStep("email");
    setPhase("idle");
    setCodeError(null);
    setNotice(null);
  }, []);

  const busy = phase === "verifying" || phase === "resending" ? phase : null;

  return (
    <div ref={rootRef} className="relative isolate min-h-full w-full overflow-clip bg-wp-bg font-body text-wp-fg transition-colors duration-300">
      <div className="relative z-[1] mx-auto grid min-h-[100svh] w-full max-w-[1320px] grid-cols-1 gap-y-10 px-6 py-7 [grid-template-areas:'head''main''side''foot'] sm:px-10 md:py-9 lg:grid-cols-[minmax(0,1fr)_1px_minmax(360px,440px)] lg:grid-rows-[auto_1fr_auto] lg:gap-x-[clamp(2.5rem,6vw,6rem)] lg:gap-y-0 lg:px-[clamp(2.5rem,5.5vw,6rem)] lg:[grid-template-areas:'head_div_side''main_div_side''foot_div_side']">
        <header data-brand className="[grid-area:head]">
          <BrandMark />
        </header>

        <section data-brand className="flex items-center [grid-area:main] lg:py-12">
          <BrandCopy />
        </section>

        <span aria-hidden data-brand className="hidden self-stretch bg-wp-line [grid-area:div] lg:my-24 lg:block" />

        <section aria-label="Sign in" className="mx-auto flex w-full max-w-[460px] flex-col justify-center [grid-area:side] lg:mx-0 lg:max-w-none lg:py-12">
          <ThemeSelector className="mb-4 self-end" />
          <div ref={slotRef} className="grid scroll-mt-6">
            {(step === "email" || flying) && (
              <div className={`[grid-area:1/1] ${flying ? "pointer-events-none" : step === "email" && phase === "idle" && issue > 0 ? "wp-fade-in" : ""}`}>
                <EmailCard
                  cardRef={emailCardRef}
                  email={email}
                  onEmailChange={(v) => {
                    setEmail(v);
                    if (emailError) setEmailError(null);
                  }}
                  onSubmit={requestCode}
                  busy={phase === "sending" || flying}
                  error={emailError}
                  demo={demo}
                  autoFocus={active && step === "email"}
                  inert={flying}
                />
              </div>
            )}
            {step === "otp" && (
              <div className={`relative z-10 [grid-area:1/1] ${reducedMotion ? "wp-fade-in" : ""}`}>
                <OtpCard
                  key={issue}
                  cardRef={otpCardRef}
                  email={email}
                  demo={demo}
                  demoCode={demoCode}
                  resendAt={resendAt}
                  busy={busy}
                  error={codeError}
                  notice={notice}
                  success={phase === "success"}
                  focusSignal={focusSignal}
                  inert={flying}
                  onVerify={verify}
                  onResend={resend}
                  onBack={back}
                />
              </div>
            )}
          </div>
          <p className="sr-only" role="status">
            {step === "otp" && !flying ? "Code sent. Enter the 6-digit code." : ""}
          </p>
        </section>

        <footer data-brand className="flex items-end justify-between gap-4 [grid-area:foot]">
          <BrandSections />
          {onReplay && (
            <button type="button" onClick={onReplay} className="text-xs text-wp-muted underline-offset-4 hover:text-wp-fg hover:underline">
              Replay intro
            </button>
          )}
        </footer>
      </div>

      {trail && (
        <RocketTransition panelRef={otpCardRef} outgoingRef={emailCardRef} brandRootRef={rootRef} onLanded={onLanded} onFinished={onTrailDone} />
      )}
    </div>
  );
}
