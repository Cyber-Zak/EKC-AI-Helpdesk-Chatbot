import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CopyButton } from "@/components/chat/copy-button";

describe("CopyButton", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("copies text to clipboard and announces Copied outside the button", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<CopyButton text="  Hello from EKCTC  " />);
    const button = screen.getByRole("button", { name: /copy response/i });
    await user.click(button);

    expect(writeText).toHaveBeenCalledWith("Hello from EKCTC");
    expect(button).not.toBeDisabled();

    const status = screen.getByRole("status");
    expect(button.contains(status)).toBe(false);
    await waitFor(() => {
      expect(status.textContent?.trim()).toBe("Copied");
    });
  });

  it("shows Copy failed when clipboard write and fallback both fail", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error("denied")),
      },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    });

    render(<CopyButton text="Fallback failure test" />);
    const button = screen.getByRole("button", { name: /copy response/i });
    await user.click(button);

    const status = screen.getByRole("status");
    await waitFor(() => {
      expect(status.textContent?.trim()).toBe("Copy failed");
    });
    expect(button).not.toBeDisabled();
  });
});
