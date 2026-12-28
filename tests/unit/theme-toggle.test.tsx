import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeToggle } from "@/components/chat/theme-toggle";

describe("ThemeToggle organic ink-spread transition", () => {
  let meta: HTMLMetaElement;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    document.documentElement.style.removeProperty("--ink-x");
    document.documentElement.style.removeProperty("--ink-y");
    document.documentElement.style.removeProperty("--ink-radius");
    document.documentElement.style.removeProperty("--ink-color");
    document.getElementById("ekc-ink-transition-style")?.remove();
    document.querySelectorAll("[data-ink-overlay]").forEach((el) => el.remove());

    meta = document.createElement("meta");
    meta.setAttribute("name", "color-scheme");
    meta.setAttribute("content", "light dark");
    document.head.appendChild(meta);

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    meta.remove();
    document.getElementById("ekc-ink-transition-style")?.remove();
    document.querySelectorAll("[data-ink-overlay]").forEach((el) => el.remove());
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "startViewTransition");
  });

  it("injects an organic SVG turbulence ink mask view transition in both directions and cleans up", async () => {
    const user = userEvent.setup();
    let finishFirst!: () => void;
    let finishSecond!: () => void;
    let callCount = 0;

    const startViewTransitionMock = vi.fn((cb: () => void) => {
      cb();
      callCount += 1;
      const finished = new Promise<void>((resolve) => {
        if (callCount === 1) finishFirst = resolve;
        else finishSecond = resolve;
      });
      return { ready: Promise.resolve(), finished };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: startViewTransitionMock,
    });

    render(<ThemeToggle />);
    const button = screen.getByRole("button", { name: /switch to dark mode/i });
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
      x: 1200,
      y: 12,
      left: 1200,
      top: 12,
      right: 1240,
      bottom: 52,
      width: 40,
      height: 40,
      toJSON: () => ({}),
    });

    // Light -> Dark
    await user.click(button);
    expect(startViewTransitionMock).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(meta.getAttribute("content")).toBe("dark");
    expect(localStorage.getItem("color-scheme")).toBe("dark");
    expect(document.documentElement.style.getPropertyValue("--ink-x")).toBe("1220.0px");
    expect(document.documentElement.style.getPropertyValue("--ink-y")).toBe("32.0px");
    expect(document.documentElement.style.getPropertyValue("--ink-color")).toBe("#0b141c");

    const styleEl = document.getElementById("ekc-ink-transition-style");
    expect(styleEl).not.toBeNull();
    expect(styleEl?.textContent).toContain("feTurbulence");
    expect(styleEl?.textContent).toContain("feDisplacementMap");
    expect(styleEl?.textContent).toContain("::view-transition-new(root)");
    expect(styleEl?.textContent).toContain("ekc-ink-mask-spread");

    await act(async () => {
      finishFirst();
      await Promise.resolve();
    });
    expect(document.getElementById("ekc-ink-transition-style")).toBeNull();

    // Dark -> Light
    const lightBtn = screen.getByRole("button", { name: /switch to light mode/i });
    vi.spyOn(lightBtn, "getBoundingClientRect").mockReturnValue({
      x: 1200,
      y: 12,
      left: 1200,
      top: 12,
      right: 1240,
      bottom: 52,
      width: 40,
      height: 40,
      toJSON: () => ({}),
    });

    await user.click(lightBtn);
    expect(startViewTransitionMock).toHaveBeenCalledTimes(2);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(meta.getAttribute("content")).toBe("light dark");
    expect(localStorage.getItem("color-scheme")).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--ink-color")).toBe("#f5f9fc");
    expect(document.getElementById("ekc-ink-transition-style")).not.toBeNull();

    await act(async () => {
      finishSecond();
      await Promise.resolve();
    });
    expect(document.getElementById("ekc-ink-transition-style")).toBeNull();
  });

  it("keeps the active style when a newer toggle starts before the previous finishes", async () => {
    const user = userEvent.setup();
    let finishFirst!: () => void;
    let finishSecond!: () => void;
    let callCount = 0;

    const startViewTransitionMock = vi.fn((cb: () => void) => {
      cb();
      callCount += 1;
      const finished = new Promise<void>((resolve) => {
        if (callCount === 1) finishFirst = resolve;
        else finishSecond = resolve;
      });
      return { ready: Promise.resolve(), finished };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: startViewTransitionMock,
    });

    render(<ThemeToggle />);
    await user.click(screen.getByRole("button", { name: /switch to dark mode/i }));
    await user.click(screen.getByRole("button", { name: /switch to light mode/i }));

    await act(async () => {
      finishFirst();
      await Promise.resolve();
    });
    // Still active because the second transition owns the current style element.
    expect(document.getElementById("ekc-ink-transition-style")).not.toBeNull();

    await act(async () => {
      finishSecond();
      await Promise.resolve();
    });
    expect(document.getElementById("ekc-ink-transition-style")).toBeNull();
  });

  it("skips view transition and overlay when prefers-reduced-motion is enabled", async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const startViewTransitionMock = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: startViewTransitionMock,
    });

    render(<ThemeToggle />);
    await user.click(screen.getByRole("button", { name: /switch to dark mode/i }));

    expect(startViewTransitionMock).not.toHaveBeenCalled();
    expect(document.getElementById("ekc-ink-transition-style")).toBeNull();
    expect(document.querySelector("[data-ink-overlay]")).toBeNull();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("uses the organic ink overlay fallback when startViewTransition is unavailable", () => {
    vi.useFakeTimers();
    render(<ThemeToggle />);
    const button = screen.getByRole("button", { name: /switch to dark mode/i });
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
      x: 100,
      y: 20,
      left: 100,
      top: 20,
      right: 140,
      bottom: 60,
      width: 40,
      height: 40,
      toJSON: () => ({}),
    });

    act(() => {
      button.click();
    });

    const overlay = document.querySelector("[data-ink-overlay='dark']");
    expect(overlay).not.toBeNull();
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    act(() => {
      vi.advanceTimersByTime(610);
    });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(meta.getAttribute("content")).toBe("dark");

    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(document.querySelector("[data-ink-overlay]")).toBeNull();
  });
});
