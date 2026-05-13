import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import {
  CONFIG_KNOBS,
  type ConfigKnob,
  type Pallet,
} from "@/data/governance";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const PALLETS: {
  id: Pallet;
  name: string;
  blurb: string;
  itemNoun?: string;
  groups?: { label: string; appliesWhen?: string }[];
}[] = [
  {
    id: "multi-collective",
    name: "pallet-multi-collective",
    blurb: "Membership storage. Pallet-level config + per-collective config.",
    itemNoun: "Per-collective (CollectiveInfo)",
  },
  {
    id: "referenda",
    name: "pallet-referenda",
    blurb: "Referendum state machine. Pallet-level config + per-track config.",
    itemNoun: "Per-track (TrackInfo)",
    groups: [
      { label: "Common to all strategies" },
      { label: "PassOrFail-specific", appliesWhen: "PassOrFail strategy" },
      { label: "Adjustable-specific", appliesWhen: "Adjustable strategy" },
    ],
  },
  {
    id: "signed-voting",
    name: "pallet-signed-voting",
    blurb: "Per-account voting backend. Pallet-level config only.",
  },
];

export function ConfigReference() {
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    if (!filter.trim()) return CONFIG_KNOBS;
    const q = filter.toLowerCase();
    return CONFIG_KNOBS.filter((k) =>
      [k.name, k.effect, k.failureMode ?? "", k.current, k.appliesWhen ?? "", k.type]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [filter]);

  const palletCount = (p: Pallet) =>
    filtered.filter((k) => k.pallet === p).length;
  const total = filtered.length;

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        Every governance knob in the runtime, what it does, and how the
        system fails if it's misconfigured. Grouped by pallet, then split
        between <strong className="text-foreground">pallet-level</strong> wiring (the{" "}
        <code>impl Config for Runtime</code> block) and{" "}
        <strong className="text-foreground">per-item</strong> values declared
        in <code>CollectivesInfo</code> / <code>TracksInfo</code>.
      </p>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
              Filter
            </CardTitle>
            <Badge variant="outline">
              {total} / {CONFIG_KNOBS.length}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Filter by name, effect, failure mode…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue={PALLETS[0].id}>
        <TabsList className="grid w-full grid-cols-1 md:grid-cols-3 h-auto">
          {PALLETS.map((p) => (
            <TabsTrigger key={p.id} value={p.id} className="flex flex-col gap-0.5 px-2 py-2 h-auto">
              <span className="font-mono text-[11px] md:text-[10px] lg:text-[11px] whitespace-normal text-center leading-snug">{p.name}</span>
              <span className="font-mono text-[9px] text-muted-foreground whitespace-nowrap">
                {palletCount(p.id)} knob{palletCount(p.id) === 1 ? "" : "s"}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>

        {PALLETS.map((pallet) => {
          const palletKnobs = filtered.filter(
            (k) => k.pallet === pallet.id && k.scope === "pallet",
          );
          const itemKnobs = filtered.filter(
            (k) => k.pallet === pallet.id && k.scope === "item",
          );
          return (
            <TabsContent key={pallet.id} value={pallet.id} className="mt-4 space-y-6">
              <p className="text-[13px] text-muted-foreground">{pallet.blurb}</p>

              <KnobsCard
                title="Pallet-level config"
                description={
                  <>
                    Set on the runtime in{" "}
                    <code>impl pallet_{pallet.id.replace("-", "_")}::Config</code>
                  </>
                }
                knobs={palletKnobs}
                emptyText="No matches in pallet-level config."
              />

              {pallet.itemNoun && itemKnobs.length > 0 && (
                <ItemKnobsCard
                  title={pallet.itemNoun}
                  knobs={itemKnobs}
                  groups={pallet.groups}
                />
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            Snapshotting
          </CardTitle>
          <CardDescription>Why this matters when changing config</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-6 text-[13px]">
          <div className="space-y-3 text-foreground">
            <div className="flex items-center gap-2">
              <Badge variant="success">snapshotted</Badge>
              <span className="text-muted-foreground">
                Captured into <code>ReferendumInfo</code> at submit time
              </span>
            </div>
            <ul className="m-0 space-y-1 pl-4 text-muted-foreground">
              <li>Track id and decision_strategy (entire enum value)</li>
              <li>Preimage hash of the proposal</li>
              <li>Submitter account</li>
            </ul>
            <p className="m-0 text-[12px] text-muted-foreground/80">
              A runtime upgrade that flips thresholds or swaps the strategy
              only affects new submissions. Live referenda resolve under
              their original rules.
            </p>
          </div>
          <div className="space-y-3 text-foreground">
            <div className="flex items-center gap-2">
              <Badge variant="warn">runtime-global</Badge>
              <span className="text-muted-foreground">
                Reshapes all live referenda on next evaluation
              </span>
            </div>
            <ul className="m-0 space-y-1 pl-4 text-muted-foreground">
              <li>
                <code>Config::AdjustmentCurve</code> — swap reshapes every
                live Adjustable referendum
              </li>
              <li>
                Voter-set membership rotates; but the snapshot at poll
                creation freezes the active poll's denominator
              </li>
              <li>Compile-time bounds: MaxMembers, MaxQueued, …</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            Integrity tests
          </CardTitle>
          <CardDescription>
            Misconfigured runtime panics at boot rather than shipping broken
            governance
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-md border bg-muted/40 p-3">
              <Badge variant="accent">pallet-multi-collective</Badge>
              <ul className="m-0 mt-2 space-y-1 pl-3 text-[12px] text-foreground">
                <li>· min_members &gt; MaxMembers → panic</li>
                <li>· max_members &gt; MaxMembers → panic</li>
                <li>· min_members &gt; max_members → panic</li>
                <li>· term_duration: Some(0) → panic (use None)</li>
              </ul>
            </div>
            <div className="rounded-md border bg-muted/40 p-3">
              <Badge variant="info">pallet-referenda</Badge>
              <ul className="m-0 mt-2 space-y-1 pl-3 text-[12px] text-foreground">
                <li>· Duplicate track ids → panic</li>
                <li>
                  · ApprovalAction::Review references unknown or
                  non-Adjustable track → panic
                </li>
                <li>· PassOrFail: any zero threshold or period → panic</li>
                <li>
                  · Adjustable: zero initial_delay / fast_track / cancel →
                  panic
                </li>
                <li>· Adjustable: max_delay &lt; initial_delay → panic</li>
                <li>· Adjustable: fast_track + cancel ≤ 100% → panic</li>
              </ul>
            </div>
          </div>
          <p className="mt-3 text-[12.5px] text-muted-foreground">
            Plus two compile-time{" "}
            <code>const _: () = &#123; assert!(…) &#125;;</code> guards in{" "}
            <code>governance/mod.rs</code>:{" "}
            <code>MaxVoterSetSize ≥ widest union</code> and{" "}
            <code>MaxPendingCleanup ≥ MaxQueued</code>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function KnobsCard({
  title,
  description,
  knobs,
  emptyText,
}: {
  title: string;
  description?: React.ReactNode;
  knobs: ConfigKnob[];
  emptyText: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-baseline justify-between">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            {title}
          </CardTitle>
          <Badge variant="outline">{knobs.length}</Badge>
        </div>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {knobs.length === 0 ? (
          <div className="text-[12.5px] text-muted-foreground">{emptyText}</div>
        ) : (
          <KnobsTable knobs={knobs} />
        )}
      </CardContent>
    </Card>
  );
}

function ItemKnobsCard({
  title,
  knobs,
  groups,
}: {
  title: string;
  knobs: ConfigKnob[];
  groups?: { label: string; appliesWhen?: string }[];
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-baseline justify-between">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            {title}
          </CardTitle>
          <Badge variant="outline">{knobs.length}</Badge>
        </div>
        <CardDescription>
          Declared in the runtime's per-item info struct
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {groups ? (
          groups.map((g) => {
            const groupKnobs = knobs.filter((k) =>
              g.appliesWhen
                ? k.appliesWhen === g.appliesWhen
                : !k.appliesWhen,
            );
            if (groupKnobs.length === 0) return null;
            return (
              <div key={g.label}>
                <div className="mb-2 flex items-baseline gap-2">
                  <span className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                    {g.label}
                  </span>
                  {g.appliesWhen && (
                    <Badge variant="outline">{g.appliesWhen}</Badge>
                  )}
                </div>
                <KnobsTable knobs={groupKnobs} />
              </div>
            );
          })
        ) : (
          <KnobsTable knobs={knobs} />
        )}
      </CardContent>
    </Card>
  );
}

function KnobsTable({ knobs }: { knobs: ConfigKnob[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[12.5px]">
        <thead className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="pb-2 pr-3">Knob</th>
            <th className="pb-2 pr-3">Type</th>
            <th className="pb-2 pr-3">Current</th>
            <th className="pb-2 pr-3">Effect</th>
            <th className="pb-2 pr-3">Failure mode</th>
          </tr>
        </thead>
        <tbody className="text-foreground">
          {knobs.map((k) => (
            <tr key={`${k.pallet}-${k.scope}-${k.name}`} className="border-t align-top">
              <td className="py-2 pr-3">
                <code className="bg-transparent p-0 font-mono text-[11.5px]">
                  {k.name}
                </code>
              </td>
              <td className="py-2 pr-3 text-muted-foreground">{k.type}</td>
              <td className="py-2 pr-3 font-mono text-[11px]">{k.current}</td>
              <td className="py-2 pr-3 text-muted-foreground">{k.effect}</td>
              <td className="py-2 pr-3 text-muted-foreground">
                {k.failureMode ?? <span className="text-muted-foreground/50">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
