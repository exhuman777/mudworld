import React, { useState, useRef, useEffect } from "react";

interface CommandInputProps {
  onSubmit: (command: string) => Promise<string>;
}

interface OutputLine {
  id: number;
  text: string;
  type: "input" | "output" | "error";
}

let lineId = 0;

export function CommandInput({ onSubmit }: CommandInputProps) {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState<OutputLine[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isRunning, setIsRunning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when output changes
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  const appendLine = (text: string, type: OutputLine["type"]) => {
    setOutput((prev) => [...prev.slice(-200), { id: lineId++, text, type }]);
  };

  const handleSubmit = async () => {
    const cmd = input.trim();
    if (!cmd || isRunning) return;

    appendLine(`> ${cmd}`, "input");
    setInput("");
    setHistoryIndex(-1);

    if (cmd) {
      setHistory((prev) => [cmd, ...prev.slice(0, 99)]);
    }

    setIsRunning(true);
    try {
      const result = await onSubmit(cmd);
      if (result) {
        const lines = result.split("\n");
        for (const line of lines) {
          appendLine(line, "output");
        }
      }
    } catch (err) {
      appendLine(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsRunning(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleSubmit();
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(historyIndex + 1, history.length - 1);
      setHistoryIndex(next);
      setInput(history[next] ?? "");
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.max(historyIndex - 1, -1);
      setHistoryIndex(next);
      setInput(next === -1 ? "" : (history[next] ?? ""));
      return;
    }
  };

  return (
    <div style={{
      borderTop: "1px solid var(--border)",
      display: "flex",
      flexDirection: "column",
      flexShrink: 0,
    }}>
      {/* Output area */}
      <div
        ref={outputRef}
        style={{
          height: "140px",
          overflowY: "auto",
          padding: "6px 10px",
          background: "var(--bg)",
          fontSize: "12px",
          lineHeight: "1.5",
        }}
      >
        {output.map((line) => (
          <div
            key={line.id}
            style={{
              color:
                line.type === "input"
                  ? "var(--amber)"
                  : line.type === "error"
                  ? "var(--red)"
                  : "var(--text)",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {line.text}
          </div>
        ))}
        {isRunning && (
          <div style={{ color: "var(--text-dim)" }}>...</div>
        )}
      </div>

      {/* Input row */}
      <div style={{
        display: "flex",
        alignItems: "center",
        borderTop: "1px solid var(--border)",
        padding: "4px 8px",
        gap: "4px",
        background: "var(--bg-panel)",
      }}>
        <span style={{ color: "var(--amber)", flexShrink: 0, fontSize: "13px" }}>&gt;</span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isRunning}
          placeholder="type a command..."
          autoFocus
          style={{
            flex: 1,
            background: "transparent",
            border: "none",
            color: "var(--text)",
            fontSize: "13px",
            fontFamily: "inherit",
            outline: "none",
            padding: "2px 4px",
          }}
        />
        <button
          onClick={() => void handleSubmit()}
          disabled={isRunning || !input.trim()}
          style={{ fontSize: "11px", padding: "2px 8px", flexShrink: 0 }}
        >
          run
        </button>
      </div>
    </div>
  );
}
