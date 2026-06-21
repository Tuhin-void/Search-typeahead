import { Metrics } from "../api/client";

interface Props {
  metrics: Metrics | null;
  error: string | null;
}

// Performance card: latency percentiles + per-shard cache distribution bars.
// The bars are normalised against the busiest shard so the visual conveys
// "is the ring routing keys evenly?" — a question the metric tiles alone
// cannot answer.
export function PerformancePanel({ metrics, error }: Props) {
  const maxEntries = metrics
    ? Math.max(1, ...metrics.cache.perNode.map((n) => n.entries))
    : 1;

  return (
    <section className="panel" aria-label="Performance">
      <header className="panel__head">
        <h2 className="panel__title">Performance</h2>
        <span className="panel__hint">live</span>
      </header>

      {error && <p className="suggestions__empty">⚠ {error}</p>}
      {!metrics && !error && <p className="suggestions__empty">Loading…</p>}

      {metrics && (
        <div className="perf">
          <div className="perf__latencies">
            <Metric label="p50" value={`${metrics.suggest.p50Ms}ms`} hint="median" />
            <Metric label="p95" value={`${metrics.suggest.p95Ms}ms`} hint="95th" />
            <Metric
              label="p99"
              value={`${metrics.suggest.p99Ms}ms`}
              hint={`${metrics.suggest.totalRequests} reqs`}
              accent
            />
          </div>

          <div className="shards">
            <span className="shards__title">Cache distribution</span>
            {metrics.cache.perNode.map((node) => (
              <div className="shard" key={node.shardId}>
                <div className="shard__head">
                  <span className="shard__id">{node.shardId}</span>
                  <span className="shard__count">
                    {node.entries} keys · {node.hits} hits
                  </span>
                </div>
                <div className="shard__bar" aria-hidden="true">
                  <div
                    className="shard__fill"
                    style={{ width: `${(node.entries / maxEntries) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Metric({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <div className={`metric ${accent ? "metric--accent" : ""}`}>
      <span className="metric__label">{label}</span>
      <span className="metric__value">{value}</span>
      <span className="metric__hint">{hint}</span>
    </div>
  );
}
