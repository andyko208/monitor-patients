import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PortalSwitch } from "./PortalSwitch.js";

describe("PortalSwitch", () => {
  it("marks the active portal with aria-selected", () => {
    render(<PortalSwitch active="patient" onSelect={() => undefined} />);
    expect(screen.getByRole("button", { name: "Patient" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Hospital" })).toHaveAttribute("aria-selected", "false");
  });

  it("emits the selected portal on click", async () => {
    const onSelect = vi.fn();
    render(<PortalSwitch active="patient" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: "Hospital" }));
    expect(onSelect).toHaveBeenCalledWith("hospital");
  });
});
