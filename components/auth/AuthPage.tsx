"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { EMAIL_PATTERN } from "@/lib/auth/client";
import { createAuthClient } from "@/lib/auth/fastApiClient";
import { saveSignIn } from "@/lib/auth/session";
import { BrandHero } from "./BrandPanel";
import { EmailCard } from "./EmailCard";
import { OtpCard } from "./OtpCard";
import { PageTurnTransition } from "./PageTurnTransition";
import { Starfield } from "./Starfield";

type Step = "email" | "otp";
/** idle → sending → turning (page turn) → idle on the code step. */
type Phase = "idle" | "sending" | "turning" | "verifying" | "resending" | "success";

const RM = "(prefers-reduced-motion: reduce)";
const subscribeRM = (cb: () => void) => {
  const mq = window.matchMedia(RM);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const noop = () => {};

interface AuthPageProps {
  /** True once the page is on screen (after the intro); focuses the email field. */
  active: boolean;
  /** Plays the intro again, when there is one. */
  onReplay?: () => void;
}

/**
 * One page of the sign-in: starfield, logo, name, tagline and a card. The code page and the
 * sign-in page share it, so when the sign-in page is turned away the code page underneath has
 * exactly the same branding and alignment.
 */
function PageFrame({ children, footer, fill }: { children: ReactNode; footer: ReactNode; fill?: boolean }) {
  return (
    <>
      <Starfield />
      <div className={`relative z-[1] mx-auto flex min-h-[100svh] w-full max-w-[1320px] flex-col px-5 py-5 sm:px-10 sm:py-7 ${fill ? "h-full" : ""}`}>
        <main className="flex flex-1 flex-col items-center pt-[clamp(1.5rem,6vh,4rem)] pb-8">
          <header>
            <BrandHero />
          </header>
          <section aria-label="Sign in" className="mt-[clamp(1.5rem,4.5vh,2.75rem)] w-full max-w-[540px]">
            {children}
          </section>
        </main>
        {footer}
      </div>
    </>
  );
}

/**
 * WORLD PULSE sign-in: email → the rocket turns the page to reveal the code page → verify →
 * dashboard. Talks only to the AuthClient interface; demo mode is labelled on every step.
 */
export function AuthPage({ active, onReplay }: AuthPageProps) {
  const router = useRouter();
  const client = useMemo(() => createAuthClient(), []);
  const demo = client.mode === "demo";
  const reducedMotion = useSyncExternalStore(subscribeRM, () => window.matchMedia(RM).matches, () => false);

  const [step, setStep] = useState<Step>("email");
  const [phase, setPhase] = useState<Phase>("idle");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [issue, setIssue] = useState(0); // bumps on every new code: resets the boxes
  const [focusSignal, setFocusSignal] = useState(0);

  const emailCardRef = useRef<HTMLDivElement>(null);
  const sheetCardRef = useRef<HTMLDivElement>(null);
  const otpCardRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const turning = phase === "turning";

  const requestCode = useCallback(async () => {
    if (phase !== "idle") return; // no double launches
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
    setStep("otp");
    if (reducedMotion) {
      setPhase("idle");
      setFocusSignal((n) => n + 1);
    } else {
      setPhase("turning");
    }
  }, [client, demo, email, phase, reducedMotion]);

  const onTurned = useCallback(() => {
    setPhase("idle");
    setFocusSignal((n) => n + 1);
  }, []);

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

  const footer = onReplay ? (
    <footer className="flex justify-center">
      <button type="button" onClick={onReplay} className="text-xs text-wp-muted underline-offset-4 hover:text-wp-fg hover:underline">
        Replay intro
      </button>
    </footer>
  ) : null;

  return (
    <div className="relative isolate min-h-full w-full overflow-clip bg-wp-bg font-body text-wp-fg">
      {/* The current page. During the turn this is the code page, lying underneath. */}
      <PageFrame footer={footer}>
        {step === "email" ? (
          <div className={issue > 0 ? "wp-fade-in" : ""}>
            <EmailCard
              cardRef={emailCardRef}
              email={email}
              onEmailChange={(v) => {
                setEmail(v);
                if (emailError) setEmailError(null);
              }}
              onSubmit={requestCode}
              busy={phase === "sending"}
              error={emailError}
              demo={demo}
              autoFocus={active}
            />
          </div>
        ) : (
          <div className={reducedMotion ? "wp-fade-in" : ""}>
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
              inert={turning}
              onVerify={verify}
              onResend={resend}
              onBack={back}
            />
          </div>
        )}
        <p className="sr-only" role="status">
          {step === "otp" && !turning ? "Code sent. Enter the 6-digit code." : ""}
        </p>
      </PageFrame>

      {turning && (
        <>
          {/* The sign-in page, now a sheet on top of the code page, being turned away. */}
          <div ref={sheetRef} data-page-sheet inert aria-hidden className="absolute inset-0 z-[5] bg-wp-bg">
            <PageFrame footer={footer} fill>
              <EmailCard
                cardRef={sheetCardRef}
                email={email}
                onEmailChange={noop}
                onSubmit={noop}
                busy
                error={null}
                demo={demo}
                autoFocus={false}
                inert
              />
            </PageFrame>
          </div>
          <PageTurnTransition sheetRef={sheetRef} onDone={onTurned} />
        </>
      )}
    </div>
  );
}
