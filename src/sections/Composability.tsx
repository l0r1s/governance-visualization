import { useState } from "react";
import { Panel, Pill } from "../ui/Panel";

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
      "Add a third track and a smaller, faster body. PassOrFail with a 1h decision period and Execute on approval (no Review handoff). Restrict the call filter to a known set (e.g. `pause_subnet`).",
    newPieces: [
      {
        kind: "collective",
        label: "Emergency",
        detail: "5 members, curated, no rotation. Constituted by Root from incident-response on-call.",
      },
      {
        kind: "track",
        label: "track 2 = emergency",
        detail:
          "PassOrFail, decision_period: 1h, approve: 4/5, on_approval: Execute. authorize_proposal restricts the inner call to a whitelisted set.",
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
+       on_approval:       ApprovalAction::Execute,  // no review
+     },
+   },
+ },`,
  },
  {
    id: "treasury",
    name: "Treasury spends",
    problem:
      "Frequent, low-stakes spends shouldn't block on a 7-day Triumvirate window or require root-equivalent approval.",
    solution:
      "Add a track that's directly submittable by anyone, with Adjustable decisions on a wider voter set so small spends flow through quickly but get more scrutiny if contested. authorize_proposal limits calls to the treasury pallet.",
    newPieces: [
      {
        kind: "track",
        label: "track 2 = treasury",
        detail:
          "Adjustable, voter_set: Economic ∪ Building, fast_track 60%, cancel 50%, initial_delay 4h. authorize_proposal restricts to Treasury::propose_spend.",
      },
    ],
    reusedPieces: [
      "All three pallets reused as-is",
      "Economic and Building already exist as collectives",
      "No new CollectiveId needed",
      "Adjustment curve shared across all Adjustable tracks",
    ],
    diff: `// runtime/src/governance/tracks.rs
+ RefTrack {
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

// Implement TracksInfo::authorize_proposal
+ fn authorize_proposal(track_info: &TrackInfo<..>, call: &RuntimeCall) -> bool {
+   if track_info.name == pad_name(b"treasury") {
+     matches!(call, RuntimeCall::Treasury(_))
+   } else { true }
+ }`,
  },
  {
    id: "parameters",
    name: "Parameter changes",
    problem:
      "Tuning DTAO emission curves or staking parameters needs faster cycles than full runtime upgrades but more deliberation than emergency.",
    solution:
      "PassOrFail track on a single collective (e.g. an enlarged Economic body), short decision_period, Execute on approval. Track is restricted via authorize_proposal to parameter-setting calls.",
    newPieces: [
      {
        kind: "track",
        label: "track 2 = parameters",
        detail:
          "PassOrFail, decision_period: 2 days, approve/reject: 51%, on_approval: Execute. authorize_proposal whitelists Subtensor::set_* calls.",
      },
    ],
    reusedPieces: [
      "Reuses Economic + Building collectives",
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
      "Implement a new voting backend (e.g. pallet-ranked-voting) that implements the same Polls trait. Add a new VotingScheme variant; tag the appropriate track with it. Referenda dispatches tally updates to whichever backend's Scheme matches.",
    newPieces: [
      {
        kind: "track",
        label: "VotingScheme::Ranked",
        detail:
          "New variant on the runtime's VotingScheme enum. signed-voting's `Scheme` config rejects mismatched polls; the new pallet picks them up.",
      },
    ],
    reusedPieces: [
      "pallet-multi-collective unchanged",
      "pallet-referenda unchanged — Scheme is opaque to it",
      "Both backends can coexist; per-track tagging routes votes to the right one",
    ],
    diff: `// runtime
- pub enum VotingScheme { Signed }
+ pub enum VotingScheme { Signed, Ranked }

// new pallet wired in parallel
+ impl pallet_ranked_voting::Config for Runtime {
+   type Scheme = ConstScheme<VotingScheme::Ranked>;
+   type Polls  = Referenda;
+   ...
+ }

// Referenda fires hooks on both pallets:
- type OnPollCreated   = SignedVoting;
- type OnPollCompleted = SignedVoting;
+ type OnPollCreated   = (SignedVoting, RankedVoting);
+ type OnPollCompleted = (SignedVoting, RankedVoting);`,
  },
];

export function Composability() {
  const [active, setActive] = useState(USE_CASES[0]);

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        Because the three pallets compose over narrow traits — and the runtime
        owns the wiring — extending governance for new use cases is mostly an
        additive operation in <code>runtime/src/governance/</code>. Pick a use
        case to see exactly what you'd add and what you'd reuse.
      </p>

      <div className="grid grid-cols-4 gap-3">
        {USE_CASES.map((u) => (
          <button
            key={u.id}
            onClick={() => setActive(u)}
            className={`cursor-pointer rounded-lg border bg-[var(--color-panel)] p-4 text-left transition-colors ${
              active.id === u.id
                ? "border-[var(--color-accent)] shadow-[0_0_0_1px_var(--color-accent)]"
                : "border-[var(--color-border)] hover:border-[var(--color-border-2)]"
            }`}
          >
            <div className="text-[13px] text-[var(--color-text)]">{u.name}</div>
            <div className="mt-2 text-[11.5px] leading-snug text-[var(--color-text-muted)]">
              {u.problem}
            </div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-6">
        <Panel title={`${active.name} · approach`}>
          <div className="space-y-4">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                Problem
              </div>
              <div className="mt-1 text-[13px] text-[var(--color-text)]">
                {active.problem}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                Solution
              </div>
              <div className="mt-1 text-[13px] leading-relaxed text-[var(--color-text-muted)]">
                {active.solution}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                What you add
              </div>
              <div className="mt-1 space-y-2">
                {active.newPieces.map((p, i) => (
                  <div
                    key={i}
                    className="rounded-md border border-[var(--color-accent)]/40 bg-[var(--color-accent)]/5 p-2"
                  >
                    <div className="flex items-baseline gap-2">
                      <Pill tone="accent">{p.kind}</Pill>
                      <code className="bg-transparent p-0 text-[12.5px] text-[var(--color-text)]">
                        {p.label}
                      </code>
                    </div>
                    <div className="mt-1 text-[12px] text-[var(--color-text-muted)]">
                      {p.detail}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                What you reuse
              </div>
              <ul className="mt-1 m-0 space-y-1 pl-0">
                {active.reusedPieces.map((r, i) => (
                  <li
                    key={i}
                    className="list-none text-[12.5px] text-[var(--color-text-muted)]"
                  >
                    · {r}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>

        <Panel title="Diff against current runtime">
          <pre className="overflow-x-auto rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3 font-[family-name:var(--font-mono)] text-[11.5px] leading-relaxed text-[var(--color-text)]">
{active.diff}
          </pre>
        </Panel>
      </div>

      <Panel title="What stays fixed across every extension">
        <div className="grid grid-cols-3 gap-4 text-[13px]">
          <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
            <Pill tone="info">multi-collective</Pill>
            <div className="mt-2 text-[12.5px] text-[var(--color-text-muted)]">
              Add new collectives by extending the <code>CollectiveId</code>{" "}
              enum and <code>CollectivesInfo</code> impl. No pallet code
              change.
            </div>
          </div>
          <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
            <Pill tone="info">referenda</Pill>
            <div className="mt-2 text-[12.5px] text-[var(--color-text-muted)]">
              Add new tracks by extending the <code>TracksInfo</code> impl.{" "}
              <code>integrity_test</code> catches misconfigured strategies
              at boot.
            </div>
          </div>
          <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
            <Pill tone="info">signed-voting</Pill>
            <div className="mt-2 text-[12.5px] text-[var(--color-text-muted)]">
              Tag tracks with a different <code>VotingScheme</code> and plug
              in a sibling backend (ranked, stake-weighted, …). No changes
              to the existing pallet.
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
