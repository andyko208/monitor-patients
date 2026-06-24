import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TypedInput } from "./TypedInput.js";

describe("TypedInput", () => {
  it("disables the field and button when disabled", () => {
    render(<TypedInput disabled onSend={() => undefined} />);
    expect(screen.getByPlaceholderText("Type instead of speaking…")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("sends trimmed text and clears the input on click", async () => {
    const onSend = vi.fn();
    render(<TypedInput disabled={false} onSend={onSend} />);
    const input = screen.getByPlaceholderText("Type instead of speaking…");
    await userEvent.type(input, "  I took my meds.  ");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledWith("I took my meds.");
    expect(input).toHaveValue("");
  });

  it("sends on Enter and ignores empty input", async () => {
    const onSend = vi.fn();
    render(<TypedInput disabled={false} onSend={onSend} />);
    const input = screen.getByPlaceholderText("Type instead of speaking…");
    await userEvent.type(input, "{Enter}");
    expect(onSend).not.toHaveBeenCalled();
    await userEvent.type(input, "hello{Enter}");
    expect(onSend).toHaveBeenCalledWith("hello");
  });
});
