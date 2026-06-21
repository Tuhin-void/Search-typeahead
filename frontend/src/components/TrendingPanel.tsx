import { api, TrendingItem } from "../api/client";
import { usePolledResource } from "../hooks/usePolledResource";

const POLL_MS = 10_000;
const TOP_HIGHLIGHT = 3;

// Trending list. Top 3 are highlighted in amber to give a visual cue of
// "trending hot" without breaking the dark palette.
export function TrendingPanel() {
  const { data, error } = usePolledResource<TrendingItem[]>(api.trending, POLL_MS);

  return (
    <section className="panel" aria-label="Trending searches">
      <header className="panel__head">
        <h2 className="panel__title">Trending now</h2>
        <span className="panel__hint">every 10s</span>
      </header>

      {error && <p className="suggestions__empty">⚠ {error}</p>}
      {!data && !error && <p className="suggestions__empty">Loading…</p>}

      {data && (
        <ol className="trend">
          {data.map((item, i) => (
            <li
              key={item.query}
              className={`trend__row ${i < TOP_HIGHLIGHT ? "trend__row--top" : ""}`}
            >
              <span className="trend__rank">{String(i + 1).padStart(2, "0")}</span>
              <span className="trend__query">{item.query}</span>
              <span className="trend__score">
                {item.score.toLocaleString()}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
