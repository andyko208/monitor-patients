import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PatientView } from "./PatientView.js";

// Drive PatientView purely off the hook's return value; the hook's own behavior
// is covered in useLiveSession.test.
const live = vi.hoisted(() => ({
  value: {} as ReturnType<typeof import("../../hooks/useLiveSession.js").useLiveSession>,
}));
vi.mock("../../hooks/useLiveSession.js", () => ({ useLiveSession: () => live.value }));

function setLive(overrides: Partial<typeof live.value> = {}) {
  live.value = {
    status: "idle",
    stateLabel: "ready",
    seconds: 0,
    summaryVisible: false,
    summaryMessage: "Thanks for your response.",
    dashboardHref: null,
    isListening: false,
    turns: [],
    toggle: vi.fn(),
    stop: vi.fn(),
    sendTyped: vi.fn(),
    ...overrides,
  } as typeof live.value;
}

afterEach(() => document.body.classList.remove("listening-active"));

describe("PatientView", () => {
  it("renders the idle state: ready label, 00:00 timer, hidden summary, disabled typing", () => {
    setLive();
    render(<PatientView />);
    expect(screen.getByText("ready")).toBeInTheDocument();
    expect(screen.getByText("00:00")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Type instead of speaking…")).toBeDisabled();
    expect(document.getElementById("summaryPanel")).toHaveAttribute("hidden");
  });

  it("disables the button and shows a spinner while busy", () => {
    setLive({ status: "creating session", stateLabel: "connecting" });
    render(<PatientView />);
    expect(screen.getByRole("button", { name: "Start Conversation" })).toBeDisabled();
    expect(document.querySelector(".spinner")).toBeInTheDocument();
  });

  it("adds the pulse-ring body class and enables typing while listening", () => {
    setLive({ status: "listening", stateLabel: "talk", isListening: true, seconds: 65 });
    render(<PatientView />);
    expect(document.body).toHaveClass("listening-active");
    expect(screen.getByText("01:05")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Type instead of speaking…")).not.toBeDisabled();
  });

  it("shows the completion overlay with a dashboard link", () => {
    setLive({ status: "completed", stateLabel: "finished", summaryVisible: true, dashboardHref: "?view=hospital&sessionId=ses_1" });
    render(<PatientView />);
    expect(document.getElementById("summaryPanel")).not.toHaveAttribute("hidden");
    expect(screen.getByRole("link", { name: "View hospital dashboard" })).toHaveAttribute(
      "href",
      "?view=hospital&sessionId=ses_1",
    );
  });

  it("invokes toggle when the primary button is clicked", async () => {
    setLive();
    render(<PatientView />);
    await userEvent.click(screen.getByRole("button", { name: "Start Conversation" }));
    expect(live.value.toggle).toHaveBeenCalled();
  });
});
