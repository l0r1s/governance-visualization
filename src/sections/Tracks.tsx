import { useState } from "react";
import { TRACKS, BLOCK_TIME_S, type TrackInfo } from "../data/governance";
import { formatBlocks } from "../lib/curves";
import { KV, Panel, Pill } from "../ui/Panel";

export function Tracks() {
  const [selected, setSelected] = useState<TrackInfo>(TRACKS[0]);

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        A track is the unit of policy in <code>pallet-referenda</code>. It
        declares: who can submit, who can vote, the voting scheme, and the
        decision strategy. The runtime defines exactly two tracks today —{" "}
        <strong>Triumvirate (track 0)</strong> for approval and{" "}
        <strong>Review (track 1)</strong> for collective oversight. Track 0
        hands approved proposals to track 1 via{" "}
        <code>ApprovalAction::Review</code>.
      </p>

      <div className="grid grid-cols-2 gap-3">
        {TRACKS.map((t) => (
          <button
            key={t.id}
            onClick={() => setSelected(t)}
            className={`cursor-pointer rounded-lg border bg-[var(--color-panel)] p-5 text-left transition-colors ${
              selected.id === t.id
                ? "border-[var(--color-accent)] shadow-[0_0_0_1px_var(--color-accent)]"
                : "border-[var(--color-border)] hover:border-[var(--color-border-2)]"
            }`}
          >
            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-2">
                <span className="font-[family-name:var(--font-mono)] text-[11px] text-[var(--color-text-dim)]">
                  Track {t.id}
                </span>
                <code className="bg-transparent p-0 text-[14px] text-[var(--color-text)]">
                  {t.name}
                </code>
              </div>
              <Pill
                tone={t.decisionStrategy.kind === "PassOrFail" ? "info" : "warn"}
              >
                {t.decisionStrategy.kind}
              </Pill>
            </div>
            <div className="mt-3 text-[12.5px] text-[var(--color-text-muted)]">
              {t.description}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Pill tone={t.proposerSet ? "success" : "danger"}>
                {t.proposerSet ? "directly submittable" : "no direct submit"}
              </Pill>
              <Pill>
                voter:{" "}
                {t.voterSet.kind === "Single"
                  ? t.voterSet.collective
                  : t.voterSet.collectives.join("∪")}
              </Pill>
            </div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-6">
        <Panel title={`track ${selected.id} (${selected.name}) · config`}>
          <div className="space-y-2">
            <KV
              k="proposer_set"
              v={
                selected.proposerSet
                  ? `Single(${selected.proposerSet.collective})`
                  : "None"
              }
            />
            <KV
              k="voter_set"
              v={
                selected.voterSet.kind === "Single"
                  ? `Single(${selected.voterSet.collective})`
                  : `Union(${selected.voterSet.collectives.join(", ")})`
              }
            />
            <KV k="voting_scheme" v={selected.votingScheme} />
            <KV k="decision_strategy" v={selected.decisionStrategy.kind} />
            {selected.decisionStrategy.kind === "PassOrFail" ? (
              <>
                <KV
                  k="decision_period"
                  v={formatBlocks(
                    selected.decisionStrategy.decisionPeriodBlocks,
                    BLOCK_TIME_S,
                  )}
                />
                <KV
                  k="approve_threshold"
                  v={`${(selected.decisionStrategy.approveThreshold * 100).toFixed(0)}%`}
                />
                <KV
                  k="reject_threshold"
                  v={`${(selected.decisionStrategy.rejectThreshold * 100).toFixed(0)}%`}
                />
                <KV
                  k="on_approval"
                  v={
                    selected.decisionStrategy.onApproval.type === "Execute"
                      ? "Execute (this index)"
                      : `Review { track: ${selected.decisionStrategy.onApproval.track} }`
                  }
                />
              </>
            ) : (
              <>
                <KV
                  k="initial_delay"
                  v={formatBlocks(
                    selected.decisionStrategy.initialDelayBlocks,
                    BLOCK_TIME_S,
                  )}
                />
                <KV
                  k="max_delay"
                  v={formatBlocks(
                    selected.decisionStrategy.maxDelayBlocks,
                    BLOCK_TIME_S,
                  )}
                />
                <KV
                  k="fast_track_threshold"
                  v={`${(selected.decisionStrategy.fastTrackThreshold * 100).toFixed(0)}%`}
                />
                <KV
                  k="cancel_threshold"
                  v={`${(selected.decisionStrategy.cancelThreshold * 100).toFixed(0)}%`}
                />
              </>
            )}
          </div>
        </Panel>

        <Panel title="State machine">
          <StateMachine track={selected} />
        </Panel>
      </div>

      <Panel
        title="Why review (track 1) has proposer_set: None"
        hint="load-bearing invariant"
      >
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-3 text-[13px] text-[var(--color-text)]">
            <p className="m-0">
              <code>proposer_set: None</code> on track 1 makes it{" "}
              <strong>unreachable from outside</strong>. The only way to file a
              referendum on track 1 is via track 0's{" "}
              <code>ApprovalAction::Review &#123; track: 1 &#125;</code>{" "}
              handoff fired when the Triumvirate approves.
            </p>
            <p className="m-0">
              If track 1 were directly submittable, a proposer could schedule a
              root call to auto-dispatch at{" "}
              <code>now + initial_delay</code> and{" "}
              <strong>bypass Triumvirate approval entirely</strong>. The unit
              test <code>track_1_review_is_not_directly_submittable</code>{" "}
              guards this property.
            </p>
          </div>
          <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3 font-[family-name:var(--font-mono)] text-[12px] leading-relaxed">
            <div className="text-[var(--color-text-dim)]">
              // runtime/src/governance/tracks.rs
            </div>
            <div>RefTrack &#123;</div>
            <div className="ml-2">id: <span className="text-[var(--color-info)]">1u8</span>,</div>
            <div className="ml-2">info: RefTrackInfo &#123;</div>
            <div className="ml-4">name: pad_name(b"review"),</div>
            <div className="ml-4 text-[var(--color-accent)]">
              proposer_set: None,
            </div>
            <div className="ml-4">voter_set: MemberSet::Union([</div>
            <div className="ml-6">CollectiveId::Economic,</div>
            <div className="ml-6">CollectiveId::Building,</div>
            <div className="ml-4">]),</div>
            <div className="ml-4">decision_strategy: Adjustable &#123; .. &#125;,</div>
            <div className="ml-2">&#125;,</div>
            <div>&#125;</div>
          </div>
        </div>
      </Panel>
    </div>
  );
}

function StateMachine({ track }: { track: TrackInfo }) {
  if (track.decisionStrategy.kind === "PassOrFail") {
    return (
      <svg viewBox="0 0 600 280" className="w-full">
        <NodeBox x={250} y={20} label="submit" tone="accent" />
        <NodeBox x={250} y={100} label="Ongoing" tone="info" />
        <NodeBox x={20} y={200} label="Rejected" tone="danger" />
        <NodeBox x={170} y={200} label="Expired" tone="warn" />
        <NodeBox x={330} y={200} label="Delegated" tone="success" w={120} />
        <NodeBox x={480} y={200} label="Killed" tone="default" />

        <Edge from={[310, 50]} to={[310, 100]} />
        <Edge from={[290, 130]} to={[60, 200]} label="2/3 reject" />
        <Edge from={[300, 130]} to={[210, 200]} label="deadline" />
        <Edge from={[330, 130]} to={[390, 200]} label="2/3 approve → track 1" />
        <Edge from={[350, 130]} to={[520, 200]} label="kill" />

        <text
          x={300}
          y={260}
          textAnchor="middle"
          fontSize="11"
          fill="var(--color-text-muted)"
          fontFamily="var(--font-mono)"
        >
          On approval, the inner call is reborn as a fresh Ongoing referendum on track 1.
        </text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 600 280" className="w-full">
      <NodeBox x={250} y={20} label="submit" tone="accent" />
      <NodeBox x={250} y={100} label="Ongoing" tone="info" sub="enact scheduled @ submitted + initial_delay" w={180} />
      <NodeBox x={20} y={200} label="Cancelled" tone="danger" />
      <NodeBox x={170} y={200} label="FastTracked" tone="success" w={120} />
      <NodeBox x={330} y={200} label="Enacted" tone="success" />
      <NodeBox x={460} y={200} label="Killed" tone="default" />

      <Edge from={[330, 50]} to={[330, 100]} />
      <Edge from={[290, 130]} to={[60, 200]} label="net rej ≥ cancel_threshold" />
      <Edge from={[320, 130]} to={[210, 200]} label="net app ≥ fast_track_threshold" />
      <Edge from={[360, 130]} to={[370, 200]} label="enact fires (natural)" />
      <Edge from={[390, 130]} to={[500, 200]} label="kill" />

      <text
        x={300}
        y={260}
        textAnchor="middle"
        fontSize="11"
        fill="var(--color-text-muted)"
        fontFamily="var(--font-mono)"
      >
        Otherwise: reschedule enact (sooner on net approval, later on net rejection — up to max_delay).
      </text>
    </svg>
  );
}

function NodeBox({
  x,
  y,
  label,
  tone,
  w = 100,
  sub,
}: {
  x: number;
  y: number;
  label: string;
  tone: "accent" | "info" | "danger" | "warn" | "success" | "default";
  w?: number;
  sub?: string;
}) {
  const colors: Record<string, string> = {
    accent: "var(--color-accent)",
    info: "var(--color-info)",
    danger: "var(--color-danger)",
    warn: "var(--color-warn)",
    success: "var(--color-accent-2)",
    default: "var(--color-text-dim)",
  };
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={50}
        rx={6}
        fill="var(--color-panel-2)"
        stroke={colors[tone]}
        strokeWidth={1.5}
      />
      <text
        x={x + w / 2}
        y={y + 22}
        textAnchor="middle"
        fontSize="13"
        fontFamily="var(--font-mono)"
        fill={colors[tone]}
      >
        {label}
      </text>
      {sub && (
        <text
          x={x + w / 2}
          y={y + 40}
          textAnchor="middle"
          fontSize="9.5"
          fill="var(--color-text-dim)"
        >
          {sub}
        </text>
      )}
    </g>
  );
}

function Edge({
  from,
  to,
  label,
}: {
  from: [number, number];
  to: [number, number];
  label?: string;
}) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  return (
    <g>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="var(--color-text-dim)"
        strokeWidth={1}
      />
      {label && (
        <text
          x={(x1 + x2) / 2}
          y={(y1 + y2) / 2 - 4}
          textAnchor="middle"
          fontSize="10"
          fill="var(--color-text-muted)"
          fontFamily="var(--font-mono)"
        >
          {label}
        </text>
      )}
    </g>
  );
}
