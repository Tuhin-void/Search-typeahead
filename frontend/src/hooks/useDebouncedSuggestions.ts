import { useEffect, useRef, useState } from "react";
import { api, RankMode, Suggestion } from "../api/client";

interface State {
  suggestions: Suggestion[];
  loading: boolean;
  error: string | null;
}

const INITIAL: State = { suggestions: [], loading: false, error: null };

// Encapsulates the debounce + abort lifecycle. The component just hands us a
// prefix and a mode; we hand back a stable state object.
export function useDebouncedSuggestions(
  prefix: string,
  mode: RankMode,
  delayMs = 300,
): State {
  const [state, setState] = useState<State>(INITIAL);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();

    if (!prefix.trim()) {
      setState(INITIAL);
      return;
    }

    setState((s) => ({ ...s, loading: true }));

    debounceRef.current = setTimeout(() => {
      const controller = new AbortController();
      abortRef.current = controller;
      api
        .suggest(prefix, mode, controller.signal)
        .then((suggestions) =>
          setState({ suggestions, loading: false, error: null }),
        )
        .catch((err: Error) => {
          if (err.name === "AbortError") return;
          setState({ suggestions: [], loading: false, error: err.message });
        });
    }, delayMs);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, [prefix, mode, delayMs]);

  return state;
}
