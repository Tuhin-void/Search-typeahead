import { Metrics } from "../api/client";
import { SparkIcon } from "./icons/SearchIcon";

interface Props {
  metrics: Metrics | null;
}

function pct(rate: number): string {
  return `${Math.round(rate * 1000) / 10}%`;
}

// Sticky topbar. Brand on the left, three live stat chips and a live pulse
// on the right. The chips give the user an at-a-glance sense of system
// health without having to look at the metrics panel.
export function Topbar({ metrics }: Props) {
  return (
    <header className="topbar" role="banner">
      <div className="brand">
        <span className="brand__logo" aria-hidden="true">
          <SparkIcon />
        </span>
        <span>
          <span className="brand__name">Typeahead</span>
          <span className="brand__sub">search · trie · cache</span>
        </span>
      </div>

      <div className="statbar" aria-label="Live system stats">
        <span className="statchip">
          <span className="statchip__label">cache</span>
          <span className="statchip__value">
            {metrics ? pct(metrics.cache.hitRate) : "—"}
          </span>
        </span>
        <span className="statchip">
          <span className="statchip__label">queries</span>
          <span className="statchip__value">
            {metrics ? metrics.batch.searches.toLocaleString() : "—"}
          </span>
        </span>
        <span className="statchip">
          <span className="statchip__label">writes</span>
          <span className="statchip__value">
            {metrics ? metrics.batch.rowsWritten.toLocaleString() : "—"}
          </span>
        </span>
        <span className="statchip statchip--live" aria-live="polite">
          <span className="statchip__pulse" aria-hidden="true" />
          live
        </span>
      </div>
    </header>
  );
}
