import { useState, KeyboardEvent, ChangeEvent } from "react";
import { api, RankMode, Suggestion } from "../api/client";
import { useDebouncedSuggestions } from "../hooks/useDebouncedSuggestions";
import { SearchIcon, ArrowIcon } from "./icons/SearchIcon";
import { ModeSelector } from "./ModeSelector";
import { SuggestionPanel } from "./SuggestionPanel";
import { ResponseCard } from "./ResponseCard";

const ACK_TIMEOUT_MS = 2500;

export function HeroSearch() {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<RankMode>("basic");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [ack, setAck] = useState<string | null>(null);

  const { suggestions, loading, error } = useDebouncedSuggestions(input, mode);

  const flashAck = (text: string) => {
    setAck(text);
    window.setTimeout(() => setAck(null), ACK_TIMEOUT_MS);
  };

  const submit = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    api
      .submitSearch(trimmed)
      .then((r) => flashAck(r.message))
      .catch(() => flashAck("Error submitting search"));
    setSelectedIndex(-1);
  };

  const onPick = (s: Suggestion) => {
    setInput(s.query);
    submit(s.query);
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
    setSelectedIndex(-1);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((p) => Math.min(p + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((p) => Math.max(p - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = selectedIndex >= 0 ? suggestions[selectedIndex] : null;
      if (picked) {
        setInput(picked.query);
        submit(picked.query);
      } else {
        submit(input);
      }
    } else if (e.key === "Escape") {
      setSelectedIndex(-1);
    }
  };

  const activeId =
    selectedIndex >= 0 ? `typeahead-option-${selectedIndex}` : undefined;

  return (
    <section className="hero" aria-label="Search">
      <header className="hero__head">
        <span className="hero__eyebrow">prefix · trie · sharded cache</span>
        <h1 className="hero__title">Search the indexed corpus in real time</h1>
        <p className="hero__lead">
          Every keystroke walks the in-memory trie behind a shard-routed cache.
          Switch to Trending to blend popularity with the most recent activity.
        </p>
      </header>

      <ModeSelector mode={mode} onChange={setMode} />

      <div className="searchbar">
        <SearchIcon className="searchbar__icon" />
        <input
          type="text"
          role="combobox"
          aria-controls="typeahead-listbox"
          aria-expanded={suggestions.length > 0}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          className="searchbar__input"
          placeholder="Try “weather”, “mapquest”, “craigslist”…"
          value={input}
          onChange={onChange}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          className="searchbar__submit"
          onClick={() => submit(input)}
        >
          Submit
          <ArrowIcon />
        </button>
      </div>

      <SuggestionPanel
        prefix={input}
        suggestions={suggestions}
        selectedIndex={selectedIndex}
        mode={mode}
        loading={loading}
        error={error}
        onHover={setSelectedIndex}
        onPick={onPick}
      />

      <ResponseCard message={ack} />
    </section>
  );
}
