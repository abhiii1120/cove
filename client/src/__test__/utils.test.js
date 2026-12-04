import { describe, expect, test } from "vitest";
import { generateId, getInitials, parseError } from "../shared/utils/utils";

describe("shared utils", () => {
  test("getInitials formats single, multi-word, and empty names", () => {
    expect(getInitials("")).toBe("?");
    expect(getInitials("Abhinay")).toBe("A");
    expect(getInitials("Abhinay Mhatre")).toBe("AM");
    expect(getInitials("  Jane   Mary   Doe ")).toBe("JM");
  });

  test("parseError prioritizes API message, timeouts, network errors, and fallback", () => {
    expect(
      parseError({ response: { data: { message: "Session expired" } } }),
    ).toBe("Session expired");
    expect(parseError({ code: "ECONNABORTED" })).toBe(
      "The request timed out. Please try again.",
    );
    expect(parseError({ message: "Failed to fetch" })).toBe(
      "Unable to reach the server. Please check your connection and try again.",
    );
    expect(parseError({ message: "Custom client error" })).toBe(
      "Custom client error",
    );
    expect(parseError({})).toBe("Something went wrong. Please try again.");
  });

  test("generateId produces unique UUID v4 formatted strings", () => {
    const id1 = generateId();
    const id2 = generateId();
    expect(id1).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(id1).not.toBe(id2);
  });
});
