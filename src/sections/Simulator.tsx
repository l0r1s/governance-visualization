import { useEffect, useMemo, useRef, useState } from "react";
import { BLOCK_TIME_S, DAYS, HOURS } from "../data/governance";
import { computeDelay, formatBlocks } from "../lib/curves";
import { KV, Panel } from "../ui/Panel";

type Vote = "aye" | "nay" | null;

type Phase = "submitted" | "triumvirate" | "delegated" | "review" | "enacted" | "rejected" | "cancelled";

interface SimState {
  block: number;
  phase: Phase;
  triumvirateVotes: Vote[]; // length 3
  reviewVotes: Vote[]; // length 32 (Economic+Building)
  delegatedAt: number | null;
  reviewSubmittedAt: number | null;
  enactBlock: number | null;
  outcome: string | null;
}

const TRIUMVIRATE_PERIOD = 7 * DAYS;
const REVIEW_INITIAL = 24 * HOURS;
const REVIEW_MAX = 2 * DAYS;
const FAST_TRACK = 0.75;
const CANCEL = 0.51;

export function Simulator() {
  const [state, setState] = useState<SimState>(initial());
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(60); // blocks per second
  const lastTick = useRef<number>(0);

  // Advance the simulation
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const tick = (t: number) => {
      if (!lastTick.current) lastTick.current = t;
      const dt = (t - lastTick.current) / 1000;
      const advance = Math.floor(dt * speed);
      if (advance > 0) {
        lastTick.current = t;
        setState((s) => step(s, advance));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      lastTick.current = 0;
    };
  }, [running, speed]);

  // Stop running once we hit a terminal phase
  useEffect(() => {
    if (
      state.phase === "enacted" ||
      state.phase === "rejected" ||
      state.phase === "cancelled"
    )
      setRunning(false);
  }, [state.phase]);

  const reviewTally = useMemo(
    () =>
      computeReviewResult(state.reviewVotes, state.reviewSubmittedAt ?? state.block, state.block),
    [state.reviewVotes, state.reviewSubmittedAt, state.block],
  );

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        A live referendum on a fake chain. Toggle Triumvirate members and
        collective voters to cast aye/nay, then press <strong>Run</strong> to
        watch the proposal flow through the state machine. The block counter,
        scheduled enact time, and computed delay update in real time.
      </p>

      <div className="grid grid-cols-3 gap-6">
        <Panel title="Clock & controls">
          <div className="space-y-3">
            <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
              <KV k="block #" v={state.block.toLocaleString()} />
              <KV k="phase" v={phaseLabel(state.phase)} />
              {state.enactBlock !== null && (
                <KV
                  k="enact at"
                  v={`#${state.enactBlock.toLocaleString()} (${formatBlocks(Math.max(0, state.enactBlock - state.block), BLOCK_TIME_S)})`}
                />
              )}
              {state.outcome && (
                <div className="mt-2 text-[12.5px] text-[var(--color-accent)]">
                  → {state.outcome}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setRunning((r) => !r)}
                disabled={
                  state.phase === "enacted" ||
                  state.phase === "rejected" ||
                  state.phase === "cancelled"
                }
                className="flex-1 cursor-pointer rounded-md border border-[var(--color-accent)] bg-[var(--color-accent)]/10 px-3 py-2 text-[13px] text-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {running ? "❚❚ Pause" : "▶ Run"}
              </button>
              <button
                onClick={() => setState((s) => step(s, HOURS))}
                disabled={running}
                className="cursor-pointer rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] px-3 py-2 text-[13px] text-[var(--color-text)] disabled:opacity-40"
              >
                +1h
              </button>
              <button
                onClick={() => setState(initial())}
                className="cursor-pointer rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] px-3 py-2 text-[13px] text-[var(--color-text)]"
              >
                ↺ Reset
              </button>
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-[12px] text-[var(--color-text-muted)]">
                  Speed
                </span>
                <span className="font-[family-name:var(--font-mono)] text-[12px] text-[var(--color-text)]">
                  {speed} blk/s ≈ {(speed * BLOCK_TIME_S / 60).toFixed(1)} sim-min/s
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={600}
                step={10}
                value={speed}
                onChange={(e) => setSpeed(parseInt(e.target.value))}
                className="w-full"
                style={{ accentColor: "var(--color-accent)" }}
              />
            </div>
          </div>
        </Panel>

        <Panel title="Triumvirate (track 0)" hint="2-of-3 approve · 2-of-3 reject">
          <div className="space-y-3">
            <div className="flex gap-2">
              {state.triumvirateVotes.map((v, i) => (
                <Voter
                  key={i}
                  index={i}
                  vote={v}
                  label={`tv${i + 1}`}
                  disabled={state.phase !== "triumvirate"}
                  onCycle={() =>
                    setState((s) => {
                      const next = [...s.triumvirateVotes] as Vote[];
                      next[i] = cycle(next[i]);
                      return { ...s, triumvirateVotes: next };
                    })
                  }
                />
              ))}
            </div>
            <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
              <TallyRow
                ayes={count(state.triumvirateVotes, "aye")}
                nays={count(state.triumvirateVotes, "nay")}
                total={3}
                approveThreshold={2 / 3}
                rejectThreshold={2 / 3}
              />
              <KV
                k="deadline"
                v={`#${TRIUMVIRATE_PERIOD.toLocaleString()} (${formatBlocks(Math.max(0, TRIUMVIRATE_PERIOD - state.block), BLOCK_TIME_S)} remaining)`}
              />
            </div>
            <p className="text-[12px] text-[var(--color-text-muted)]">
              Approval ≥ 2/3 hands the call off to track 1 (Delegated). The
              referendum index here is terminal — the call continues on a
              fresh referendum.
            </p>
          </div>
        </Panel>

        <Panel
          title="Review (track 1)"
          hint={`Adjustable · ${(FAST_TRACK * 100).toFixed(0)}% fast-track · ${(CANCEL * 100).toFixed(0)}% cancel`}
        >
          {state.reviewSubmittedAt === null ? (
            <div className="text-[13px] text-[var(--color-text-muted)]">
              Waiting for Triumvirate approval. The Review track has{" "}
              <code>proposer_set: None</code> — the only way in is via the
              handoff.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-8 gap-1">
                {state.reviewVotes.map((v, i) => (
                  <MiniVoter
                    key={i}
                    vote={v}
                    label={i < 16 ? `E${i + 1}` : `B${i - 15}`}
                    disabled={state.phase !== "review"}
                    onCycle={() =>
                      setState((s) => {
                        const next = [...s.reviewVotes] as Vote[];
                        next[i] = cycle(next[i]);
                        return { ...s, reviewVotes: next };
                      })
                    }
                  />
                ))}
              </div>
              <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
                <TallyRow
                  ayes={reviewTally.ayes}
                  nays={reviewTally.nays}
                  total={32}
                  approveThreshold={FAST_TRACK}
                  rejectThreshold={CANCEL}
                />
                <KV
                  k="computed delay"
                  v={formatBlocks(reviewTally.delay.delayBlocks, BLOCK_TIME_S)}
                />
                <KV k="branch" v={reviewTally.delay.branch} />
              </div>
              <p className="text-[12px] text-[var(--color-text-muted)]">
                The wrapper <code>Pallet::enact(i, call)</code> is scheduled
                at <code>submitted + delay</code>. Each vote reschedules.
              </p>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Timeline">
        <Timeline state={state} reviewTally={reviewTally} />
      </Panel>

      <Panel title="Try these scenarios" hint="click to load">
        <div className="grid grid-cols-4 gap-3">
          <Scenario
            name="Happy path"
            note="3 ayes → 24h delay → enact"
            onClick={() =>
              setState({
                ...initial(),
                triumvirateVotes: ["aye", "aye", "aye"],
              })
            }
          />
          <Scenario
            name="Triumvirate rejection"
            note="2 nays → Rejected"
            onClick={() =>
              setState({
                ...initial(),
                triumvirateVotes: ["nay", "nay", "aye"],
              })
            }
          />
          <Scenario
            name="Fast-track"
            note="24 collective ayes → next block"
            onClick={() =>
              setState({
                ...initial(),
                triumvirateVotes: ["aye", "aye", "aye"],
                reviewVotes: Array(32)
                  .fill(null)
                  .map((_, i) => (i < 24 ? "aye" : null)),
              })
            }
          />
          <Scenario
            name="Cancel"
            note="17 collective nays → Cancelled"
            onClick={() =>
              setState({
                ...initial(),
                triumvirateVotes: ["aye", "aye", "aye"],
                reviewVotes: Array(32)
                  .fill(null)
                  .map((_, i) => (i < 17 ? "nay" : null)),
              })
            }
          />
        </div>
      </Panel>
    </div>
  );
}

function initial(): SimState {
  return {
    block: 0,
    phase: "triumvirate",
    triumvirateVotes: [null, null, null],
    reviewVotes: Array(32).fill(null),
    delegatedAt: null,
    reviewSubmittedAt: null,
    enactBlock: null,
    outcome: null,
  };
}

function cycle(v: Vote): Vote {
  if (v === null) return "aye";
  if (v === "aye") return "nay";
  return null;
}

function count(votes: Vote[], v: Vote): number {
  return votes.filter((x) => x === v).length;
}

function computeReviewResult(votes: Vote[], submittedAt: number, now: number) {
  const ayes = count(votes, "aye");
  const nays = count(votes, "nay");
  const delay = computeDelay({
    approvalCount: ayes,
    rejectionCount: nays,
    totalVoters: 32,
    initialDelayBlocks: REVIEW_INITIAL,
    maxDelayBlocks: REVIEW_MAX,
    fastTrackThreshold: FAST_TRACK,
    cancelThreshold: CANCEL,
    curve: "linear",
  });
  const elapsed = now - submittedAt;
  return { ayes, nays, delay, elapsed };
}

function step(s: SimState, dBlocks: number): SimState {
  let next = { ...s, block: s.block + dBlocks };

  if (next.phase === "triumvirate") {
    const ayes = count(next.triumvirateVotes, "aye");
    const nays = count(next.triumvirateVotes, "nay");
    // PassOrFail thresholds are 2/3 (rounded up against 3 voters → 2 votes).
    if (ayes >= 2) {
      next.phase = "delegated";
      next.delegatedAt = next.block;
      // Spawn review immediately in the same step (one-block latency in real life)
      next.phase = "review";
      next.reviewSubmittedAt = next.block;
      next.enactBlock = next.block + REVIEW_INITIAL;
    } else if (nays >= 2) {
      next.phase = "rejected";
      next.outcome = `Rejected at block #${next.block}`;
    } else if (next.block >= TRIUMVIRATE_PERIOD) {
      next.phase = "rejected";
      next.outcome = `Expired at block #${next.block} (no 2/3 in 7 days)`;
    }
  }

  if (next.phase === "review" && next.reviewSubmittedAt !== null) {
    const ayes = count(next.reviewVotes, "aye");
    const nays = count(next.reviewVotes, "nay");
    const ayesRatio = ayes / 32;
    const naysRatio = nays / 32;

    if (ayesRatio >= FAST_TRACK) {
      next.phase = "enacted";
      next.enactBlock = next.block;
      next.outcome = `FastTracked at block #${next.block}`;
      return next;
    }
    if (naysRatio >= CANCEL) {
      next.phase = "cancelled";
      next.outcome = `Cancelled at block #${next.block}`;
      return next;
    }
    const delay = computeDelay({
      approvalCount: ayes,
      rejectionCount: nays,
      totalVoters: 32,
      initialDelayBlocks: REVIEW_INITIAL,
      maxDelayBlocks: REVIEW_MAX,
      fastTrackThreshold: FAST_TRACK,
      cancelThreshold: CANCEL,
      curve: "linear",
    });
    const target = next.reviewSubmittedAt + delay.delayBlocks;
    next.enactBlock = target;
    if (next.block >= target) {
      next.phase = "enacted";
      next.outcome = `Enacted at block #${next.block}`;
    }
  }

  return next;
}

function phaseLabel(p: Phase): string {
  switch (p) {
    case "triumvirate":
      return "Ongoing · Triumvirate";
    case "delegated":
      return "Delegated";
    case "review":
      return "Ongoing · Review";
    case "enacted":
      return "Enacted";
    case "rejected":
      return "Rejected";
    case "cancelled":
      return "Cancelled";
    case "submitted":
      return "Submitted";
  }
}

function Voter({
  vote,
  label,
  disabled,
  onCycle,
}: {
  vote: Vote;
  label: string;
  disabled: boolean;
  index: number;
  onCycle: () => void;
}) {
  const colors = voteColor(vote);
  return (
    <button
      onClick={onCycle}
      disabled={disabled}
      className="flex flex-1 cursor-pointer flex-col items-center gap-1 rounded-md border px-2 py-3 transition-colors disabled:cursor-not-allowed"
      style={{ borderColor: colors.border, background: colors.bg }}
    >
      <span className="text-[18px]">{colors.glyph}</span>
      <code className="bg-transparent p-0 text-[11px]" style={{ color: colors.text }}>
        {label}
      </code>
    </button>
  );
}

function MiniVoter({
  vote,
  label,
  disabled,
  onCycle,
}: {
  vote: Vote;
  label: string;
  disabled: boolean;
  onCycle: () => void;
}) {
  const colors = voteColor(vote);
  return (
    <button
      onClick={onCycle}
      disabled={disabled}
      title={`${label}: click to cycle`}
      className="flex aspect-square cursor-pointer items-center justify-center rounded-sm border text-[10px] font-[family-name:var(--font-mono)] transition-colors disabled:cursor-not-allowed"
      style={{ borderColor: colors.border, background: colors.bg, color: colors.text }}
    >
      {label}
    </button>
  );
}

function voteColor(v: Vote): { border: string; bg: string; text: string; glyph: string } {
  if (v === "aye")
    return {
      border: "var(--color-accent-2)",
      bg: "color-mix(in srgb, var(--color-accent-2) 14%, transparent)",
      text: "var(--color-accent-2)",
      glyph: "✓",
    };
  if (v === "nay")
    return {
      border: "var(--color-danger)",
      bg: "color-mix(in srgb, var(--color-danger) 14%, transparent)",
      text: "var(--color-danger)",
      glyph: "✗",
    };
  return {
    border: "var(--color-border-2)",
    bg: "var(--color-panel-2)",
    text: "var(--color-text-muted)",
    glyph: "·",
  };
}

function TallyRow({
  ayes,
  nays,
  total,
  approveThreshold,
  rejectThreshold,
}: {
  ayes: number;
  nays: number;
  total: number;
  approveThreshold: number;
  rejectThreshold: number;
}) {
  const approveNeeded = Math.ceil(approveThreshold * total);
  const rejectNeeded = Math.ceil(rejectThreshold * total);
  return (
    <>
      <KV
        k="ayes"
        v={
          <span>
            <span style={{ color: "var(--color-accent-2)" }}>{ayes}</span>
            <span className="text-[var(--color-text-dim)]"> / {approveNeeded} needed</span>
          </span>
        }
      />
      <KV
        k="nays"
        v={
          <span>
            <span style={{ color: "var(--color-danger)" }}>{nays}</span>
            <span className="text-[var(--color-text-dim)]"> / {rejectNeeded} needed</span>
          </span>
        }
      />
      <div className="mt-2 flex h-2 overflow-hidden rounded bg-[var(--color-bg)]">
        <div
          className="h-full"
          style={{
            width: `${(ayes / total) * 100}%`,
            background: "var(--color-accent-2)",
          }}
        />
        <div
          className="h-full"
          style={{
            width: `${(nays / total) * 100}%`,
            background: "var(--color-danger)",
          }}
        />
      </div>
    </>
  );
}

function Scenario({
  name,
  note,
  onClick,
}: {
  name: string;
  note: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="cursor-pointer rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] px-3 py-3 text-left transition-colors hover:border-[var(--color-accent)]"
    >
      <div className="text-[13px] text-[var(--color-text)]">{name}</div>
      <div className="mt-1 text-[11.5px] text-[var(--color-text-muted)]">
        {note}
      </div>
    </button>
  );
}

function Timeline({
  state,
  reviewTally,
}: {
  state: SimState;
  reviewTally: ReturnType<typeof computeReviewResult>;
}) {
  const W = 900;
  const H = 90;
  // Show 9 days worth of blocks
  const total = 9 * DAYS;
  const xToPx = (b: number) => 30 + (b / total) * (W - 60);

  const segments = [
    {
      label: "triumvirate window",
      from: 0,
      to: state.delegatedAt ?? Math.min(state.block, TRIUMVIRATE_PERIOD),
      color: "var(--color-info)",
    },
  ];
  if (state.reviewSubmittedAt !== null) {
    segments.push({
      label: "review delay",
      from: state.reviewSubmittedAt,
      to: state.enactBlock ?? state.block,
      color: "var(--color-warn)",
    });
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      {/* Day ticks */}
      {Array.from({ length: 10 }, (_, i) => i).map((d) => (
        <g key={d}>
          <line
            x1={xToPx(d * DAYS)}
            y1={20}
            x2={xToPx(d * DAYS)}
            y2={H - 20}
            stroke="var(--color-border)"
            strokeDasharray="2 4"
          />
          <text
            x={xToPx(d * DAYS)}
            y={H - 4}
            textAnchor="middle"
            fontSize="10"
            fill="var(--color-text-dim)"
            fontFamily="var(--font-mono)"
          >
            d+{d}
          </text>
        </g>
      ))}

      {/* Segments */}
      {segments.map((seg, i) => (
        <rect
          key={i}
          x={xToPx(seg.from)}
          y={30 + i * 18}
          width={Math.max(2, xToPx(seg.to) - xToPx(seg.from))}
          height={14}
          fill={seg.color}
          opacity={0.3}
          stroke={seg.color}
          rx={2}
        />
      ))}

      {/* Now marker */}
      <line
        x1={xToPx(state.block)}
        y1={20}
        x2={xToPx(state.block)}
        y2={H - 20}
        stroke="var(--color-accent)"
        strokeWidth={2}
      />
      <text
        x={xToPx(state.block) + 4}
        y={20}
        fontSize="10"
        fill="var(--color-accent)"
        fontFamily="var(--font-mono)"
      >
        now
      </text>

      {/* Enact marker */}
      {state.enactBlock !== null && state.phase === "review" && (
        <g>
          <line
            x1={xToPx(state.enactBlock)}
            y1={20}
            x2={xToPx(state.enactBlock)}
            y2={H - 20}
            stroke="var(--color-accent-2)"
            strokeWidth={2}
            strokeDasharray="4 2"
          />
          <text
            x={xToPx(state.enactBlock) + 4}
            y={H - 24}
            fontSize="10"
            fill="var(--color-accent-2)"
            fontFamily="var(--font-mono)"
          >
            enact
          </text>
        </g>
      )}
      <PillSvg x={2} y={30 + 2} text="TV window" color="var(--color-info)" />
      {state.reviewSubmittedAt !== null && (
        <PillSvg x={2} y={30 + 18 + 2} text={`Review (${reviewTally.delay.branch})`} color="var(--color-warn)" />
      )}
    </svg>
  );
}

function PillSvg({ x, y, text, color }: { x: number; y: number; text: string; color: string }) {
  return (
    <text x={x} y={y + 11} fontSize="10" fill={color} fontFamily="var(--font-mono)">
      {text}
    </text>
  );
}
