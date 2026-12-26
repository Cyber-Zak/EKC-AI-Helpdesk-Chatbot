"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "color-scheme";
const THEME_EVENT = "ekc-theme-change";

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

export function ThemeToggle() {
  const isDark = React.useSyncExternalStore(
    subscribeTheme,
    getIsDarkSnapshot,
    () => false
  );

  function handleToggle() {
    const target: "light" | "dark" = isDark ? "light" : "dark";
    const systemIsDark = getSystemDark();
    const matchesSystem =
      (target === "dark" && systemIsDark) ||
      (target === "light" && !systemIsDark);
    const nextStored: "light" | "dark" | null = matchesSystem ? null : target;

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
