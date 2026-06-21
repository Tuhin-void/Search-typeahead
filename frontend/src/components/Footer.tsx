import { Metrics } from "../api/client";

interface Props {
  metrics: Metrics | null;
}

export function Footer({ metrics }: Props) {
  return (
    <footer className="foot">
      <div className="foot__group">
        <span>
          dataset <strong>{metrics ? metrics.dataset.size.toLocaleString() : "—"}</strong>
        </span>
        <span>
          cache nodes <strong>{metrics ? metrics.cache.nodeCount : "—"}</strong>
        </span>
        <span>
          buffered <strong>{metrics ? metrics.batch.bufferSize : "—"}</strong>
        </span>
      </div>
      <span>SQLite · Express · React · TypeScript</span>
    </footer>
  );
}
