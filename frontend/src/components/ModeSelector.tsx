import { RankMode } from "../api/client";

interface Props {
  mode: RankMode;
  onChange: (mode: RankMode) => void;
}

const ORDER: RankMode[] = ["basic", "trending"];
const LABELS: Record<RankMode, string> = {
  basic: "Basic",
  trending: "Trending",
};

// Segmented control with a sliding indicator behind the active label.
// Roving tabindex follows the WAI-ARIA radiogroup pattern so keyboard users
// land on the active option once, then use arrow keys to switch.
export function ModeSelector({ mode, onChange }: Props) {
  const handleKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      onChange(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      onChange(ORDER[(ORDER.indexOf(mode) + ORDER.length - 1) % ORDER.length]);
    }
  };

  return (
    <div className="modes" role="radiogroup" aria-label="Ranking mode">
      <span className="modes__indicator" data-mode={mode} aria-hidden="true" />
      {ORDER.map((m) => {
        const active = m === mode;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            className={`modes__option ${active ? "is-active" : ""}`}
            onClick={() => onChange(m)}
            onKeyDown={handleKey}
          >
            {LABELS[m]}
          </button>
        );
      })}
    </div>
  );
}
