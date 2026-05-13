import { useState } from "react";
import "@xyflow/react/dist/style.css";
import {
  Boxes,
  Layers,
  ListTree,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Route,
  TrendingUp,
  Users,
  Workflow,
} from "lucide-react";
import { Architecture } from "@/components/sections/architecture";
import { Collectives } from "@/components/sections/collectives";
import { Tracks } from "@/components/sections/tracks";
import { Lifecycle } from "@/components/sections/lifecycle";
import { CurvePlayground } from "@/components/sections/curve-playground";
import { Simulator } from "@/components/sections/simulator";
import { Composability } from "@/components/sections/composability";
import { ConfigReference } from "@/components/sections/config-reference";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface SectionDef {
  id: string;
  num: string;
  label: string;
  blurb: string;
  icon: typeof Boxes;
  component: () => React.ReactElement;
}

const SECTIONS: SectionDef[] = [
  {
    id: "architecture",
    num: "01",
    label: "Architecture",
    blurb: "Three composable pallets",
    icon: Boxes,
    component: Architecture,
  },
  {
    id: "collectives",
    num: "02",
    label: "Collectives",
    blurb: "Who can propose, vote, and oversee",
    icon: Users,
    component: Collectives,
  },
  {
    id: "tracks",
    num: "03",
    label: "Tracks",
    blurb: "Triumvirate · Review",
    icon: Route,
    component: Tracks,
  },
  {
    id: "lifecycle",
    num: "04",
    label: "Proposal Lifecycle",
    blurb: "Submit → Approve → Review → Enact",
    icon: Workflow,
    component: Lifecycle,
  },
  {
    id: "curve",
    num: "05",
    label: "Adjustment Curve",
    blurb: "Net votes → dispatch delay",
    icon: TrendingUp,
    component: CurvePlayground,
  },
  {
    id: "simulator",
    num: "06",
    label: "Referendum Simulator",
    blurb: "Live proposal walkthrough",
    icon: PlayCircle,
    component: Simulator,
  },
  {
    id: "composability",
    num: "07",
    label: "Composability",
    blurb: "Reuse for new use cases",
    icon: Layers,
    component: Composability,
  },
  {
    id: "config",
    num: "08",
    label: "Configuration Reference",
    blurb: "Every knob and what it does",
    icon: ListTree,
    component: ConfigReference,
  },
];

export default function App() {
  const [active, setActive] = useState(SECTIONS[0].id);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const section = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0];
  const Active = section.component;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-full bg-background">
        <aside
          className={cn(
            "sticky top-0 flex h-screen shrink-0 flex-col border-r bg-card transition-[width] duration-150",
            sidebarOpen ? "w-72" : "w-14",
          )}
        >
          <div
            className={cn(
              "flex items-center gap-2 py-4",
              sidebarOpen ? "justify-between px-5" : "justify-center px-2",
            )}
          >
            {sidebarOpen && (
              <div className="min-w-0">
                <div className="text-[11px] font-medium uppercase tracking-[0.15em] text-muted-foreground">
                  Subtensor
                </div>
                <div className="mt-0.5 text-[17px] font-semibold leading-tight text-foreground">
                  Governance
                </div>
              </div>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  onClick={() => setSidebarOpen((s) => !s)}
                  aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
                >
                  {sidebarOpen ? (
                    <PanelLeftClose className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              {!sidebarOpen && (
                <TooltipContent side="right">Expand sidebar</TooltipContent>
              )}
            </Tooltip>
          </div>
          <Separator />
          <nav className="flex-1 overflow-y-auto py-2">
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              const isActive = s.id === active;
              const button = (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActive(s.id)}
                  className={cn(
                    "group flex w-full items-center gap-3 border-l-2 text-left transition-colors",
                    sidebarOpen
                      ? "items-start px-5 py-2.5"
                      : "justify-center px-0 py-2.5",
                    isActive
                      ? "border-primary bg-primary/10"
                      : "border-transparent hover:bg-accent/50",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      sidebarOpen && "mt-0.5",
                      isActive ? "text-primary" : "text-muted-foreground",
                    )}
                  />
                  {sidebarOpen && (
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span
                          className={cn(
                            "font-mono text-[10px]",
                            isActive ? "text-primary" : "text-muted-foreground",
                          )}
                        >
                          {s.num}
                        </span>
                        <span
                          className={cn(
                            "truncate text-[13px] font-medium",
                            isActive ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {s.label}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground/80">
                        {s.blurb}
                      </div>
                    </div>
                  )}
                </button>
              );
              if (!sidebarOpen) {
                return (
                  <Tooltip key={s.id}>
                    <TooltipTrigger asChild>{button}</TooltipTrigger>
                    <TooltipContent side="right" className="font-mono">
                      <span className="text-muted-foreground">{s.num}</span>{" "}
                      {s.label}
                    </TooltipContent>
                  </Tooltip>
                );
              }
              return button;
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-10 border-b bg-background/95 px-8 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[11px] text-muted-foreground">
                  {section.num}
                </span>
                <h1 className="m-0 text-[20px] font-semibold tracking-tight text-foreground">
                  {section.label}
                </h1>
                <span className="text-[13px] text-muted-foreground">
                  · {section.blurb}
                </span>
              </div>
              <ThemeToggle />
            </div>
          </header>
          <div className="px-8 py-8">
            <Active />
          </div>
        </main>
      </div>
    </TooltipProvider>
  );
}
