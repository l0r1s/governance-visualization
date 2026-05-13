import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { BLOCK_TIME_S, DAYS, HOURS } from "@/data/governance";
import { computeDelay, formatBlocks } from "@/lib/curves";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Vote = "aye" | "nay" | null;
type Phase = "triumvirate" | "review" | "enacted" | "rejected" | "cancelled";

interface SimState {
  block: number;
  phase: Phase;
  triumvirateVotes: Vote[];
  reviewVotes: Vote[];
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
  const [speed, setSpeed] = useState(60);
  const lastTick = useRef<number>(0);

  useEffect(() => {
    let raf = 0;
    const tick = (t: number) => {
      if (!lastTick.current) lastTick.current = t;
      const dt = (t - lastTick.current) / 1000;
      const advance = Math.floor(dt * speed);
      if (advance > 0) {
        lastTick.current = t;
        setState((s) => {
          const next = step(s, advance);
          if (
            next.phase === "enacted" ||
            next.phase === "rejected" ||
            next.phase === "cancelled"
          ) {
            setRunning(false);
          }
          return next;
        });
      }
      if (running) {
        raf = requestAnimationFrame(tick);
      }
    };
    if (running) {
      raf = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(raf);
      lastTick.current = 0;
    };
  }, [running, speed]);

  const reviewTally = useMemo(
    () =>
      computeReview(
        state.reviewVotes,
        state.reviewSubmittedAt ?? state.block,
        state.block,
      ),
    [state.reviewVotes, state.reviewSubmittedAt, state.block],
  );

  const terminal =
    state.phase === "enacted" ||
    state.phase === "rejected" ||
    state.phase === "cancelled";

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        A live referendum on a fake chain. Click Triumvirate and collective
        voters to cast aye/nay, then run the clock to watch the proposal flow
        through the state machine.
      </p>

      <div className="grid grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
              Clock & controls
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5 rounded-md border bg-muted/40 p-3">
              <KV k="block #" v={state.block.toLocaleString()} />
              <KV k="phase" v={phaseLabel(state.phase)} />
              {state.enactBlock !== null && (
                <KV
                  k="enact at"
                  v={`#${state.enactBlock.toLocaleString()} (in ${formatBlocks(Math.max(0, state.enactBlock - state.block), BLOCK_TIME_S)})`}
                />
              )}
              {state.outcome && (
                <div className="pt-2 text-[12.5px] font-medium text-primary">
                  → {state.outcome}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                className="flex-1"
                disabled={terminal}
                onClick={() => setRunning((r) => !r)}
              >
                {running ? (
                  <>
                    <Pause className="mr-1 h-4 w-4" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="mr-1 h-4 w-4" /> Run
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={running || terminal}
                onClick={() => setState((s) => step(s, HOURS))}
              >
                +1h
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setState(initial())}
                aria-label="Reset simulation"
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>
            <div>
              <div className="flex items-baseline justify-between">
                <Label className="text-[12px]">Speed</Label>
                <span className="font-mono text-[12px] text-foreground">
                  {speed} blk/s
                </span>
              </div>
              <Slider
                className="mt-2"
                min={10}
                max={3000}
                step={50}
                value={[speed]}
                onValueChange={([v]) => setSpeed(v)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
                Triumvirate (track 0)
              </CardTitle>
              <Badge variant="info">2-of-3</Badge>
            </div>
            <CardDescription>Click each member to cycle vote</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              {state.triumvirateVotes.map((v, i) => (
                <Voter
                  key={i}
                  vote={v}
                  label={`tv${i + 1}`}
                  disabled={state.phase !== "triumvirate"}
                  onCycle={() =>
                    setState((s) => {
                      const next = [...s.triumvirateVotes];
                      next[i] = cycle(next[i]);
                      return { ...s, triumvirateVotes: next };
                    })
                  }
                />
              ))}
            </div>
            <div className="space-y-1.5 rounded-md border bg-muted/40 p-3">
              <Tally
                ayes={count(state.triumvirateVotes, "aye")}
                nays={count(state.triumvirateVotes, "nay")}
                total={3}
                approveNeeded={2}
                rejectNeeded={2}
              />
              <KV
                k="deadline"
                v={`#${TRIUMVIRATE_PERIOD.toLocaleString()} (in ${formatBlocks(Math.max(0, TRIUMVIRATE_PERIOD - state.block), BLOCK_TIME_S)})`}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
                Review (track 1)
              </CardTitle>
              <Badge variant="warn">
                {(FAST_TRACK * 100).toFixed(0)}% ft · {(CANCEL * 100).toFixed(0)}% cancel
              </Badge>
            </div>
            <CardDescription>
              {state.reviewSubmittedAt === null
                ? "Waiting for Triumvirate approval"
                : "Each vote reschedules dispatch"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {state.reviewSubmittedAt === null ? (
              <div className="text-[12.5px] text-muted-foreground">
                Track 1 has <code>proposer_set: None</code> — the only entry
                point is the <code>ApprovalAction::Review</code> handoff from
                Triumvirate.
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
                          const next = [...s.reviewVotes];
                          next[i] = cycle(next[i]);
                          return { ...s, reviewVotes: next };
                        })
                      }
                    />
                  ))}
                </div>
                <div className="space-y-1.5 rounded-md border bg-muted/40 p-3">
                  <Tally
                    ayes={reviewTally.ayes}
                    nays={reviewTally.nays}
                    total={32}
                    approveNeeded={Math.ceil(FAST_TRACK * 32)}
                    rejectNeeded={Math.ceil(CANCEL * 32)}
                  />
                  <KV
                    k="computed delay"
                    v={formatBlocks(reviewTally.delay.delayBlocks, BLOCK_TIME_S)}
                  />
                  <KV k="branch" v={reviewTally.delay.branch} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Timeline state={state} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            Try these scenarios
          </CardTitle>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>
    </div>
  );
}

function initial(): SimState {
  return {
    block: 0,
    phase: "triumvirate",
    triumvirateVotes: [null, null, null],
    reviewVotes: Array(32).fill(null),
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

function count(votes: Vote[], target: Vote): number {
  return votes.filter((x) => x === target).length;
}

function computeReview(votes: Vote[], submittedAt: number, now: number) {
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
  return { ayes, nays, delay, elapsed: now - submittedAt };
}

function step(s: SimState, dBlocks: number): SimState {
  const next: SimState = { ...s, block: s.block + dBlocks };

  if (next.phase === "triumvirate") {
    const ayes = count(next.triumvirateVotes, "aye");
    const nays = count(next.triumvirateVotes, "nay");
    if (ayes >= 2) {
      next.phase = "review";
      next.reviewSubmittedAt = next.block;
      next.enactBlock = next.block + REVIEW_INITIAL;
    } else if (nays >= 2) {
      next.phase = "rejected";
      next.outcome = `Rejected at block #${next.block}`;
    } else if (next.block >= TRIUMVIRATE_PERIOD) {
      next.phase = "rejected";
      next.outcome = `Expired at block #${next.block}`;
    }
  }

  if (next.phase === "review" && next.reviewSubmittedAt !== null) {
    const ayes = count(next.reviewVotes, "aye");
    const nays = count(next.reviewVotes, "nay");
    if (ayes / 32 >= FAST_TRACK) {
      next.phase = "enacted";
      next.enactBlock = next.block;
      next.outcome = `FastTracked at block #${next.block}`;
      return next;
    }
    if (nays / 32 >= CANCEL) {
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
    case "review":
      return "Ongoing · Review";
    case "enacted":
      return "Enacted";
    case "rejected":
      return "Rejected";
    case "cancelled":
      return "Cancelled";
  }
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {k}
      </span>
      <span className="text-right font-mono text-[12.5px] text-foreground">
        {v}
      </span>
    </div>
  );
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
  onCycle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onCycle}
      disabled={disabled}
      className={cn(
        "flex flex-1 cursor-pointer flex-col items-center gap-1 rounded-md border-2 px-2 py-3 transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        vote === "aye" && "border-success bg-success/15 text-success",
        vote === "nay" && "border-destructive bg-destructive/15 text-destructive",
        !vote && "border-border bg-card text-muted-foreground hover:border-muted-foreground",
      )}
    >
      <span className="text-[18px] leading-none">
        {vote === "aye" ? "✓" : vote === "nay" ? "✗" : "·"}
      </span>
      <code className="bg-transparent p-0 text-[11px]">{label}</code>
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
  return (
    <button
      type="button"
      onClick={onCycle}
      disabled={disabled}
      title={label}
      className={cn(
        "flex aspect-square cursor-pointer items-center justify-center rounded-sm border text-[10px] font-mono transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        vote === "aye" && "border-success bg-success/15 text-success",
        vote === "nay" && "border-destructive bg-destructive/15 text-destructive",
        !vote && "border-border bg-card text-muted-foreground hover:border-muted-foreground",
      )}
    >
      {label}
    </button>
  );
}

function Tally({
  ayes,
  nays,
  total,
  approveNeeded,
  rejectNeeded,
}: {
  ayes: number;
  nays: number;
  total: number;
  approveNeeded: number;
  rejectNeeded: number;
}) {
  return (
    <>
      <KV
        k="ayes"
        v={
          <>
            <span className="text-success">{ayes}</span>
            <span className="text-muted-foreground"> / {approveNeeded}</span>
          </>
        }
      />
      <KV
        k="nays"
        v={
          <>
            <span className="text-destructive">{nays}</span>
            <span className="text-muted-foreground"> / {rejectNeeded}</span>
          </>
        }
      />
      <div className="mt-1 flex h-2 overflow-hidden rounded bg-muted">
        <div className="h-full bg-success" style={{ width: `${(ayes / total) * 100}%` }} />
        <div className="h-full bg-destructive" style={{ width: `${(nays / total) * 100}%` }} />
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
      type="button"
      onClick={onClick}
      className="cursor-pointer rounded-md border bg-card px-3 py-3 text-left transition-colors hover:border-primary"
    >
      <div className="text-[13px] font-medium text-foreground">{name}</div>
      <div className="mt-1 text-[11.5px] text-muted-foreground">{note}</div>
    </button>
  );
}

function Timeline({ state }: { state: SimState }) {
  const W = 900;
  const H = 90;
  const total = 9 * DAYS;
  const xToPx = (b: number) => 30 + (b / total) * (W - 60);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      {Array.from({ length: 10 }, (_, i) => i).map((d) => (
        <g key={d}>
          <line
            x1={xToPx(d * DAYS)}
            y1={20}
            x2={xToPx(d * DAYS)}
            y2={H - 20}
            stroke="var(--border)"
            strokeDasharray="2 4"
          />
          <text
            x={xToPx(d * DAYS)}
            y={H - 4}
            textAnchor="middle"
            fontSize="10"
            fill="var(--muted-foreground)"
            fontFamily="var(--font-mono)"
          >
            d+{d}
          </text>
        </g>
      ))}
      <rect
        x={xToPx(0)}
        y={32}
        width={Math.max(
          2,
          xToPx(
            state.reviewSubmittedAt ?? Math.min(state.block, TRIUMVIRATE_PERIOD),
          ) - xToPx(0),
        )}
        height={14}
        fill="var(--info)"
        opacity={0.3}
        stroke="var(--info)"
        rx={2}
      />
      {state.reviewSubmittedAt !== null && (
        <rect
          x={xToPx(state.reviewSubmittedAt)}
          y={50}
          width={Math.max(
            2,
            xToPx(state.enactBlock ?? state.block) - xToPx(state.reviewSubmittedAt),
          )}
          height={14}
          fill="var(--warn)"
          opacity={0.3}
          stroke="var(--warn)"
          rx={2}
        />
      )}
      <line
        x1={xToPx(state.block)}
        y1={20}
        x2={xToPx(state.block)}
        y2={H - 20}
        stroke="var(--primary)"
        strokeWidth={2}
      />
      <text
        x={xToPx(state.block) + 4}
        y={20}
        fontSize="10"
        fill="var(--primary)"
        fontFamily="var(--font-mono)"
      >
        now
      </text>
      <text x={2} y={43} fontSize="10" fill="var(--info)" fontFamily="var(--font-mono)">
        TV
      </text>
      {state.reviewSubmittedAt !== null && (
        <text
          x={2}
          y={61}
          fontSize="10"
          fill="var(--warn)"
          fontFamily="var(--font-mono)"
        >
          Rev
        </text>
      )}
    </svg>
  );
}
