import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";

interface UseCase {
  id: string;
  name: string;
  problem: string;
  solution: string;
  newPieces: { kind: "collective" | "track"; label: string; detail: string }[];
  reusedPieces: string[];
  diff: string;
}

const USE_CASES: UseCase[] = [
  {
    id: "emergency",
    name: "Emergency override",
    problem:
      "A live exploit. The 7-day Triumvirate window + 24h Review delay is too slow.",
    solution:
      "Add a third track and a smaller, faster body. PassOrFail with a 1h decision period and Execute on approval (no Review handoff). authorize_proposal restricts the inner call to a whitelisted set (e.g. pause_subnet).",
    newPieces: [
      {
        kind: "collective",
        label: "Emergency",
        detail:
          "5 members, curated, no rotation. Constituted by Root from incident-response on-call.",
      },
      {
        kind: "track",
        label: "track 2 = emergency",
        detail:
          "PassOrFail, decision_period: 1h, approve: 4/5, on_approval: Execute. authorize_proposal whitelists the inner call.",
      },
    ],
    reusedPieces: [
      "pallet-multi-collective stores the Emergency collective",
      "pallet-referenda runs the state machine",
      "pallet-signed-voting tallies votes",
      "Proposers can still file emergency proposals",
    ],
    diff: `// runtime/src/governance/collectives.rs
+ Collective {
+   id: CollectiveId::Emergency,
+   info: CollectiveInfo {
+     name: pad_name(b"emergency"),
+     min_members: 5,
+     max_members: Some(5),
+     term_duration: None,
+   },
+ },

// runtime/src/governance/tracks.rs
+ RefTrack {
+   id: 2u8,
+   info: RefTrackInfo {
+     name: pad_name(b"emergency"),
+     proposer_set: Some(MemberSet::Single(CollectiveId::Proposers)),
+     voter_set:    MemberSet::Single(CollectiveId::Emergency),
+     voting_scheme: VotingScheme::Signed,
+     decision_strategy: DecisionStrategy::PassOrFail {
+       decision_period:   1 * HOURS,
+       approve_threshold: Perbill::from_rational(4u32, 5u32),
+       reject_threshold:  Perbill::from_rational(4u32, 5u32),
+       on_approval:       ApprovalAction::Execute,   // no review
+     },
+   },
+ },`,
  },
  {
    id: "treasury",
    name: "Treasury spends",
    problem:
      "Frequent, low-stakes spends shouldn't block on a 7-day Triumvirate window.",
    solution:
      "Add a track that's directly submittable by anyone (Economic ∪ Building), with Adjustable decisions so small spends flow quickly but get scrutiny if contested. authorize_proposal limits calls to the treasury pallet.",
    newPieces: [
      {
        kind: "track",
        label: "track 2 = treasury",
        detail:
          "Adjustable, voter_set: Economic ∪ Building, fast_track 60%, cancel 50%, initial_delay 4h.",
      },
    ],
    reusedPieces: [
      "All three pallets reused as-is",
      "Economic + Building already exist as collectives",
      "Adjustment curve shared across all Adjustable tracks",
    ],
    diff: `+ RefTrack {
+   id: 2u8,
+   info: RefTrackInfo {
+     name: pad_name(b"treasury"),
+     proposer_set: Some(MemberSet::Union(vec![
+       CollectiveId::Economic, CollectiveId::Building,
+     ])),
+     voter_set: MemberSet::Union(vec![
+       CollectiveId::Economic, CollectiveId::Building,
+     ]),
+     voting_scheme: VotingScheme::Signed,
+     decision_strategy: DecisionStrategy::Adjustable {
+       initial_delay:        4 * HOURS,
+       max_delay:             1 * DAYS,
+       fast_track_threshold: Perbill::from_percent(60),
+       cancel_threshold:     Perbill::from_percent(50),
+     },
+   },
+ },

+ fn authorize_proposal(t: &TrackInfo<..>, call: &RuntimeCall) -> bool {
+   if t.name == pad_name(b"treasury") {
+     matches!(call, RuntimeCall::Treasury(_))
+   } else { true }
+ }`,
  },
  {
    id: "parameters",
    name: "Parameter changes",
    problem:
      "Tuning DTAO emission or staking parameters needs faster cycles than full runtime upgrades but more deliberation than emergency.",
    solution:
      "PassOrFail on a single collective with a short decision_period, Execute on approval. authorize_proposal whitelists Subtensor::set_* calls.",
    newPieces: [
      {
        kind: "track",
        label: "track 2 = parameters",
        detail:
          "PassOrFail, decision_period: 2 days, approve/reject: 51%, on_approval: Execute.",
      },
    ],
    reusedPieces: [
      "Reuses Economic + Building",
      "Reuses signed-voting backend",
      "Track config snapshotted at submit, so a live referendum survives a runtime upgrade",
    ],
    diff: `+ RefTrack {
+   id: 2u8,
+   info: RefTrackInfo {
+     name: pad_name(b"parameters"),
+     proposer_set: Some(MemberSet::Union(vec![
+       CollectiveId::Economic, CollectiveId::Building,
+     ])),
+     voter_set: MemberSet::Union(vec![
+       CollectiveId::Economic, CollectiveId::Building,
+     ]),
+     voting_scheme: VotingScheme::Signed,
+     decision_strategy: DecisionStrategy::PassOrFail {
+       decision_period:   2 * DAYS,
+       approve_threshold: Perbill::from_percent(51),
+       reject_threshold:  Perbill::from_percent(51),
+       on_approval:       ApprovalAction::Execute,
+     },
+   },
+ },`,
  },
  {
    id: "ranked",
    name: "Ranked / weighted voting",
    problem:
      "signed-voting gives each member one equal vote. Some bodies want stake-weighted or quadratic tallies.",
    solution:
      "Implement a new voting backend implementing the same Polls trait. Add a new VotingScheme variant; tag the appropriate track. Referenda dispatches tally updates to whichever backend's Scheme matches.",
    newPieces: [
      {
        kind: "track",
        label: "VotingScheme::Ranked",
        detail:
          "New variant. signed-voting's Scheme config rejects mismatched polls; the new pallet picks them up.",
      },
    ],
    reusedPieces: [
      "pallet-multi-collective unchanged",
      "pallet-referenda unchanged — Scheme is opaque to it",
      "Both backends can coexist; per-track tagging routes votes",
    ],
    diff: `// runtime
- pub enum VotingScheme { Signed }
+ pub enum VotingScheme { Signed, Ranked }

+ impl pallet_ranked_voting::Config for Runtime {
+   type Scheme = ConstScheme<VotingScheme::Ranked>;
+   type Polls  = Referenda;
+   ...
+ }

// Referenda fires hooks on both backends:
- type OnPollCreated   = SignedVoting;
- type OnPollCompleted = SignedVoting;
+ type OnPollCreated   = (SignedVoting, RankedVoting);
+ type OnPollCompleted = (SignedVoting, RankedVoting);`,
  },
];

export function Composability() {
  const [activeId, setActiveId] = useState(USE_CASES[0].id);
  const active = USE_CASES.find((u) => u.id === activeId) ?? USE_CASES[0];

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        Because the three pallets compose over narrow traits, extending
        governance is mostly an additive operation in{" "}
        <code>runtime/src/governance/</code>. Pick a use case to see exactly
        what you'd add and what you'd reuse.
      </p>

      <Tabs value={activeId} onValueChange={setActiveId}>
        <TabsList className="grid w-full grid-cols-4">
          {USE_CASES.map((u) => (
            <TabsTrigger key={u.id} value={u.id}>
              {u.name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-[14px] font-semibold">
              {active.name}
            </CardTitle>
            <CardDescription>{active.problem}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <SectionLabel>Solution</SectionLabel>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {active.solution}
              </p>
            </div>
            <div>
              <SectionLabel>What you add</SectionLabel>
              <div className="mt-2 space-y-2">
                {active.newPieces.map((p, i) => (
                  <div
                    key={i}
                    className="rounded-md border border-primary/30 bg-primary/5 p-2.5"
                  >
                    <div className="flex items-baseline gap-2">
                      <Badge variant="accent">{p.kind}</Badge>
                      <code className="bg-transparent p-0 font-mono text-[12.5px] text-foreground">
                        {p.label}
                      </code>
                    </div>
                    <div className="mt-1 text-[12px] text-muted-foreground">
                      {p.detail}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <SectionLabel>What you reuse</SectionLabel>
              <ul className="m-0 mt-2 space-y-1 pl-0">
                {active.reusedPieces.map((r, i) => (
                  <li
                    key={i}
                    className="list-none text-[12.5px] text-muted-foreground"
                  >
                    · {r}
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
              Diff against current runtime
            </CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-[11.5px] leading-relaxed text-foreground">
{active.diff}
            </pre>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            What stays fixed across every extension
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-3">
            <ReuseCard
              tone="accent"
              name="multi-collective"
              note="Add new collectives by extending the CollectiveId enum and CollectivesInfo impl. No pallet code change."
            />
            <ReuseCard
              tone="info"
              name="referenda"
              note="Add new tracks by extending the TracksInfo impl. integrity_test catches misconfigured strategies at boot."
            />
            <ReuseCard
              tone="success"
              name="signed-voting"
              note="Tag tracks with a different VotingScheme and plug in a sibling backend. No changes to the existing pallet."
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
      {children}
    </div>
  );
}

function ReuseCard({
  tone,
  name,
  note,
}: {
  tone: "accent" | "info" | "success";
  name: string;
  note: string;
}) {
  return (
    <div className="rounded-md border bg-muted/40 p-3">
      <Badge variant={tone}>{name}</Badge>
      <p className="m-0 mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
        {note}
      </p>
    </div>
  );
}
