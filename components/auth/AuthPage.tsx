"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { EMAIL_PATTERN } from "@/lib/auth/client";
import { createAuthClient } from "@/lib/auth/fastApiClient";
import { setArrivalHandoff } from "@/lib/auth/arrivalHandoff";
import { BrandHero } from "./BrandPanel";
import { EmailCard } from "./EmailCard";
import { OtpCard } from "./OtpCard";
import { Starfield } from "./Starfield";

type Step = "email" | "otp";
type Phase = "idle" | "sending" | "verifying" | "resending" | "success";


interface AuthPageProps {
  /** True once the page is on screen (after the intro); focuses the email field. */
  active: boolean;
  /** Plays the intro again, when there is one. */
  onReplay?: () => void;
}

/**
 * The sign-in page frame: starfield, logo, name, tagline and the card slot. The dashboard reuses
 * it for the copy of the verified code page that the rocket turns away.
 */
export function PageFrame({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <>
      <Starfield />
      <div className={`relative z-[1] mx-auto flex min-h-[100svh] w-full max-w-[1320px] flex-col px-5 py-5 sm:px-10 sm:py-7`}>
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
 * WORLD PULSE sign-in: email → code page → verify → a black hole swallows the code page and the
 * journey flies through the Milky Way to the dashboard's Earth (played by CosmicArrival on /dashboard). Talks only to the AuthClient interface; the server sends and checks every code.
 */
export function AuthPage({ active, onReplay }: AuthPageProps) {
  const router = useRouter();
  const client = useMemo(() => createAuthClient(), []);

  const [step, setStep] = useState<Step>("email");
  const [phase, setPhase] = useState<Phase>("idle");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [issue, setIssue] = useState(0); // bumps on every new code: resets the boxes
  const [focusSignal, setFocusSignal] = useState(0);

  // While the code is being typed, fetch the arrival journey's 3D code so it starts at once after verifying.
  useEffect(() => {
    if (step === "otp") void import("./journey/runJourney").catch(() => {});
  }, [step]);

  const emailCardRef = useRef<HTMLDivElement>(null);
  const otpCardRef = useRef<HTMLDivElement>(null);


  const requestCode = useCallback(async () => {
    if (phase !== "idle") return; // no double submits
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
    setResendAt(Date.now() + res.resendInSec * 1000);
    setCodeError(null);
    setNotice("We sent a code to your email.");
    setIssue((n) => n + 1);
    setStep("otp");
    setPhase("idle");
    setFocusSignal((n) => n + 1);
  }, [client, email, phase]);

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
      // Memory-only hand-off: /dashboard draws this page once more and the rocket turns it away.
      setArrivalHandoff({ email: email.trim(), code, resendAt });
      router.push("/dashboard");
    },
    [client, email, resendAt, router],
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
    setResendAt(Date.now() + res.resendInSec * 1000);
    setIssue((n) => n + 1);
    setNotice("We sent a new code. Earlier codes no longer work.");
    setPhase("idle");
    setFocusSignal((n) => n + 1);
  }, [client, email]);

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
              autoFocus={active}
            />
          </div>
        ) : (
          <div className="wp-fade-in">
            <OtpCard
              key={issue}
              cardRef={otpCardRef}
              email={email}
              resendAt={resendAt}
              busy={busy}
              error={codeError}
              notice={notice}
              success={phase === "success"}
              focusSignal={focusSignal}
              onVerify={verify}
              onResend={resend}
              onBack={back}
            />
          </div>
        )}
        <p className="sr-only" role="status">
          {step === "otp" ? "Code sent. Enter the 6-digit code." : ""}
        </p>
      </PageFrame>

    </div>
  );
}
