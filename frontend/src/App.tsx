import { api } from "./api/client";
import { usePolledResource } from "./hooks/usePolledResource";
import { Topbar } from "./components/Topbar";
import { HeroSearch } from "./components/HeroSearch";
import { TrendingPanel } from "./components/TrendingPanel";
import { PerformancePanel } from "./components/PerformancePanel";
import { Footer } from "./components/Footer";

const METRICS_POLL_MS = 3_000;

export default function App() {
  const { data: metrics, error } = usePolledResource(api.metrics, METRICS_POLL_MS);

  return (
    <div className="app">
      <div className="app__shell">
        <Topbar metrics={metrics} />
        <HeroSearch />
        <div className="grid">
          <TrendingPanel />
          <PerformancePanel metrics={metrics} error={error} />
        </div>
        <Footer metrics={metrics} />
      </div>
    </div>
  );
}
