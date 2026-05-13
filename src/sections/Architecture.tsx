import { useState } from "react";
import { Panel, Pill } from "../ui/Panel";

interface PalletInfo {
  id: string;
  name: string;
  role: string;
  responsibilities: string[];
  storage: string[];
  extrinsics: string[];
  configurables: string[];
  notes: string;
}

const PALLETS: Record<string, PalletInfo> = {
  "multi-collective": {
    id: "multi-collective",
    name: "pallet-multi-collective",
    role: "Membership storage for one or more named collectives",
    responsibilities: [
      "Stores members of every CollectiveId in a sorted BoundedVec",
      "Fires OnMembersChanged + OnNewTerm hooks for downstream pallets",
      "Drives rotations at term boundaries (curated collectives use term_duration: None)",
    ],
    storage: ["Members<id> → BoundedVec<AccountId>", "LastTermBlock<id> → BlockNumber"],
    extrinsics: ["add_member", "remove_member", "swap_member", "set_members", "force_rotate"],
    configurables: [
      "CollectiveId enum (runtime)",
      "CollectivesInfo impl (per-collective name, bounds, term)",
      "Origins for each mutating call",
      "OnNewTerm: rotation strategy (e.g. top-N validators)",
    ],
    notes:
      "Pure membership pallet. It does not know what collectives are voting on. Voting, proposing, and tallying happen elsewhere.",
  },
  referenda: {
    id: "referenda",
    name: "pallet-referenda",
    role: "Track-based referendum state machine",
    responsibilities: [
      "Stores ReferendumInfo (status, tally, decision_strategy snapshot)",
      "Drives the lifecycle via scheduler alarms (advance_referendum)",
      "Schedules and dispatches the inner call atomically via enact()",
      "Routes ApprovalAction::Review handoff from PassOrFail → Adjustable",
    ],
    storage: [
      "ReferendumCount → u32",
      "ReferendumInfoFor<index> → ReferendumInfoOf",
      "QueueCount, ActivePerProposer<account> → u32",
    ],
    extrinsics: ["submit", "kill (KillOrigin)", "advance_referendum (root)", "enact (root)"],
    configurables: [
      "Tracks (runtime impl of TracksInfo)",
      "AdjustmentCurve (shape of net-vote → delay mapping)",
      "MaxQueued · MaxActivePerProposer",
      "KillOrigin",
      "OnPollCreated/OnPollCompleted (voting backend hooks)",
    ],
    notes:
      "Track config is snapshotted into ReferendumInfo at submit time, so live referenda resolve under the rules they started with. Voter-set membership stays dynamic.",
  },
  "signed-voting": {
    id: "signed-voting",
    name: "pallet-signed-voting",
    role: "Per-account voting backend",
    responsibilities: [
      "Snapshots the voter set at poll creation (frozen denominator)",
      "Verifies eligibility via binary_search on the sorted snapshot",
      "Pushes tally updates back to the producer through Polls trait",
      "Lazy VotingFor cleanup via on_idle chunks",
    ],
    storage: [
      "VoterSetOf<index> → BoundedVec",
      "TallyOf<index> → SignedVoteTally",
      "VotingFor<account, index> → bool",
      "PendingCleanup → BoundedVec",
    ],
    extrinsics: ["vote(poll, aye)", "remove_vote(poll)"],
    configurables: [
      "Polls (the producer, e.g. Referenda)",
      "Scheme (which VotingScheme tag this backend handles)",
      "MaxVoterSetSize · MaxPendingCleanup · CleanupChunkSize",
    ],
    notes:
      "Producer-agnostic. The producer asks for the voter set; this pallet asks the producer if a poll is still ongoing. They communicate over Polls + OnPollCreated/OnPollCompleted.",
  },
};

export function Architecture() {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        Three pallets compose to form the governance system. They share nothing
        but well-defined traits — you can swap any of them for an alternative
        implementation. The runtime ({" "}
        <code>runtime/src/governance/</code> ) wires them together with concrete
        collectives, tracks, and an adjustment curve.
      </p>

      <div className="relative grid grid-cols-3 gap-6">
        <PalletCard
          color="var(--color-accent)"
          info={PALLETS["multi-collective"]}
          onClick={() => setSelected("multi-collective")}
          selected={selected === "multi-collective"}
        />
        <PalletCard
          color="var(--color-info)"
          info={PALLETS["referenda"]}
          onClick={() => setSelected("referenda")}
          selected={selected === "referenda"}
        />
        <PalletCard
          color="var(--color-accent-2)"
          info={PALLETS["signed-voting"]}
          onClick={() => setSelected("signed-voting")}
          selected={selected === "signed-voting"}
        />
      </div>

      <DataFlowDiagram selected={selected} setSelected={setSelected} />

      {selected && (
        <Panel
          title={PALLETS[selected].name}
          hint="click a pallet above to switch"
        >
          <PalletDetail info={PALLETS[selected]} />
        </Panel>
      )}

      {!selected && (
        <Panel title="Runtime wiring">
          <div className="space-y-4 font-[family-name:var(--font-mono)] text-[12.5px] leading-relaxed text-[var(--color-text-muted)]">
            <div>
              <span className="text-[var(--color-text-dim)]">// runtime/src/governance/mod.rs</span>
              <br />
              <span className="text-[var(--color-accent)]">impl</span>{" "}
              pallet_multi_collective::Config <span className="text-[var(--color-accent)]">for</span> Runtime{" "}
              <span className="text-[var(--color-text-dim)]">&#123;</span>
              <br />
              <span className="ml-4">type CollectiveId = CollectiveId; <span className="text-[var(--color-text-dim)]">// 5 variants</span></span>
              <br />
              <span className="ml-4">type Collectives = Collectives; <span className="text-[var(--color-text-dim)]">// CollectivesInfo impl</span></span>
              <br />
              <span className="ml-4">type OnNewTerm = TermManagement; <span className="text-[var(--color-text-dim)]">// rotates Economic/Building</span></span>
              <br />
              <span className="ml-4">type MaxMembers = ConstU32&lt;64&gt;;</span>
              <br />
              <span className="text-[var(--color-text-dim)]">&#125;</span>
            </div>
            <div>
              <span className="text-[var(--color-accent)]">impl</span>{" "}
              pallet_referenda::Config <span className="text-[var(--color-accent)]">for</span> Runtime{" "}
              <span className="text-[var(--color-text-dim)]">&#123;</span>
              <br />
              <span className="ml-4">type Tracks = tracks::Tracks; <span className="text-[var(--color-text-dim)]">// 2 tracks: Triumvirate, Review</span></span>
              <br />
              <span className="ml-4">type AdjustmentCurve = LinearAdjustmentCurve;</span>
              <br />
              <span className="ml-4">type OnPollCreated = SignedVoting; type OnPollCompleted = SignedVoting;</span>
              <br />
              <span className="text-[var(--color-text-dim)]">&#125;</span>
            </div>
            <div>
              <span className="text-[var(--color-accent)]">impl</span>{" "}
              pallet_signed_voting::Config <span className="text-[var(--color-accent)]">for</span> Runtime{" "}
              <span className="text-[var(--color-text-dim)]">&#123;</span>
              <br />
              <span className="ml-4">type Scheme = VotingScheme::Signed;</span>
              <br />
              <span className="ml-4">type Polls = Referenda; <span className="text-[var(--color-text-dim)]">// producer</span></span>
              <br />
              <span className="text-[var(--color-text-dim)]">&#125;</span>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}

function PalletCard({
  info,
  color,
  selected,
  onClick,
}: {
  info: PalletInfo;
  color: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`group cursor-pointer rounded-lg border bg-[var(--color-panel)] p-5 text-left transition-all ${
        selected
          ? "border-[var(--color-accent)] shadow-[0_0_0_1px_var(--color-accent)]"
          : "border-[var(--color-border)] hover:border-[var(--color-border-2)]"
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-block h-2 w-2 rounded-full"
          style={{ background: color }}
        />
        <code className="bg-transparent p-0 text-[12.5px] text-[var(--color-text)]">
          {info.name}
        </code>
      </div>
      <div className="mt-3 text-[13px] text-[var(--color-text)]">{info.role}</div>
      <div className="mt-3 text-[11.5px] uppercase tracking-wide text-[var(--color-text-dim)]">
        Owns
      </div>
      <ul className="mt-1 space-y-1 text-[12.5px] text-[var(--color-text-muted)]">
        {info.responsibilities.slice(0, 2).map((r) => (
          <li key={r} className="leading-snug">
            · {r}
          </li>
        ))}
      </ul>
    </button>
  );
}

function PalletDetail({ info }: { info: PalletInfo }) {
  return (
    <div className="grid grid-cols-2 gap-6">
      <div>
        <h4 className="m-0 mb-2 text-[12px] uppercase tracking-wide text-[var(--color-text-dim)]">
          Responsibilities
        </h4>
        <ul className="m-0 space-y-1 pl-0 text-[13px] text-[var(--color-text)]">
          {info.responsibilities.map((r) => (
            <li key={r} className="list-none leading-snug">
              · {r}
            </li>
          ))}
        </ul>
        <h4 className="m-0 mb-2 mt-5 text-[12px] uppercase tracking-wide text-[var(--color-text-dim)]">
          Extrinsics
        </h4>
        <div className="flex flex-wrap gap-2">
          {info.extrinsics.map((x) => (
            <code key={x}>{x}</code>
          ))}
        </div>
      </div>
      <div>
        <h4 className="m-0 mb-2 text-[12px] uppercase tracking-wide text-[var(--color-text-dim)]">
          Storage
        </h4>
        <div className="space-y-1">
          {info.storage.map((s) => (
            <div key={s} className="font-[family-name:var(--font-mono)] text-[12px] text-[var(--color-text-muted)]">
              {s}
            </div>
          ))}
        </div>
        <h4 className="m-0 mb-2 mt-5 text-[12px] uppercase tracking-wide text-[var(--color-text-dim)]">
          Configurable
        </h4>
        <ul className="m-0 space-y-1 pl-0 text-[13px] text-[var(--color-text-muted)]">
          {info.configurables.map((c) => (
            <li key={c} className="list-none leading-snug">
              · {c}
            </li>
          ))}
        </ul>
      </div>
      <div className="col-span-2 rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] px-3 py-2 text-[12.5px] text-[var(--color-text-muted)]">
        <Pill tone="accent" className="mr-2">
          note
        </Pill>
        {info.notes}
      </div>
    </div>
  );
}

function DataFlowDiagram({
  selected,
  setSelected,
}: {
  selected: string | null;
  setSelected: (s: string) => void;
}) {
  return (
    <Panel title="Data flow between pallets" hint="hover an edge to see what flows">
      <svg viewBox="0 0 720 240" className="w-full">
        <defs>
          <marker
            id="arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="var(--color-text-muted)" />
          </marker>
          <marker
            id="arrow-accent"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="var(--color-accent)" />
          </marker>
        </defs>

        {/* Boxes */}
        <Box
          x={20}
          y={90}
          w={170}
          h={60}
          label="pallet-multi-collective"
          sub="Members of each CollectiveId"
          highlight={selected === "multi-collective"}
          onClick={() => setSelected("multi-collective")}
        />
        <Box
          x={275}
          y={20}
          w={170}
          h={60}
          label="runtime/governance"
          sub="Tracks · Collectives · Curve"
          highlight={false}
          onClick={() => {}}
          dashed
        />
        <Box
          x={275}
          y={160}
          w={170}
          h={60}
          label="pallet-referenda"
          sub="Lifecycle + scheduler"
          highlight={selected === "referenda"}
          onClick={() => setSelected("referenda")}
        />
        <Box
          x={530}
          y={90}
          w={170}
          h={60}
          label="pallet-signed-voting"
          sub="Per-account vote backend"
          highlight={selected === "signed-voting"}
          onClick={() => setSelected("signed-voting")}
        />

        {/* Arrows */}
        <Arrow
          from={[190, 120]}
          to={[275, 190]}
          label="CollectiveInspect::members_of"
        />
        <Arrow from={[360, 80]} to={[360, 160]} label="TracksInfo impl" />
        <Arrow
          from={[445, 190]}
          to={[530, 120]}
          label="OnPollCreated / OnPollCompleted"
        />
        <Arrow
          from={[530, 130]}
          to={[445, 200]}
          label="Polls::on_tally_updated"
          reverse
        />
      </svg>
      <p className="mt-3 text-[12.5px] text-[var(--color-text-muted)]">
        Multi-collective is read-only from the perspective of the rest of the
        system: it stores members, others ask who's in. Referenda owns the
        state machine; signed-voting owns the per-account vote ledger.
        They communicate through narrow traits.
      </p>
    </Panel>
  );
}

function Box({
  x,
  y,
  w,
  h,
  label,
  sub,
  highlight,
  onClick,
  dashed,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  sub: string;
  highlight: boolean;
  onClick: () => void;
  dashed?: boolean;
}) {
  return (
    <g style={{ cursor: dashed ? "default" : "pointer" }} onClick={onClick}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={6}
        fill="var(--color-panel-2)"
        stroke={highlight ? "var(--color-accent)" : "var(--color-border-2)"}
        strokeWidth={highlight ? 2 : 1}
        strokeDasharray={dashed ? "4 4" : undefined}
      />
      <text
        x={x + w / 2}
        y={y + 24}
        textAnchor="middle"
        fill="var(--color-text)"
        fontSize="13"
        fontFamily="var(--font-mono)"
      >
        {label}
      </text>
      <text
        x={x + w / 2}
        y={y + 42}
        textAnchor="middle"
        fill="var(--color-text-muted)"
        fontSize="11"
      >
        {sub}
      </text>
    </g>
  );
}

function Arrow({
  from,
  to,
  label,
  reverse,
}: {
  from: [number, number];
  to: [number, number];
  label: string;
  reverse?: boolean;
}) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return (
    <g>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="var(--color-text-dim)"
        strokeWidth={1.5}
        markerEnd={reverse ? undefined : "url(#arrow)"}
        markerStart={reverse ? "url(#arrow)" : undefined}
      />
      <text
        x={mx}
        y={my - 4}
        textAnchor="middle"
        fontSize="10.5"
        fill="var(--color-text-muted)"
        fontFamily="var(--font-mono)"
      >
        {label}
      </text>
    </g>
  );
}
