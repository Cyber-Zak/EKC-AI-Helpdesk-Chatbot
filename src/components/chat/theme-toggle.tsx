"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "color-scheme";
const THEME_EVENT = "ekc-theme-change";
const INK_STYLE_ID = "ekc-ink-transition-style";
const INK_OVERLAY_ATTR = "data-ink-overlay";
const INK_SPREAD_DURATION_MS = 1050;
const INK_FALLBACK_COVER_MS = 600;
const INK_FALLBACK_FADE_MS = 300;
const INK_EASING = "cubic-bezier(0.35, 0.1, 0.25, 1)";

const DARK_INK_COLOR = "#0b141c";
const LIGHT_INK_COLOR = "#f5f9fc";

function getSystemDark(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getStoredScheme(): "light" | "dark" | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function getIsDarkSnapshot(): boolean {
  const stored = getStoredScheme();
  return stored === "dark" || (stored === null && getSystemDark());
}

function applySchemeToDom(stored: "light" | "dark" | null) {
  const isDark = stored === "dark" || (stored === null && getSystemDark());
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", stored ?? "light dark");
  }
  document.documentElement.classList.toggle("dark", isDark);
}

function subscribeTheme(onChange: () => void): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystemChange = () => {
    if (getStoredScheme() === null) {
      applySchemeToDom(null);
    }
    onChange();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      applySchemeToDom(getStoredScheme());
      onChange();
    }
  };
  const onCustom = () => onChange();

  media.addEventListener?.("change", onSystemChange);
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_EVENT, onCustom);
  return () => {
    media.removeEventListener?.("change", onSystemChange);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_EVENT, onCustom);
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Generates an organic ink-blot SVG mask using fractal turbulence displacement
 * plus asymmetric satellite lobes so the revealed theme blooms like real ink.
 */
function buildInkBlotSvg(seed: number, fill: string): string {
  const filterId = `ekc-ink-turb-${seed}`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">`,
    `<defs>`,
    `<filter id="${filterId}" x="-25%" y="-25%" width="150%" height="150%">`,
    `<feTurbulence type="fractalNoise" baseFrequency="0.017" numOctaves="3" seed="${seed}" result="n"/>`,
    `<feDisplacementMap in="SourceGraphic" in2="n" scale="135" xChannelSelector="R" yChannelSelector="G"/>`,
    `</filter>`,
    `</defs>`,
    `<g filter="url(#${filterId})" fill="${fill}">`,
    `<circle cx="500" cy="500" r="300"/>`,
    `<circle cx="330" cy="395" r="105"/>`,
    `<circle cx="670" cy="595" r="100"/>`,
    `<circle cx="425" cy="705" r="92"/>`,
    `<circle cx="640" cy="335" r="88"/>`,
    `<circle cx="240" cy="575" r="52"/>`,
    `<circle cx="765" cy="465" r="46"/>`,
    `<circle cx="520" cy="255" r="42"/>`,
    `<circle cx="595" cy="755" r="38"/>`,
    `<circle cx="195" cy="425" r="24"/>`,
    `<circle cx="805" cy="610" r="22"/>`,
    `<circle cx="355" cy="805" r="20"/>`,
    `<circle cx="695" cy="215" r="18"/>`,
    `</g>`,
    // Solid inner core prevents stray pinholes inside the spreading ink.
    `<circle cx="500" cy="500" r="250" fill="${fill}"/>`,
    `</svg>`,
  ].join("");
}

function buildInkMaskDataUri(seed: number): string {
  return `data:image/svg+xml,${encodeURIComponent(buildInkBlotSvg(seed, "white"))}`;
}

function removeInkStyle() {
  document.getElementById(INK_STYLE_ID)?.remove();
}

function removeInkOverlays() {
  document.querySelectorAll(`[${INK_OVERLAY_ATTR}]`).forEach((el) => el.remove());
}

function buildViewTransitionStyle(
  originX: number,
  originY: number,
  endRadius: number,
  dataUri: string
): string {
  const ox = originX.toFixed(1);
  const oy = originY.toFixed(1);
  // Solid inner core is r=250 in a 1000x1000 SVG (0.25 * maskSize), so
  // 4.15 * endRadius guarantees every viewport corner is cleanly covered.
  const endSize = Math.ceil(endRadius * 4.15);
  const endPos = `${(originX - endSize / 2).toFixed(1)}px ${(originY - endSize / 2).toFixed(1)}px`;

  return `
@keyframes ekc-ink-mask-spread {
  0% {
    mask-size: 0px 0px;
    mask-position: ${ox}px ${oy}px;
    -webkit-mask-size: 0px 0px;
    -webkit-mask-position: ${ox}px ${oy}px;
  }
  100% {
    mask-size: ${endSize}px ${endSize}px;
    mask-position: ${endPos};
    -webkit-mask-size: ${endSize}px ${endSize}px;
    -webkit-mask-position: ${endPos};
  }
}

::view-transition-new(root) {
  z-index: 9999;
  mask-image: url("${dataUri}");
  -webkit-mask-image: url("${dataUri}");
  mask-repeat: no-repeat;
  -webkit-mask-repeat: no-repeat;
  animation: ekc-ink-mask-spread ${INK_SPREAD_DURATION_MS}ms ${INK_EASING} both;
}
`;
}

function runFallbackInkOverlay(
  target: "light" | "dark",
  originX: number,
  originY: number,
  endRadius: number,
  seed: number,
  onCover: () => void,
  isCurrent: () => boolean
) {
  removeInkOverlays();

  const overlay = document.createElement("div");
  overlay.setAttribute(INK_OVERLAY_ATTR, target);
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.position = "fixed";
  overlay.style.inset = "0";
  overlay.style.zIndex = "99999";
  overlay.style.pointerEvents = "none";
  overlay.style.overflow = "hidden";
  overlay.style.opacity = "1";

  const blot = document.createElement("div");
  const inkColor = target === "dark" ? DARK_INK_COLOR : LIGHT_INK_COLOR;
  const endSize = Math.ceil(endRadius * 4.4);
  blot.style.position = "absolute";
  blot.style.left = `${originX}px`;
  blot.style.top = `${originY}px`;
  blot.style.width = `${endSize}px`;
  blot.style.height = `${endSize}px`;
  blot.style.transform = "translate(-50%, -50%) scale(0)";
  blot.style.transformOrigin = "center";
  blot.style.willChange = "transform";
  blot.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(
    buildInkBlotSvg(seed, inkColor)
  )}")`;
  blot.style.backgroundSize = "100% 100%";
  blot.style.backgroundRepeat = "no-repeat";
  blot.style.transition = `transform ${INK_FALLBACK_COVER_MS}ms ${INK_EASING}`;

  overlay.appendChild(blot);
  document.body.appendChild(overlay);

  // Force initial frame so the scale transition plays cleanly.
  void blot.offsetWidth;
  blot.style.transform = "translate(-50%, -50%) scale(1)";

  window.setTimeout(() => {
    if (!isCurrent()) return;
    onCover();
    overlay.style.transition = `opacity ${INK_FALLBACK_FADE_MS}ms ease-out`;
    overlay.style.opacity = "0";
    window.setTimeout(() => {
      if (isCurrent()) {
        overlay.remove();
      }
    }, INK_FALLBACK_FADE_MS + 30);
  }, INK_FALLBACK_COVER_MS);
}

export function ThemeToggle() {
  const isDark = React.useSyncExternalStore(
    subscribeTheme,
    getIsDarkSnapshot,
    () => false
  );
  const runIdRef = React.useRef(0);

  React.useEffect(() => {
    return () => {
      removeInkStyle();
      removeInkOverlays();
    };
  }, []);

  function handleToggle(event: React.MouseEvent<HTMLButtonElement>) {
    const runId = ++runIdRef.current;
    const isCurrent = () => runIdRef.current === runId;

    const target: "light" | "dark" = isDark ? "light" : "dark";
    const systemIsDark = getSystemDark();
    const matchesSystem =
      (target === "dark" && systemIsDark) ||
      (target === "light" && !systemIsDark);
    const nextStored: "light" | "dark" | null = matchesSystem ? null : target;

    const persistAndApply = () => {
      try {
        if (nextStored === null) {
          localStorage.removeItem(STORAGE_KEY);
        } else {
          localStorage.setItem(STORAGE_KEY, nextStored);
        }
      } catch {
        // Theme still applies to DOM when storage is unavailable.
      }
      applySchemeToDom(nextStored);
      window.dispatchEvent(new Event(THEME_EVENT));
    };

    if (prefersReducedMotion()) {
      removeInkStyle();
      removeInkOverlays();
      persistAndApply();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(originX, window.innerWidth - originX),
      Math.max(originY, window.innerHeight - originY)
    );
    const seed = Math.floor(Math.random() * 1000) + 1;

    const root = document.documentElement;
    root.style.setProperty("--ink-x", `${originX.toFixed(1)}px`);
    root.style.setProperty("--ink-y", `${originY.toFixed(1)}px`);
    root.style.setProperty("--ink-radius", `${Math.ceil(endRadius)}px`);
    root.style.setProperty(
      "--ink-color",
      target === "dark" ? DARK_INK_COLOR : LIGHT_INK_COLOR
    );

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
      };
    };

    if (typeof docWithVT.startViewTransition !== "function") {
      runFallbackInkOverlay(
        target,
        originX,
        originY,
        endRadius,
        seed,
        persistAndApply,
        isCurrent
      );
      return;
    }

    removeInkOverlays();
    removeInkStyle();

    const style = document.createElement("style");
    style.id = INK_STYLE_ID;
    style.textContent = buildViewTransitionStyle(
      originX,
      originY,
      endRadius,
      buildInkMaskDataUri(seed)
    );
    document.head.appendChild(style);

    const transition = docWithVT.startViewTransition(() => {
      flushSync(persistAndApply);
    });

    const cleanup = () => {
      if (isCurrent()) {
        removeInkStyle();
      }
    };

    transition.finished?.then(cleanup, cleanup);
    transition.ready?.catch(cleanup);
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="rounded-full"
    >
      {isDark ? (
        <Sun className="h-5 w-5" aria-hidden="true" />
      ) : (
        <Moon className="h-5 w-5" aria-hidden="true" />
      )}
    </Button>
  );
}
