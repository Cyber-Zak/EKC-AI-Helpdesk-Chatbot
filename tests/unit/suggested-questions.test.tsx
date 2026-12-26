import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SuggestedQuestions } from "@/components/chat/suggested-questions";
import { SUGGESTED_QUESTIONS } from "@/lib/chat-types";

describe("SuggestedQuestions", () => {
  it("renders all suggested question cards and emits the selected prompt", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<SuggestedQuestions onSelect={onSelect} />);

    for (const item of SUGGESTED_QUESTIONS) {
      expect(screen.getByText(item.label)).toBeInTheDocument();
    }

    const first = SUGGESTED_QUESTIONS[0]!;
    await user.click(screen.getByRole("button", { name: new RegExp(first.label, "i") }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(first.prompt);
  });

  it("disables cards when disabled prop is true", () => {
    render(<SuggestedQuestions onSelect={vi.fn()} disabled />);
    const buttons = screen.getAllByRole("button");
    for (const button of buttons) {
      expect(button).toBeDisabled();
    }
  });
});
