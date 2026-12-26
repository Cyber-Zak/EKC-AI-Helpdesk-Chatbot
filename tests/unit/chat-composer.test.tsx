import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { ChatComposer } from "@/components/chat/chat-composer";
import { MAX_MESSAGE_LENGTH } from "@/lib/chat-types";

function Harness({
  initial = "",
  isStreaming = false,
  onSubmit = vi.fn(),
  onStop = vi.fn(),
}: {
  initial?: string;
  isStreaming?: boolean;
  onSubmit?: (text: string) => void;
  onStop?: () => void;
}) {
  const [value, setValue] = React.useState(initial);
  return (
    <ChatComposer
      value={value}
      onChange={setValue}
      onSubmit={onSubmit}
      onStop={onStop}
      isStreaming={isStreaming}
    />
  );
}

describe("ChatComposer input rules", () => {
  it("disables Send when input is empty or whitespace and shows privacy notice", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);

    const sendBtn = screen.getByRole("button", { name: /send message/i });
    expect(sendBtn).toBeDisabled();
    expect(
      screen.getByText(/questions are stored anonymously/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/unofficial student project\. confirm details with the college office\./i)
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/ask a question about ekctc/i);
    await user.type(input, "   ");
    expect(sendBtn).toBeDisabled();

    await user.keyboard("{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/enter a question/i);
  });

  it("blocks messages exceeding MAX_MESSAGE_LENGTH", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const longText = "a".repeat(MAX_MESSAGE_LENGTH + 1);
    render(<Harness initial={longText} onSubmit={onSubmit} />);

    const sendBtn = screen.getByRole("button", { name: /send message/i });
    expect(sendBtn).toBeDisabled();

    const input = screen.getByLabelText(/ask a question about ekctc/i);
    await user.click(input);
    await user.keyboard("{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      new RegExp(`${MAX_MESSAGE_LENGTH} characters`, "i")
    );
  });

  it("submits trimmed text on Enter and keeps Shift+Enter as newline", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);

    const input = screen.getByLabelText(/ask a question about ekctc/i);
    await user.type(input, "  Courses offered?  ");
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(onSubmit).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith("Courses offered?");
  });

  it("shows Stop button while streaming and triggers onStop", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(<Harness isStreaming onStop={onStop} />);

    expect(
      screen.queryByRole("button", { name: /send message/i })
    ).not.toBeInTheDocument();

    const stopBtn = screen.getByRole("button", { name: /stop generating/i });
    await user.click(stopBtn);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("uses a short placeholder and caps auto-grow at 4 lines with scrolling", () => {
    const { rerender } = render(
      <ChatComposer
        value=""
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
        isStreaming={false}
      />
    );
    const input = screen.getByLabelText(/ask a question about ekctc/i) as HTMLTextAreaElement;
    expect(input).toHaveAttribute("placeholder", "Ask a question...");

    Object.defineProperty(input, "scrollHeight", {
      configurable: true,
      get: () => 220,
    });
    rerender(
      <ChatComposer
        value={"line1\nline2\nline3\nline4\nline5\nline6"}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
        isStreaming={false}
      />
    );
    expect(input.style.height).toBe("104px");
    expect(input.style.overflowY).toBe("auto");
  });
});
