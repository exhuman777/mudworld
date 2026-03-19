import React, { useState, useCallback } from "react";
import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";

export interface CommandInputProps {
  onSubmit: (command: string) => Promise<void> | void;
}

export function CommandInput({ onSubmit }: CommandInputProps): React.ReactElement {
  const [value, setValue] = useState<string>("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  // Handle up/down for history navigation
  useInput((input, key) => {
    if (key.upArrow) {
      if (history.length === 0) return;
      const newIndex = historyIndex < history.length - 1 ? historyIndex + 1 : historyIndex;
      setHistoryIndex(newIndex);
      setValue(history[history.length - 1 - newIndex] ?? "");
    } else if (key.downArrow) {
      if (historyIndex <= 0) {
        setHistoryIndex(-1);
        setValue("");
      } else {
        const newIndex = historyIndex - 1;
        setHistoryIndex(newIndex);
        setValue(history[history.length - 1 - newIndex] ?? "");
      }
    }
    void input;
  });

  const handleSubmit = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed) {
        setHistory((prev) => [...prev, trimmed]);
        setHistoryIndex(-1);
      }
      setValue("");
      void onSubmit(trimmed);
    },
    [onSubmit]
  );

  return (
    <Box borderStyle="single" borderColor="yellow" paddingX={1}>
      <Text color="yellow" bold>
        {">"}{" "}
      </Text>
      <TextInput value={value} onChange={setValue} onSubmit={handleSubmit} />
    </Box>
  );
}
