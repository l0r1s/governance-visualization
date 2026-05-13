import { useMemo, useState } from "react";
import { BLOCK_TIME_S, DAYS, HOURS } from "../data/governance";
import {
  applyCurve,
  computeDelay,
  formatBlocks,
  type CurveKind,
} from "../lib/curves";
import { KV, Panel, Pill } from "../ui/Panel";

const CURVES: { kind: CurveKind; label: string; note: string }[] = [
  {
    kind: "linear",
    label: "Linear (current)",
    note: "Identity. Each marginal net vote shifts the delay by the same fixed step. LinearAdjustmentCurve in tracks.rs.",
  },
  {
    kind: "quadratic",
    label: "Quadratic (p²)",
    note: "Slow start, accelerates toward the threshold. Early votes barely move the delay; the last few votes do most of the work.",
  },
  {
    kind: "ease-in",
    label: "Ease-in (p³)",
    note: "Even slower start. Pushes the decision close to the threshold; behaves almost as PassOrFail-with-delay.",
  },
  {
    kind: "ease-out",
    label: "Ease-out (1-(1-p)³)",
    note: "Aggressive start, plateaus near the threshold. A few votes already pull the delay strongly toward fast-track / extend toward max.",
  },
  {
    kind: "step",
    label: "Step (≥ 50%)",
    note: "All-or-nothing. The delay stays at initial_delay until net hits half the threshold, then jumps to the extreme.",
  },
];

export function CurvePlayground() {
  const [curve, setCurve] = useState<CurveKind>("linear");
  const [voters, setVoters] = useState(32);
  const [approval, setApproval] = useState(8);
  const [rejection, setRejection] = useState(4);
  const [initialDelay, setInitialDelay] = useState(24 * HOURS);
  const [maxDelay, setMaxDelay] = useState(2 * DAYS);
  const [fastTrack, setFastTrack] = useState(0.75);
  const [cancel, setCancel] = useState(0.51);

  const result = useMemo(
    () =>
      computeDelay({
        approvalCount: approval,
        rejectionCount: rejection,
        totalVoters: voters,
        initialDelayBlocks: initialDelay,
        maxDelayBlocks: maxDelay,
        fastTrackThreshold: fastTrack,
        cancelThreshold: cancel,
        curve,
      }),
    [approval, rejection, voters, initialDelay, maxDelay, fastTrack, cancel, curve],
  );

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        The Review track is <code>Adjustable</code>: votes don't pass or fail
        a referendum, they reschedule its dispatch. Net approval pulls the
        dispatch earlier (toward 0); net rejection pushes it later (toward{" "}
        <code>max_delay</code>). The shape of that interpolation is{" "}
        <code>Config::AdjustmentCurve</code>. Drag the sliders to see how
        different curves change behavior.
      </p>

      <div className="grid grid-cols-3 gap-6">
        <Panel title="Inputs">
          <div className="space-y-4">
            <Slider
              label="approval"
              value={approval}
              max={voters}
              onChange={setApproval}
              accent="var(--color-accent-2)"
            />
            <Slider
              label="rejection"
              value={rejection}
              max={voters}
              onChange={setRejection}
              accent="var(--color-danger)"
            />
            <Slider
              label="total voters"
              value={voters}
              max={64}
              min={1}
              onChange={(v) => {
                setVoters(v);
                if (approval > v) setApproval(v);
                if (rejection > v) setRejection(v);
              }}
              accent="var(--color-text-muted)"
            />
            <div className="border-t border-[var(--color-border-2)] pt-3">
              <ThresholdSlider
                label="fast_track_threshold"
                value={fastTrack}
                onChange={setFastTrack}
                accent="var(--color-accent-2)"
              />
              <ThresholdSlider
                label="cancel_threshold"
                value={cancel}
                onChange={setCancel}
                accent="var(--color-danger)"
              />
            </div>
            <div className="border-t border-[var(--color-border-2)] pt-3">
              <BlockSlider
                label="initial_delay"
                value={initialDelay}
                onChange={(v) => {
                  setInitialDelay(v);
                  if (maxDelay < v) setMaxDelay(v);
                }}
                min={1 * HOURS}
                max={3 * DAYS}
              />
              <BlockSlider
                label="max_delay"
                value={maxDelay}
                onChange={setMaxDelay}
                min={initialDelay}
                max={7 * DAYS}
              />
            </div>
          </div>
        </Panel>

        <Panel title="Curve" hint="Pallet::do_adjust_delay">
          <div className="space-y-2">
            {CURVES.map((c) => (
              <button
                key={c.kind}
                onClick={() => setCurve(c.kind)}
                className={`block w-full cursor-pointer rounded-md border px-3 py-2 text-left transition-colors ${
                  curve === c.kind
                    ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10"
                    : "border-[var(--color-border-2)] bg-[var(--color-panel-2)] hover:border-[var(--color-text-dim)]"
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] text-[var(--color-text)]">
                    {c.label}
                  </span>
                  {curve === c.kind && <Pill tone="accent">selected</Pill>}
                </div>
                <div className="mt-1 text-[11.5px] leading-snug text-[var(--color-text-muted)]">
                  {c.note}
                </div>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Result">
          <div className="space-y-3">
            <BranchBadge branch={result.branch} />
            <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
              <KV
                k="net votes"
                v={`${result.netVotes >= 0 ? "+" : ""}${result.netVotes} (${(result.netRatio * 100).toFixed(1)}%)`}
              />
              <KV
                k="progress"
                v={`${(result.progress * 100).toFixed(1)}% → curved ${(result.curvedProgress * 100).toFixed(1)}%`}
              />
              <KV
                k="dispatch delay"
                v={formatBlocks(result.delayBlocks, BLOCK_TIME_S)}
              />
            </div>
            <div className="text-[12px] leading-relaxed text-[var(--color-text-muted)]">
              {explainResult(result)}
            </div>
          </div>
        </Panel>
      </div>

      <Panel
        title="Delay curve"
        hint="x: net votes (approval − rejection) · y: dispatch delay"
      >
        <CurveChart
          curve={curve}
          voters={voters}
          initialDelay={initialDelay}
          maxDelay={maxDelay}
          fastTrack={fastTrack}
          cancel={cancel}
          marker={result}
          approval={approval}
          rejection={rejection}
        />
      </Panel>

      <Panel title="The Rust we're modeling">
        <pre className="overflow-x-auto rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3 font-[family-name:var(--font-mono)] text-[12px] leading-relaxed text-[var(--color-text)]">
{`// pallets/referenda/src/lib.rs · do_adjust_delay
let computed_delay = if tally.approval >= tally.rejection {
    let net = tally.approval - tally.rejection;
    let progress  = Perbill::from_rational(net, fast_track_threshold);
    let curved    = T::AdjustmentCurve::apply(progress);
    let remaining = Perbill::one() - curved;
    remaining.mul_floor(initial_delay)        // 0 .. initial_delay
} else {
    let net = tally.rejection - tally.approval;
    let progress  = Perbill::from_rational(net, cancel_threshold);
    let curved    = T::AdjustmentCurve::apply(progress);
    let extension = max_delay - initial_delay;
    initial_delay + curved.mul_floor(extension)  // initial_delay .. max_delay
};
let target = submitted + computed_delay;       // anchored at submit
if target <= now { do_fast_track(index); }      // catch-up`}
        </pre>
      </Panel>
    </div>
  );
}

function explainResult(r: ReturnType<typeof computeDelay>): string {
  switch (r.branch) {
    case "fast-track":
      return "approval ≥ fast_track_threshold → referendum concludes as FastTracked, scheduler reschedules enact to next block.";
    case "cancel":
      return "rejection ≥ cancel_threshold → referendum concludes as Cancelled, scheduler entry is removed.";
    case "approval":
      return "Net approval. Delay = (1 − curve(progress)) × initial_delay. As net climbs toward fast_track_threshold, the delay shrinks toward 0.";
    case "rejection":
      return "Net rejection. Delay = initial_delay + curve(progress) × (max_delay − initial_delay). As net climbs toward cancel_threshold, the delay extends toward max_delay.";
  }
}

function BranchBadge({ branch }: { branch: ReturnType<typeof computeDelay>["branch"] }) {
  const map = {
    "fast-track": { tone: "success" as const, label: "FastTracked" },
    cancel: { tone: "danger" as const, label: "Cancelled" },
    approval: { tone: "info" as const, label: "Ongoing · net approval" },
    rejection: { tone: "warn" as const, label: "Ongoing · net rejection" },
  };
  const v = map[branch];
  return <Pill tone={v.tone}>{v.label}</Pill>;
}

function Slider({
  label,
  value,
  min = 0,
  max,
  onChange,
  accent,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (v: number) => void;
  accent: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <code className="bg-transparent p-0 text-[12px] text-[var(--color-text-muted)]">
          {label}
        </code>
        <span
          className="font-[family-name:var(--font-mono)] text-[13px]"
          style={{ color: accent }}
        >
          {value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="mt-1 w-full"
        style={{ accentColor: accent }}
      />
    </div>
  );
}

function ThresholdSlider({
  label,
  value,
  onChange,
  accent,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  accent: string;
}) {
  return (
    <div className="mt-3 first:mt-0">
      <div className="flex items-baseline justify-between">
        <code className="bg-transparent p-0 text-[12px] text-[var(--color-text-muted)]">
          {label}
        </code>
        <span
          className="font-[family-name:var(--font-mono)] text-[13px]"
          style={{ color: accent }}
        >
          {(value * 100).toFixed(0)}%
        </span>
      </div>
      <input
        type="range"
        min={1}
        max={100}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(parseInt(e.target.value) / 100)}
        className="mt-1 w-full"
        style={{ accentColor: accent }}
      />
    </div>
  );
}

function BlockSlider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="mt-3 first:mt-0">
      <div className="flex items-baseline justify-between">
        <code className="bg-transparent p-0 text-[12px] text-[var(--color-text-muted)]">
          {label}
        </code>
        <span className="font-[family-name:var(--font-mono)] text-[13px] text-[var(--color-text)]">
          {formatBlocks(value, BLOCK_TIME_S)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={HOURS / 2}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="mt-1 w-full"
        style={{ accentColor: "var(--color-info)" }}
      />
    </div>
  );
}

function CurveChart({
  curve,
  voters,
  initialDelay,
  maxDelay,
  fastTrack,
  cancel,
  marker,
  approval,
  rejection,
}: {
  curve: CurveKind;
  voters: number;
  initialDelay: number;
  maxDelay: number;
  fastTrack: number;
  cancel: number;
  marker: ReturnType<typeof computeDelay>;
  approval: number;
  rejection: number;
}) {
  const W = 760;
  const H = 220;
  const padL = 56;
  const padR = 20;
  const padT = 16;
  const padB = 36;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xMax = voters;
  const xMin = -voters;
  const yMax = maxDelay;
  const yMin = 0;

  const xToPx = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const yToPx = (y: number) => padT + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

  // Compute curve points
  const points: { x: number; y: number }[] = [];
  const N = 200;
  for (let i = 0; i <= N; i++) {
    const net = xMin + (i * (xMax - xMin)) / N;
    let y: number;
    if (net >= 0) {
      const approvalRatio = net / voters;
      if (approvalRatio >= fastTrack) y = 0;
      else {
        const progress = Math.min(1, approvalRatio / fastTrack);
        const curved = applyCurve(curve, progress);
        y = (1 - curved) * initialDelay;
      }
    } else {
      const rejectionRatio = -net / voters;
      if (rejectionRatio >= cancel) y = maxDelay;
      else {
        const progress = Math.min(1, rejectionRatio / cancel);
        const curved = applyCurve(curve, progress);
        y = initialDelay + curved * (maxDelay - initialDelay);
      }
    }
    points.push({ x: net, y });
  }

  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${xToPx(p.x).toFixed(2)},${yToPx(p.y).toFixed(2)}`)
    .join(" ");

  // Threshold lines
  const fastTrackNet = fastTrack * voters;
  const cancelNet = -cancel * voters;

  // Y-axis ticks (in hours)
  const yticks: number[] = [];
  const tickH = Math.max(1, Math.ceil(maxDelay / HOURS / 6));
  for (let h = 0; h * HOURS <= maxDelay; h += tickH) yticks.push(h * HOURS);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      {/* Grid + axes */}
      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="var(--color-border-2)" />
      <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="var(--color-border-2)" />

      {/* Y ticks */}
      {yticks.map((y, i) => (
        <g key={i}>
          <line
            x1={padL}
            y1={yToPx(y)}
            x2={padL + plotW}
            y2={yToPx(y)}
            stroke="var(--color-border)"
            strokeDasharray="2 4"
          />
          <text
            x={padL - 6}
            y={yToPx(y) + 3}
            textAnchor="end"
            fontSize="10"
            fill="var(--color-text-dim)"
            fontFamily="var(--font-mono)"
          >
            {formatHours(y)}
          </text>
        </g>
      ))}

      {/* X ticks */}
      {[xMin, xMin / 2, 0, xMax / 2, xMax].map((x, i) => (
        <g key={i}>
          <line
            x1={xToPx(x)}
            y1={padT + plotH}
            x2={xToPx(x)}
            y2={padT + plotH + 4}
            stroke="var(--color-border-2)"
          />
          <text
            x={xToPx(x)}
            y={padT + plotH + 16}
            textAnchor="middle"
            fontSize="10"
            fontFamily="var(--font-mono)"
            fill="var(--color-text-dim)"
          >
            {x.toFixed(0)}
          </text>
        </g>
      ))}
      <text
        x={padL + plotW / 2}
        y={padT + plotH + 30}
        textAnchor="middle"
        fontSize="10.5"
        fill="var(--color-text-muted)"
      >
        net votes (approval − rejection)
      </text>

      {/* Initial delay reference line */}
      <line
        x1={padL}
        y1={yToPx(initialDelay)}
        x2={padL + plotW}
        y2={yToPx(initialDelay)}
        stroke="var(--color-text-dim)"
        strokeDasharray="3 3"
      />
      <text
        x={padL + plotW - 4}
        y={yToPx(initialDelay) - 4}
        textAnchor="end"
        fontSize="10"
        fill="var(--color-text-dim)"
        fontFamily="var(--font-mono)"
      >
        initial_delay
      </text>

      {/* Threshold zones */}
      {fastTrackNet <= xMax && (
        <g>
          <line
            x1={xToPx(fastTrackNet)}
            y1={padT}
            x2={xToPx(fastTrackNet)}
            y2={padT + plotH}
            stroke="var(--color-accent-2)"
            strokeDasharray="3 3"
          />
          <text
            x={xToPx(fastTrackNet)}
            y={padT + 12}
            textAnchor="middle"
            fontSize="10"
            fill="var(--color-accent-2)"
            fontFamily="var(--font-mono)"
          >
            fast_track
          </text>
        </g>
      )}
      {cancelNet >= xMin && (
        <g>
          <line
            x1={xToPx(cancelNet)}
            y1={padT}
            x2={xToPx(cancelNet)}
            y2={padT + plotH}
            stroke="var(--color-danger)"
            strokeDasharray="3 3"
          />
          <text
            x={xToPx(cancelNet)}
            y={padT + 12}
            textAnchor="middle"
            fontSize="10"
            fill="var(--color-danger)"
            fontFamily="var(--font-mono)"
          >
            cancel
          </text>
        </g>
      )}

      {/* Curve */}
      <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth={2} />

      {/* Current marker */}
      <g>
        <circle
          cx={xToPx(approval - rejection)}
          cy={yToPx(Math.min(marker.delayBlocks, maxDelay))}
          r={5}
          fill="var(--color-accent)"
          stroke="var(--color-bg)"
          strokeWidth={2}
        />
      </g>
    </svg>
  );
}

function formatHours(blocks: number): string {
  const hours = blocks / HOURS;
  if (hours < 1) return `${(hours * 60).toFixed(0)}m`;
  if (hours < 48) return `${hours.toFixed(0)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}
