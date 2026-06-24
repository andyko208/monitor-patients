import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Transcript } from "./Transcript.js";

describe("Transcript", () => {
  it("labels agent and patient turns", () => {
    render(
      <Transcript
        turns={[
          { id: "1", speaker: "agent", text: "Hello there." },
          { id: "2", speaker: "patient", text: "I feel fine." },
        ]}
      />,
    );
    expect(screen.getByText("Assistant: Hello there.")).toBeInTheDocument();
    expect(screen.getByText("You: I feel fine.")).toBeInTheDocument();
  });

  it("renders nothing for an empty transcript", () => {
    const { container } = render(<Transcript turns={[]} />);
    expect(container.querySelector("#transcript")?.childElementCount).toBe(0);
  });
});
