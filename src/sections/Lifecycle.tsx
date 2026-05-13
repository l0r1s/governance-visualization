import { useState } from "react";
import { Panel, Pill } from "../ui/Panel";

interface Step {
  num: number;
  pallet: "multi-collective" | "referenda" | "signed-voting" | "scheduler" | "runtime";
  actor: string;
  call: string;
  storage: string;
  hooks: string;
  detail: string;
}

const STEPS: Step[] = [
  {
    num: 1,
    pallet: "referenda",
    actor: "Proposer (∈ CollectiveId::Proposers)",
    call: "Referenda::submit(0, call)",
    storage: "ReferendumInfoFor[i] = Ongoing { track: 0, tally: 0/0/3, ... }",
    hooks: "SignedVoting::on_poll_created snapshots VoterSet[i] = Triumvirate members (3)",
    detail:
      "Track 0 is PassOrFail. The decision_strategy is snapshotted into ReferendumInfo. An alarm is armed at submitted + decision_period (= 7 days from now). The proposer's slot count and global queue count are incremented.",
  },
  {
    num: 2,
    pallet: "signed-voting",
    actor: "Triumvirate member",
    call: "SignedVoting::vote(i, aye)",
    storage: "VotingFor[acct, i] = true; TallyOf[i].approval += 1",
    hooks: "Polls::on_tally_updated → Referenda arms an alarm at now + 1",
    detail:
      "Each member can vote at most once per poll. Eligibility checked via binary_search on the frozen VoterSet snapshot. Tally updates are deferred: the producer arms an alarm and lets advance_referendum re-evaluate without re-entering the voting pallet.",
  },
  {
    num: 3,
    pallet: "referenda",
    actor: "Scheduler alarm",
    call: "Referenda::advance_referendum(i)",
    storage: "approval = 2/3 ≥ approve_threshold → state transition",
    hooks: "SignedVoting::on_poll_completed enqueues VotingFor cleanup",
    detail:
      "Track 0's on_approval = Review { track: 1 }. The pallet files a new referendum on track 1 with the same inner call. The original referendum concludes as Delegated(now). The Proposer's quota slot is released here so a chain of approvals doesn't lock them out.",
  },
  {
    num: 4,
    pallet: "referenda",
    actor: "Referenda (delegated submit)",
    call: "Referenda::do_submit_review(i' on track 1, call)",
    storage: "ReferendumInfoFor[i'] = Ongoing { track: 1, proposal: Review, ... }",
    hooks: "Scheduler::schedule(task_name(i'), call) at submitted + initial_delay (= 24h)",
    detail:
      "The inner call is scheduled as a wrapper Pallet::enact(i', call) — not the call directly. This makes dispatch and the Enacted status transition atomic. SignedVoting::on_poll_created snapshots VoterSet[i'] = Economic ∪ Building (deduped).",
  },
  {
    num: 5,
    pallet: "signed-voting",
    actor: "Collective members (Economic + Building)",
    call: "SignedVoting::vote(i', aye | nay)",
    storage: "TallyOf[i'] updated; pushed back to Referenda",
    hooks: "advance_referendum reschedules enact target via do_adjust_delay",
    detail:
      "Each vote shifts the scheduled dispatch. Net approval pulls it earlier (toward 0). Net rejection pushes it later (toward max_delay). When approval ≥ fast_track_threshold → FastTracked (next block). When rejection ≥ cancel_threshold → Cancelled.",
  },
  {
    num: 6,
    pallet: "scheduler",
    actor: "Scheduler",
    call: "Pallet::enact(i', call)",
    storage: "ReferendumInfoFor[i'] = Enacted(now)",
    hooks: "Inner call dispatched with root origin",
    detail:
      "The wrapper marks the referendum as enacted in the same call that runs the inner code. If a stale wrapper fires after a cancel, enact() no-ops on terminal-no-dispatch statuses. If dispatch fails, the referendum still transitions to Enacted — the proposal is not retried.",
  },
];

export function Lifecycle() {
  const [step, setStep] = useState(1);
  const current = STEPS[step - 1];

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        Walk through a full proposal lifecycle — from a Proposer's{" "}
        <code>submit</code> on track 0, through Triumvirate approval, the
        handoff to track 1, collective oversight on the Review track, and
        final dispatch. Each step shows the call, the state change, and the
        hooks fired.
      </p>

      <Panel
        title="Lifecycle"
        hint={`step ${step} of ${STEPS.length}`}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-6 gap-2">
            {STEPS.map((s) => (
              <button
                key={s.num}
                onClick={() => setStep(s.num)}
                className={`cursor-pointer rounded-md border px-3 py-3 text-left transition-colors ${
                  s.num === step
                    ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10"
                    : s.num < step
                      ? "border-[var(--color-border-2)] bg-[var(--color-panel-2)]"
                      : "border-[var(--color-border)] bg-[var(--color-panel-2)] opacity-60"
                }`}
              >
                <div className="font-[family-name:var(--font-mono)] text-[11px] text-[var(--color-text-dim)]">
                  #{s.num.toString().padStart(2, "0")}
                </div>
                <div className="mt-1 text-[12px] leading-tight text-[var(--color-text)]">
                  {pillFor(s.pallet)}
                </div>
                <div className="mt-1 text-[11px] leading-tight text-[var(--color-text-muted)]">
                  {shortLabel(s)}
                </div>
              </button>
            ))}
          </div>

          <div className="flex justify-between">
            <button
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="cursor-pointer rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] px-3 py-1.5 text-[12.5px] text-[var(--color-text)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Previous
            </button>
            <button
              disabled={step === STEPS.length}
              onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
              className="cursor-pointer rounded-md border border-[var(--color-accent)] bg-[var(--color-accent)]/10 px-3 py-1.5 text-[12.5px] text-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next →
            </button>
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                  Actor
                </div>
                <div className="mt-1 text-[14px] text-[var(--color-text)]">
                  {current.actor}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                  Call
                </div>
                <div className="mt-1 rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-2 font-[family-name:var(--font-mono)] text-[12.5px] text-[var(--color-text)]">
                  {current.call}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                  Detail
                </div>
                <div className="mt-1 text-[13px] leading-relaxed text-[var(--color-text-muted)]">
                  {current.detail}
                </div>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                  Storage delta
                </div>
                <div className="mt-1 rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-2 font-[family-name:var(--font-mono)] text-[12px] text-[var(--color-text-muted)]">
                  {current.storage}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                  Hooks fired
                </div>
                <div className="mt-1 rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-2 font-[family-name:var(--font-mono)] text-[12px] text-[var(--color-text-muted)]">
                  {current.hooks}
                </div>
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Cross-pallet flow">
        <FlowDiagram active={step} />
      </Panel>
    </div>
  );
}

function pillFor(p: Step["pallet"]) {
  const map: Record<Step["pallet"], { tone: "accent" | "info" | "success" | "warn" | "default"; label: string }> = {
    "multi-collective": { tone: "accent", label: "multi-collective" },
    referenda: { tone: "info", label: "referenda" },
    "signed-voting": { tone: "success", label: "signed-voting" },
    scheduler: { tone: "warn", label: "scheduler" },
    runtime: { tone: "default", label: "runtime" },
  };
  const v = map[p];
  return <Pill tone={v.tone}>{v.label}</Pill>;
}

function shortLabel(s: Step): string {
  const m = s.call.match(/::(\w+)/);
  return m ? m[1] : s.call;
}

function FlowDiagram({ active }: { active: number }) {
  const lanes = [
    { y: 60, label: "Proposer", color: "var(--color-accent)" },
    { y: 110, label: "Triumvirate", color: "var(--color-info)" },
    { y: 160, label: "Collectives", color: "var(--color-accent-2)" },
    { y: 210, label: "Scheduler", color: "var(--color-warn)" },
  ];
  return (
    <svg viewBox="0 0 900 260" className="w-full">
      {/* Lane backgrounds */}
      {lanes.map((l, i) => (
        <g key={l.label}>
          <line
            x1={120}
            y1={l.y}
            x2={880}
            y2={l.y}
            stroke="var(--color-border)"
            strokeDasharray={i === 0 ? undefined : "2 4"}
          />
          <text
            x={110}
            y={l.y + 4}
            textAnchor="end"
            fontSize="11"
            fontFamily="var(--font-mono)"
            fill="var(--color-text-muted)"
          >
            {l.label}
          </text>
        </g>
      ))}

      {/* Event markers */}
      <Event
        x={170}
        y={60}
        label="submit"
        active={active >= 1}
        current={active === 1}
        color="var(--color-accent)"
      />
      <Event
        x={290}
        y={110}
        label="vote × 3"
        active={active >= 2}
        current={active === 2}
        color="var(--color-info)"
      />
      <Event
        x={400}
        y={110}
        label="advance → Delegated"
        active={active >= 3}
        current={active === 3}
        color="var(--color-info)"
      />
      <Event
        x={520}
        y={210}
        label="schedule enact(i')"
        active={active >= 4}
        current={active === 4}
        color="var(--color-warn)"
      />
      <Event
        x={640}
        y={160}
        label="vote × N (Economic ∪ Building)"
        active={active >= 5}
        current={active === 5}
        color="var(--color-accent-2)"
      />
      <Event
        x={830}
        y={210}
        label="enact() → Enacted"
        active={active >= 6}
        current={active === 6}
        color="var(--color-warn)"
      />

      {/* Connector arrows between events */}
      <Connector x1={170} y1={60} x2={290} y2={110} active={active >= 2} />
      <Connector x1={290} y1={110} x2={400} y2={110} active={active >= 3} />
      <Connector x1={400} y1={110} x2={520} y2={210} active={active >= 4} />
      <Connector x1={520} y1={210} x2={640} y2={160} active={active >= 5} />
      <Connector x1={640} y1={160} x2={830} y2={210} active={active >= 6} />
    </svg>
  );
}

function Event({
  x,
  y,
  label,
  active,
  current,
  color,
}: {
  x: number;
  y: number;
  label: string;
  active: boolean;
  current: boolean;
  color: string;
}) {
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r={current ? 7 : 5}
        fill={active ? color : "var(--color-panel-2)"}
        stroke={color}
        strokeWidth={current ? 2.5 : 1.5}
      />
      <text
        x={x}
        y={y - 12}
        textAnchor="middle"
        fontSize="10.5"
        fontFamily="var(--font-mono)"
        fill={active ? "var(--color-text)" : "var(--color-text-dim)"}
      >
        {label}
      </text>
    </g>
  );
}

function Connector({
  x1,
  y1,
  x2,
  y2,
  active,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  active: boolean;
}) {
  return (
    <line
      x1={x1 + 6}
      y1={y1}
      x2={x2 - 6}
      y2={y2}
      stroke={active ? "var(--color-text-muted)" : "var(--color-border)"}
      strokeWidth={1.2}
      strokeDasharray={active ? undefined : "3 3"}
    />
  );
}
