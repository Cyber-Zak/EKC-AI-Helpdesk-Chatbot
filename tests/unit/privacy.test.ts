import { describe, expect, it } from "vitest";
import { redactQueryPii } from "@/lib/privacy";

describe("redactQueryPii", () => {
  it("redacts emails, phone numbers, Aadhaar and PAN identifiers", () => {
    const raw =
      "My email is student@example.com, phone 9876543210, Aadhaar 1234 5678 9012, PAN ABCDE1234F";
    const redacted = redactQueryPii(raw);
    expect(redacted).not.toContain("student@example.com");
    expect(redacted).not.toContain("9876543210");
    expect(redacted).not.toContain("1234 5678 9012");
    expect(redacted).not.toContain("ABCDE1234F");
    expect(redacted).toContain("[email]");
    expect(redacted).toContain("[phone]");
    expect(redacted).toContain("[id]");
  });
});
