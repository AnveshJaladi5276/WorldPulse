"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createAuthClient } from "@/lib/auth/fastApiClient";
import { usePulseState } from "@/lib/pulse/store";
import { href, usePulse, VIEW_LABEL, VIEWS, type View } from "../PulseProvider";
import { Icon, type IconName } from "../ui/Icon";
import { GlobalSearch } from "./GlobalSearch";

type Menu = null | "profile" | "mobile";

/** Sticky header: brand, main navigation, saved stories, profile. Alerts have no button until something sends them. */
export function Header() {
  const { route, navigate, preview, email } = usePulse();
  const { saved } = usePulseState();
  const [menu, setMenu] = useState<Menu>(null);
  const root = useRef<HTMLDivElement>(null);

  // Close menus on outside click, Escape, or navigation.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      root.current?.querySelector<HTMLElement>("[aria-expanded=true][data-menu]")?.focus();
      setMenu(null);
    };
    // Tabbing out of an open menu closes it, so it never covers what has the focus.
    const onLeave = (e: FocusEvent) => {
      if (e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) setMenu(null);
    };
    const el = root.current;
    el?.addEventListener("focusout", onLeave);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      el?.removeEventListener("focusout", onLeave);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);
  const [lastView, setLastView] = useState(route.view);
  if (lastView !== route.view) {
    setLastView(route.view);
    setMenu(null);
  }

  const toggle = (m: Menu) => setMenu((cur) => (cur === m ? null : m));
  const router = useRouter();
  const signOut = async () => {
    await createAuthClient().signOut();
    router.replace("/");
    router.refresh();
  };

  return (
    <header ref={root} className="pointer-events-none sticky top-0 z-30 px-2 pt-2 sm:px-4 sm:pt-3">
      <div className="wp-glass-bar pointer-events-auto mx-auto flex h-16 max-w-[1440px] items-center gap-2 rounded-[22px] px-3 sm:gap-4 sm:px-6">
        <a href={href("home")} className="wp-touch flex shrink-0 items-center gap-2.5" aria-label="WORLD PULSE home">
          <span aria-hidden className="wp-logo block aspect-[883/664] w-8 sm:w-9" />
          <span className="font-display text-[13px] font-extrabold tracking-[0.12em] whitespace-nowrap sm:text-[15px] sm:tracking-[0.18em]">WORLD PULSE</span>
        </a>

        <nav aria-label="Main" className="hidden flex-1 justify-center gap-0.5 lg:flex">
          {VIEWS.map((v) => (
            <NavLink key={v} view={v} current={route.view === v} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-0 sm:gap-1 lg:ml-0">
          <HeaderButton icon="bookmark" label={`Saved stories (${saved.length})`} onClick={() => navigate("my-pulse", { tab: "saved" })} badge={saved.length || undefined} className="max-[359px]:hidden" />
          <HeaderButton icon="user" label="Profile menu" active={menu === "profile"} onClick={() => toggle("profile")} expanded={menu === "profile"} />
          <HeaderButton icon={menu === "mobile" ? "close" : "menu"} label="Menu" className="lg:hidden" active={menu === "mobile"} onClick={() => toggle("mobile")} expanded={menu === "mobile"} />
        </div>
      </div>

      {menu === "profile" && (
        <Popover>
          <div className="border-b border-white/[0.08] p-4">
            <p className="truncate text-[14px] font-semibold">{email ?? "Preview visitor"}</p>
            <p className="mt-0.5 text-[12.5px] text-wp-muted">
              {email ? "Signed in · My Pulse is saved to your account" : "Not signed in — development preview. Your saved items stay in this browser."}
            </p>
          </div>
          <div className="p-1.5">
            {(
              [
                ["My Pulse", "my-pulse", {}],
                ["Saved stories", "my-pulse", { tab: "saved" }],
                ["Reading history", "my-pulse", { tab: "history" }],
                ["Following", "my-pulse", { tab: "following" }],
              ] as [string, View, Record<string, string>][]
            ).map(([label, v, p]) => (
              <button key={label} type="button" onClick={() => navigate(v, p)} className="block w-full rounded-lg px-3 py-2 text-left text-[13.5px] text-wp-fg/85 hover:bg-white/[0.06]">
                {label}
              </button>
            ))}
            {preview ? (
              <Link href="/" className="mt-1 block rounded-lg px-3 py-2 text-[13.5px] text-wp-fg/85 hover:bg-white/[0.06]">
                Go to sign-in
              </Link>
            ) : (
              <button type="button" onClick={signOut} className="mt-1 block w-full rounded-lg px-3 py-2 text-left text-[13.5px] text-wp-fg/85 hover:bg-white/[0.06]">
                Sign out
              </button>
            )}
          </div>
        </Popover>
      )}
      {menu === "mobile" && (
        <div className="wp-glass-menu pointer-events-auto mx-auto mt-2 max-w-[1440px] rounded-[22px] px-4 pt-3 pb-5 lg:hidden">
          <GlobalSearch size="bar" onDone={() => setMenu(null)} />
          <nav aria-label="Main" className="mt-3 grid grid-cols-2 gap-1.5">
            {VIEWS.map((v, i) => (
              <a
                key={v}
                href={href(v)}
                aria-current={route.view === v ? "page" : undefined}
                style={{ "--i": i } as CSSProperties}
                className="wp-menu-item wp-glass-inset rounded-xl px-3.5 py-3 text-[14px] text-wp-fg/80 aria-[current=page]:border-wp-fg/60 aria-[current=page]:text-wp-fg"
              >
                {VIEW_LABEL[v]}
              </a>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}

function NavLink({ view, current }: { view: View; current: boolean }) {
  return (
    <a
      href={href(view)}
      aria-current={current ? "page" : undefined}
      className="relative rounded-full px-3.5 py-1.5 text-[13px] text-wp-fg/65 transition-colors hover:text-wp-fg aria-[current=page]:bg-white/[0.09] aria-[current=page]:text-wp-fg"
    >
      {VIEW_LABEL[view]}
    </a>
  );
}

function HeaderButton({ icon, label, onClick, active, expanded, badge, className = "" }: { icon: IconName; label: string; onClick: () => void; active?: boolean; expanded?: boolean; badge?: number; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      data-menu={expanded === undefined ? undefined : ""}
      onClick={onClick}
      className={`wp-touch relative grid size-9 place-items-center sm:size-10 rounded-full text-wp-fg/75 transition-colors hover:bg-white/[0.07] hover:text-wp-fg ${active ? "bg-white/[0.09] text-wp-fg" : ""} ${className}`}
    >
      <Icon name={icon} />
      {badge ? (
        <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-wp-fg px-1 font-label text-[12px] leading-4 text-black">{badge > 99 ? "99+" : badge}</span>
      ) : null}
    </button>
  );
}

function Popover({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-auto absolute top-[calc(100%+8px)] right-3 z-40 sm:right-6">
      <div className="wp-glass-menu wp-fade-in w-[17rem] overflow-hidden rounded-[20px]">{children}</div>
    </div>
  );
}
