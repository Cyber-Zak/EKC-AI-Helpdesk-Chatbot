import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TypingIndicator } from "@/components/chat/typing-indicator";

describe("TypingIndicator", () => {
  it("exposes an accessible status role and typing announcement", () => {
    render(<TypingIndicator />);
    const indicator = screen.getByRole("status", {
      name: /ekc helpdesk is typing/i,
    });
    expect(indicator).toBeInTheDocument();
    expect(indicator).toHaveTextContent(/typing/i);
  });
});
