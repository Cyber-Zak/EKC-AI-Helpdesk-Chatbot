"use client";

import * as React from "react";

interface MagneticParams {
  pull: number;
  maxX: number;
  maxY: number;
  scale: number;
}

const FOLLOW_TRANSITION =
  "translate 140ms cubic-bezier(0.22, 1, 0.36, 1), scale 180ms cubic-bezier(0.22, 1, 0.36, 1)";
const PRESS_TRANSITION =
  "translate 90ms ease-out, scale 90ms ease-out";
const SETTLE_TRANSITION =
  "translate 320ms cubic-bezier(0.34, 1.56, 0.64, 1), scale 260ms cubic-bezier(0.22, 1, 0.36, 1)";

function getMagneticParams(width: number): MagneticParams {
  if (width > 220) {
    return { pull: 0.12, maxX: 2.5, maxY: 2, scale: 1.008 };
  }
  if (width > 120) {
    return { pull: 0.18, maxX: 4, maxY: 3.5, scale: 1.02 };
  }
  return { pull: 0.24, maxX: 5, maxY: 4.5, scale: 1.04 };
}

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

function isInteractiveButton(target: EventTarget | null): HTMLButtonElement | null {
  if (!(target instanceof Element)) return null;
  const button = target.closest("button");
  if (!button) return null;
  if (button.disabled || button.getAttribute("aria-disabled") === "true") {
    return null;
  }
  if (button.hasAttribute("data-no-magnetic")) return null;
  return button;
}

function canUseMagnetic(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return window.matchMedia("(pointer: fine)").matches;
}

/**
 * Adds a subtle, delegated magnetic pull to all enabled buttons on fine-pointer
 * devices using individual CSS `translate` and `scale` properties so existing
 * Tailwind transforms remain untouched.
 */
export function MagneticButtons() {
  React.useEffect(() => {
    let activeButton: HTMLButtonElement | null = null;
    let currentOffsetX = 0;
    let currentOffsetY = 0;
    let settleTimer: number | null = null;

    const clearSettleTimer = () => {
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
    };

    const resetButton = (button: HTMLButtonElement, immediate = false) => {
      clearSettleTimer();
      currentOffsetX = 0;
      currentOffsetY = 0;

      if (immediate) {
        button.style.transition = "";
        button.style.translate = "";
        button.style.scale = "";
        return;
      }

      button.style.transition = SETTLE_TRANSITION;
      button.style.translate = "0px 0px";
      button.style.scale = "1";
      settleTimer = window.setTimeout(() => {
        if (activeButton !== button) {
          button.style.transition = "";
          button.style.translate = "";
          button.style.scale = "";
        }
      }, 340);
    };

    const releaseActive = (immediate = false) => {
      if (!activeButton) return;
      const prev = activeButton;
      activeButton = null;
      resetButton(prev, immediate);
    };

    const applyPull = (
      button: HTMLButtonElement,
      clientX: number,
      clientY: number
    ) => {
      const rect = button.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      // Measure distance from the button's resting center to avoid feedback jitter.
      const restCenterX = rect.left + rect.width / 2 - currentOffsetX;
      const restCenterY = rect.top + rect.height / 2 - currentOffsetY;
      const params = getMagneticParams(rect.width);

      const nextX = clamp((clientX - restCenterX) * params.pull, params.maxX);
      const nextY = clamp((clientY - restCenterY) * params.pull, params.maxY);

      currentOffsetX = nextX;
      currentOffsetY = nextY;

      button.style.transition = FOLLOW_TRANSITION;
      button.style.translate = `${nextX.toFixed(2)}px ${nextY.toFixed(2)}px`;
      button.style.scale = String(params.scale);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") {
        return;
      }
      if (!canUseMagnetic()) {
        releaseActive(true);
        return;
      }

      const button = isInteractiveButton(event.target);
      if (!button) {
        releaseActive(false);
        return;
      }

      if (activeButton && activeButton !== button) {
        resetButton(activeButton, false);
      }

      if (activeButton !== button) {
        clearSettleTimer();
        activeButton = button;
        currentOffsetX = 0;
        currentOffsetY = 0;
      }

      applyPull(button, event.clientX, event.clientY);
    };

    const onPointerOut = (event: PointerEvent) => {
      if (!activeButton) return;
      const next = event.relatedTarget;
      if (next instanceof Node && activeButton.contains(next)) return;
      releaseActive(false);
    };

    const onPointerDown = (event: PointerEvent) => {
      const button = isInteractiveButton(event.target);
      if (!button || !canUseMagnetic()) return;
      clearSettleTimer();
      currentOffsetX = 0;
      currentOffsetY = 0;
      button.style.transition = PRESS_TRANSITION;
      button.style.translate = "0px 0px";
      button.style.scale = "0.97";
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!canUseMagnetic()) return;
      const button = isInteractiveButton(event.target);
      if (!button || button !== activeButton) return;
      applyPull(button, event.clientX, event.clientY);
    };

    const onWindowReset = () => releaseActive(false);

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerout", onPointerOut, { passive: true });
    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("blur", onWindowReset);
    window.addEventListener("scroll", onWindowReset, { passive: true, capture: true });

    return () => {
      clearSettleTimer();
      if (activeButton) {
        resetButton(activeButton, true);
        activeButton = null;
      }
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("blur", onWindowReset);
      window.removeEventListener("scroll", onWindowReset, true);
    };
  }, []);

  return null;
}
