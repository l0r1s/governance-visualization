import { useEffect, useState } from "react";
import { Architecture } from "./sections/Architecture";
import { Collectives } from "./sections/Collectives";
import { Tracks } from "./sections/Tracks";
import { Lifecycle } from "./sections/Lifecycle";
import { CurvePlayground } from "./sections/CurvePlayground";
import { Simulator } from "./sections/Simulator";
import { TrackConfigurator } from "./sections/TrackConfigurator";
import { Composability } from "./sections/Composability";
import { ConfigReference } from "./sections/ConfigReference";

interface SectionDef {
  id: string;
  num: string;
  label: string;
  blurb: string;
  component: () => React.ReactElement;
}

const SECTIONS: SectionDef[] = [
  {
    id: "architecture",
    num: "01",
    label: "Architecture",
    blurb: "Three composable pallets",
    component: Architecture,
  },
  {
    id: "collectives",
    num: "02",
    label: "Collectives",
    blurb: "Who can propose, vote, and oversee",
    component: Collectives,
  },
  {
    id: "tracks",
    num: "03",
    label: "Tracks",
    blurb: "Triumvirate · Review",
    component: Tracks,
  },
  {
    id: "lifecycle",
    num: "04",
    label: "Proposal Lifecycle",
    blurb: "Submit → Approve → Review → Enact",
    component: Lifecycle,
  },
  {
    id: "curve",
    num: "05",
    label: "Adjustment Curve",
    blurb: "Net votes → dispatch delay",
    component: CurvePlayground,
  },
  {
    id: "simulator",
    num: "06",
    label: "Referendum Simulator",
    blurb: "Live proposal walkthrough",
    component: Simulator,
  },
  {
    id: "track-configurator",
    num: "07",
    label: "Track Configurator",
    blurb: "Shape a track and watch behavior",
    component: TrackConfigurator,
  },
  {
    id: "composability",
    num: "08",
    label: "Composability",
    blurb: "Reuse for new use cases",
    component: Composability,
  },
  {
    id: "config",
    num: "09",
    label: "Configuration Reference",
    blurb: "Every knob and what it does",
    component: ConfigReference,
  },
];

type Theme = "light" | "dark";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem("gov-theme");
  return stored === "dark" ? "dark" : "light";
}

export default function App() {
  const [active, setActive] = useState(SECTIONS[0].id);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const section = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0];
  const Active = section.component;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("gov-theme", theme);
  }, [theme]);

  return (
    <div className="flex min-h-full bg-[var(--color-bg)]">
      <aside className="sticky top-0 flex h-screen w-72 shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-panel)]">
        <div className="border-b border-[var(--color-border)] px-5 py-5">
          <div className="text-[11px] uppercase tracking-[0.15em] text-[var(--color-text-dim)]">
            Subtensor
          </div>
          <div className="mt-1 text-[18px] font-medium leading-tight text-[var(--color-text)]">
            Governance v2
          </div>
          <div className="mt-1 text-[12px] text-[var(--color-text-muted)]">
            Architecture walkthrough
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-3">
          {SECTIONS.map((s) => {
            const isActive = s.id === active;
            return (
              <button
                key={s.id}
                onClick={() => setActive(s.id)}
                className={`block w-full cursor-pointer border-l-2 px-5 py-3 text-left transition-colors ${
                  isActive
                    ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10"
                    : "border-transparent hover:bg-[var(--color-panel-2)]"
                }`}
              >
                <div className="flex items-baseline gap-2">
                  <span
                    className={`font-[family-name:var(--font-mono)] text-[11px] ${
                      isActive
                        ? "text-[var(--color-accent)]"
                        : "text-[var(--color-text-dim)]"
                    }`}
                  >
                    {s.num}
                  </span>
                  <span
                    className={`text-[13px] font-medium ${
                      isActive ? "text-[var(--color-text)]" : "text-[var(--color-text-muted)]"
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
                <div className="ml-7 text-[11px] text-[var(--color-text-dim)]">
                  {s.blurb}
                </div>
              </button>
            );
          })}
        </nav>
        <div className="border-t border-[var(--color-border)] px-5 py-3 text-[11px] text-[var(--color-text-dim)]">
          pallet-multi-collective · pallet-referenda · pallet-signed-voting
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg)]/95 px-8 py-5 backdrop-blur">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <span className="font-[family-name:var(--font-mono)] text-[12px] text-[var(--color-text-dim)]">
                {section.num}
              </span>
              <h1 className="m-0 text-[22px] font-medium tracking-tight text-[var(--color-text)]">
                {section.label}
              </h1>
              <span className="text-[13px] text-[var(--color-text-muted)]">
                · {section.blurb}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel)] text-[14px] text-[var(--color-text-muted)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
            >
              {theme === "light" ? <MoonIcon /> : <SunIcon />}
            </button>
          </div>
        </header>
        <div className="px-8 py-8">
          <Active />
        </div>
      </main>
    </div>
  );
}

function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      role="presentation"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      role="presentation"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}
