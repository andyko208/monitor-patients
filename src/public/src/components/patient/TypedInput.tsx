import { useState } from "react";

// Fallback text input for when the mic is unavailable or the patient prefers to type.
export function TypedInput({ disabled, onSend }: { disabled: boolean; onSend: (text: string) => void }) {
  const [value, setValue] = useState("");

  const send = () => {
    const text = value.trim();
    if (!text) return;
    onSend(text);
    setValue("");
  };

  return (
    <div className="typing-row">
      <input
        id="typed"
        type="text"
        placeholder="Type instead of speaking…"
        disabled={disabled}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") send();
        }}
      />
      <button id="send" type="button" disabled={disabled} onClick={send}>
        Send
      </button>
    </div>
  );
}
