import { RankMode, Suggestion } from "../api/client";

interface Props {
  prefix: string;
  suggestions: Suggestion[];
  selectedIndex: number;
  mode: RankMode;
  loading: boolean;
  error: string | null;
  onHover: (index: number) => void;
  onPick: (s: Suggestion) => void;
}

// Inline (not overlay) suggestion list. Stays visible at all times so the
// user always sees the panel area; switches between empty/loading/results
// states based on the input.
export function SuggestionPanel({
  prefix,
  suggestions,
  selectedIndex,
  mode,
  loading,
  error,
  onHover,
  onPick,
}: Props) {
  const hasResults = suggestions.length > 0;

  let body: React.ReactNode;
  if (error) {
    body = <p className="suggestions__empty">⚠ {error}</p>;
  } else if (loading) {
    body = <p className="suggestions__loading">Fetching…</p>;
  } else if (!prefix.trim()) {
    body = (
      <p className="suggestions__empty">
        Start typing to see prefix matches from the in-memory trie.
      </p>
    );
  } else if (!hasResults) {
    body = (
      <p className="suggestions__empty">No matches for &ldquo;{prefix}&rdquo;.</p>
    );
  } else {
    body = (
      <ul
        className="suggestions__list"
        role="listbox"
        id="typeahead-listbox"
        aria-label="Suggestions"
      >
        {suggestions.map((s, i) => {
          const active = i === selectedIndex;
          return (
            <li
              key={s.query}
              id={`typeahead-option-${i}`}
              role="option"
              aria-selected={active}
              className={`suggestions__row ${active ? "is-active" : ""}`}
              onMouseEnter={() => onHover(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(s)}
            >
              <span className="suggestions__index">{(i + 1).toString().padStart(2, "0")}</span>
              <span className="suggestions__text">{s.query}</span>
              <span className="suggestions__meta">
                <span>count {s.count.toLocaleString()}</span>
                {mode === "trending" && s.score !== undefined && (
                  <span className="suggestions__badge">
                    score {s.score.toLocaleString()}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section className="suggestions" aria-label="Suggestions">
      <header className="suggestions__head">
        <span>Suggestions · {mode}</span>
        <span className="suggestions__count">
          {hasResults ? `${suggestions.length} result${suggestions.length === 1 ? "" : "s"}` : "—"}
        </span>
      </header>
      {body}
    </section>
  );
}
