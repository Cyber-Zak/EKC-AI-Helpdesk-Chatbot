import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MagneticButtons } from "@/components/chat/magnetic-buttons";

function mockMatchMedia(opts: { reducedMotion?: boolean; finePointer?: boolean }) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion")
        ? Boolean(opts.reducedMotion)
        : query.includes("pointer: fine")
          ? (opts.finePointer ?? true)
          : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function mockRect(el: HTMLElement, width: number, height: number, left = 100, top = 100) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  });
}

function dispatchPointer(
  target: EventTarget,
  type: string,
  coords: { clientX?: number; clientY?: number; pointerType?: string; relatedTarget?: EventTarget | null } = {}
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: coords.clientX ?? 0,
    clientY: coords.clientY ?? 0,
    relatedTarget: coords.relatedTarget ?? null,
  });
  Object.defineProperty(event, "pointerType", {
    value: coords.pointerType ?? "mouse",
  });
  target.dispatchEvent(event);
}

describe("MagneticButtons", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockMatchMedia({ reducedMotion: false, finePointer: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("pulls standard buttons subtly toward the pointer and resets on leave", () => {
    render(
      <>
        <MagneticButtons />
        <button type="button">Send</button>
      </>
    );

    const btn = screen.getByRole("button", { name: "Send" });
    mockRect(btn, 48, 48, 100, 100); // center (124, 124)

    dispatchPointer(btn, "pointermove", { clientX: 164, clientY: 84 });
    expect(btn.style.translate).toBe("5.00px -4.50px");
    expect(btn.style.scale).toBe("1.04");

    // Pressing resets translation and gives a slight tactile press scale
    dispatchPointer(btn, "pointerdown", { clientX: 164, clientY: 84 });
    expect(btn.style.translate).toBe("0px 0px");
    expect(btn.style.scale).toBe("0.97");

    // Leaving smoothly settles back to rest and clears inline styles
    dispatchPointer(btn, "pointerout", { relatedTarget: document.body });
    expect(btn.style.translate).toBe("0px 0px");
    expect(btn.style.scale).toBe("1");

    vi.advanceTimersByTime(360);
    expect(btn.style.translate).toBe("");
    expect(btn.style.scale).toBe("");
  });

  it("applies smaller displacement to wide buttons", () => {
    render(
      <>
        <MagneticButtons />
        <button type="button">What courses does EKC offer?</button>
      </>
    );

    const btn = screen.getByRole("button", { name: /what courses/i });
    mockRect(btn, 320, 64, 100, 100); // center (260, 132)

    dispatchPointer(btn, "pointermove", { clientX: 380, clientY: 162 });
    expect(btn.style.translate).toBe("2.50px 2.00px");
    expect(btn.style.scale).toBe("1.008");
  });

  it("skips disabled buttons and data-no-magnetic buttons", () => {
    render(
      <>
        <MagneticButtons />
        <button type="button" disabled>
          Disabled
        </button>
        <button type="button" data-no-magnetic>
          Static
        </button>
      </>
    );

    const disabledBtn = screen.getByRole("button", { name: "Disabled" });
    const staticBtn = screen.getByRole("button", { name: "Static" });
    mockRect(disabledBtn, 80, 40);
    mockRect(staticBtn, 80, 40);

    dispatchPointer(disabledBtn, "pointermove", { clientX: 160, clientY: 120 });
    dispatchPointer(staticBtn, "pointermove", { clientX: 160, clientY: 120 });

    expect(disabledBtn.style.translate).toBe("");
    expect(staticBtn.style.translate).toBe("");
  });

  it("does nothing under prefers-reduced-motion or coarse pointers", () => {
    mockMatchMedia({ reducedMotion: true, finePointer: true });
    const { rerender } = render(
      <>
        <MagneticButtons />
        <button type="button">Action</button>
      </>
    );

    const btn = screen.getByRole("button", { name: "Action" });
    mockRect(btn, 60, 40);
    dispatchPointer(btn, "pointermove", { clientX: 150, clientY: 130 });
    expect(btn.style.translate).toBe("");

    mockMatchMedia({ reducedMotion: false, finePointer: false });
    rerender(
      <>
        <MagneticButtons />
        <button type="button">Action</button>
      </>
    );
    dispatchPointer(btn, "pointermove", { clientX: 150, clientY: 130 });
    expect(btn.style.translate).toBe("");

    // Touch events never trigger magnetic pull even on hybrid fine-pointer devices
    mockMatchMedia({ reducedMotion: false, finePointer: true });
    fireEvent.pointerMove(btn, { clientX: 150, clientY: 130, pointerType: "touch" });
    expect(btn.style.translate).toBe("");
  });
});
