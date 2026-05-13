import { useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BLOCK_TIME_S, DAYS, HOURS } from "@/data/governance";
import {
  applyCurve,
  computeDelay,
  formatBlocks,
  type CurveKind,
} from "@/lib/curves";

const CURVES: { kind: CurveKind; label: string; note: string }[] = [
  {
    kind: "linear",
    label: "Linear (current)",
    note: "Identity. Each marginal net vote shifts the delay by the same fixed step. LinearAdjustmentCurve in tracks.rs.",
  },
  {
    kind: "quadratic",
    label: "Quadratic (p²)",
    note: "Slow start, accelerates toward the threshold. Early votes barely move the delay; the last few do most of the work.",
  },
  {
    kind: "ease-in",
    label: "Ease-in (p³)",
    note: "Even slower start. Pushes decisions close to the threshold; almost PassOrFail-with-delay behaviour.",
  },
  {
    kind: "ease-out",
    label: "Ease-out (1-(1-p)³)",
    note: "Aggressive start, plateaus near the threshold. A few votes already pull strongly toward fast-track / extend.",
  },
  {
    kind: "step",
    label: "Step (≥ 50%)",
    note: "All-or-nothing. The delay stays at initial_delay until net hits half the threshold, then jumps to the extreme.",
  },
];

const MAX_DAYS = 60;
const MAX_INITIAL_DAYS = 7;

export function CurvePlayground() {
  const [curve, setCurve] = useState<CurveKind>("linear");
  const [voters, setVoters] = useState(32);
  const [approval, setApproval] = useState(8);
  const [rejection, setRejection] = useState(4);

  const handleApprovalChange = (v: number) => {
    const clamped = clamp(v, 0, voters);
    setApproval(clamped);
    if (clamped + rejection > voters) {
      setRejection(voters - clamped);
    }
  };

  const handleRejectionChange = (v: number) => {
    const clamped = clamp(v, 0, voters);
    setRejection(clamped);
    if (clamped + approval > voters) {
      setApproval(voters - clamped);
    }
  };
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

  const selectedCurve = CURVES.find((c) => c.kind === curve) ?? CURVES[0];

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        The Review track is <code>Adjustable</code>: votes don't pass or fail
        a referendum, they reschedule its dispatch. Net approval pulls the
        dispatch earlier (toward 0); net rejection pushes it later (toward{" "}
        <code>max_delay</code>). The shape of that interpolation is{" "}
        <code>Config::AdjustmentCurve</code>.
      </p>

      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="space-y-1.5 p-3">
            <ColumnLabel>Tally</ColumnLabel>
            <CompactNumber
              label="approval"
              value={approval}
              min={0}
              max={voters}
              onChange={handleApprovalChange}
              tone="success"
            />
            <CompactNumber
              label="rejection"
              value={rejection}
              min={0}
              max={voters}
              onChange={handleRejectionChange}
              tone="destructive"
            />
            <CompactNumber
              label="voters"
              value={voters}
              min={1}
              max={128}
              onChange={(v) => {
                const n = clamp(v, 1, 128);
                setVoters(n);
                if (approval + rejection > n) {
                  // Scale them down proportionally to fit the new total
                  const total = approval + rejection;
                  const newApproval = Math.round((approval / total) * n);
                  setApproval(newApproval);
                  setRejection(n - newApproval);
                }
              }}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-1.5 p-3">
            <ColumnLabel>Track parameters</ColumnLabel>
            <CompactPercent
              label="fast_track"
              value={fastTrack}
              onChange={setFastTrack}
              tone="success"
            />
            <CompactPercent
              label="cancel"
              value={cancel}
              onChange={setCancel}
              tone="destructive"
            />
            <CompactDays
              label="initial_delay"
              value={initialDelay}
              minDays={1 / 24}
              maxDays={MAX_INITIAL_DAYS}
              onChange={(blocks) => {
                setInitialDelay(blocks);
                if (maxDelay < blocks) setMaxDelay(blocks);
              }}
              stepDays={1 / 24}
            />
            <CompactDays
              label="max_delay"
              value={maxDelay}
              minDays={initialDelay / DAYS}
              maxDays={MAX_DAYS}
              onChange={(blocks) => setMaxDelay(Math.max(blocks, initialDelay))}
              stepDays={1 / 4}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <ColumnLabel>Curve & result</ColumnLabel>
              <BranchBadge branch={result.branch} />
            </div>
            <Select value={curve} onValueChange={(v) => setCurve(v as CurveKind)}>
              <SelectTrigger className="h-7 font-mono text-[12px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURVES.map((c) => (
                  <SelectItem key={c.kind} value={c.kind}>
                    <span className="font-mono">{c.label}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] leading-snug text-muted-foreground">
              {selectedCurve.note}
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-md border bg-muted/40 p-2">
              <KVColumn
                k="net"
                v={`${result.netVotes >= 0 ? "+" : ""}${result.netVotes}`}
              />
              <KVColumn
                k="progress"
                v={`${(result.progress * 100).toFixed(0)}%`}
              />
              <KVColumn
                k="delay"
                v={formatBlocks(result.delayBlocks, BLOCK_TIME_S).split(" · ")[0]}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            Delay curve
          </CardTitle>
          <CardDescription>
            x: net votes (approval − rejection) · y: dispatch delay
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CurveChart
            curve={curve}
            voters={voters}
            initialDelay={initialDelay}
            maxDelay={maxDelay}
            fastTrack={fastTrack}
            cancel={cancel}
            approval={approval}
            rejection={rejection}
            currentDelay={result.delayBlocks}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            The Rust we're modelling
          </CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-[12px] leading-relaxed">
{`// pallets/referenda/src/lib.rs · do_adjust_delay
let computed_delay = if tally.approval >= tally.rejection {
    let net = tally.approval - tally.rejection;
    let progress  = Perbill::from_rational(net, fast_track_threshold);
    let curved    = T::AdjustmentCurve::apply(progress);
    let remaining = Perbill::one() - curved;
    remaining.mul_floor(initial_delay)            // 0 .. initial_delay
} else {
    let net = tally.rejection - tally.approval;
    let progress  = Perbill::from_rational(net, cancel_threshold);
    let curved    = T::AdjustmentCurve::apply(progress);
    let extension = max_delay - initial_delay;
    initial_delay + curved.mul_floor(extension)   // initial_delay .. max_delay
};
let target = submitted + computed_delay;          // anchored at submit
if target <= now { do_fast_track(index); }        // catch-up`}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function ColumnLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
      {children}
    </div>
  );
}

const TONE_CLASS = {
  success: "text-success",
  destructive: "text-destructive",
} as const;

function CompactNumber({
  label,
  value,
  min,
  max,
  onChange,
  tone,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  tone?: keyof typeof TONE_CLASS;
}) {
  return (
    <div className="grid grid-cols-[100px_1fr_72px] items-center gap-2">
      <Label className="pl-1 font-mono text-[11px] text-muted-foreground">
        {label}
      </Label>
      <Slider
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
      />
      <Input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (!Number.isNaN(n)) onChange(n);
        }}
        className={`h-6 px-1.5 text-right font-mono text-[11.5px] ${tone ? TONE_CLASS[tone] : "text-foreground"}`}
      />
    </div>
  );
}

function CompactPercent({
  label,
  value,
  onChange,
  tone,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  tone?: keyof typeof TONE_CLASS;
}) {
  const intPct = Math.round(value * 100);
  return (
    <div className="grid grid-cols-[100px_1fr_72px] items-center gap-2">
      <Label className="pl-1 font-mono text-[11px] text-muted-foreground">
        {label}
      </Label>
      <Slider
        min={0}
        max={100}
        step={1}
        value={[intPct]}
        onValueChange={([v]) => onChange(v / 100)}
      />
      <div className="relative">
        <Input
          type="number"
          min={0}
          max={100}
          value={intPct}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isNaN(n)) onChange(clamp(n, 0, 100) / 100);
          }}
          className={`h-6 pr-4 pl-1.5 text-right font-mono text-[11.5px] ${tone ? TONE_CLASS[tone] : "text-foreground"}`}
        />
        <span className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">
          %
        </span>
      </div>
    </div>
  );
}

function CompactDays({
  label,
  value,
  minDays,
  maxDays,
  stepDays,
  onChange,
}: {
  label: string;
  value: number;
  minDays: number;
  maxDays: number;
  stepDays: number;
  onChange: (blocks: number) => void;
}) {
  const days = value / DAYS;
  return (
    <div className="grid grid-cols-[100px_1fr_72px] items-center gap-2">
      <Label className="pl-1 font-mono text-[11px] text-muted-foreground">
        {label}
      </Label>
      <Slider
        min={minDays}
        max={maxDays}
        step={stepDays}
        value={[days]}
        onValueChange={([v]) => onChange(Math.round(v * DAYS))}
      />
      <div className="relative">
        <Input
          type="number"
          min={minDays}
          max={maxDays}
          step={stepDays}
          value={days.toFixed(1)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isNaN(n)) {
              onChange(Math.round(clamp(n, minDays, maxDays) * DAYS));
            }
          }}
          className="h-6 pr-4 pl-1.5 text-right font-mono text-[11.5px] text-foreground"
        />
        <span className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">
          d
        </span>
      </div>
    </div>
  );
}

function KVColumn({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-col items-start">
      <span className="text-[9.5px] uppercase tracking-wide text-muted-foreground">
        {k}
      </span>
      <span className="font-mono text-[11.5px] text-foreground">{v}</span>
    </div>
  );
}

function BranchBadge({ branch }: { branch: ReturnType<typeof computeDelay>["branch"] }) {
  const map: Record<typeof branch, { variant: "success" | "destructive" | "info" | "warn"; label: string }> = {
    "fast-track": { variant: "success", label: "FastTracked" },
    cancel: { variant: "destructive", label: "Cancelled" },
    approval: { variant: "info", label: "Ongoing · net approval" },
    rejection: { variant: "warn", label: "Ongoing · net rejection" },
  };
  const m = map[branch];
  return <Badge variant={m.variant}>{m.label}</Badge>;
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
  currentDelay,
}: {
  curve: CurveKind;
  voters: number;
  initialDelay: number;
  maxDelay: number;
  fastTrack: number;
  cancel: number;
  marker?: ReturnType<typeof computeDelay>;
  approval: number;
  rejection: number;
  currentDelay: number;
}) {
  void marker;
  const W = 900;
  const H = 290;
  const padL = 64;
  const padR = 24;
  const padT = 48;
  const padB = 40;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xMax = voters;
  const xMin = -voters;
  const yMax = maxDelay;

  const xToPx = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const yToPx = (y: number) =>
    padT + plotH - (y / Math.max(1, yMax)) * plotH;

  const fastTrackNet = Math.ceil(fastTrack * voters);
  const cancelNet = -Math.ceil(cancel * voters);

  const points: { x: number; y: number }[] = [];
  const N = Math.max(240, voters * 2);
  for (let i = 0; i <= N; i++) {
    const net = xMin + (i * (xMax - xMin)) / N;
    let y: number;
    if (net >= 0) {
      if (net >= fastTrackNet) y = 0;
      else {
        // Fast track threshold can't be 0 here since net < fastTrackNet
        const progress = fastTrackNet === 0 ? 1 : Math.min(1, net / fastTrackNet);
        y = (1 - applyCurve(curve, progress)) * initialDelay;
      }
    } else {
      if (net <= cancelNet) y = maxDelay;
      else {
        const progress = cancelNet === 0 ? 1 : Math.min(1, net / cancelNet);
        y = initialDelay + applyCurve(curve, progress) * (maxDelay - initialDelay);
      }
    }
    points.push({ x: net, y });
  }

  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${xToPx(p.x).toFixed(2)},${yToPx(p.y).toFixed(2)}`)
    .join(" ");

  // Pick a reasonable tick interval depending on the total range
  const yticks: number[] = [];
  const days = maxDelay / DAYS;
  const tickDays = days <= 2 ? 0.25 : days <= 7 ? 1 : days <= 21 ? 3 : 7;
  for (let d = 0; d * DAYS <= maxDelay + 1e-6; d += tickDays) {
    yticks.push(d * DAYS);
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Adjustment curve: dispatch delay vs. net votes"
      className="mx-auto block h-[290px] w-full max-w-[900px]"
    >
      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="var(--border)" />
      <line
        x1={padL}
        y1={padT + plotH}
        x2={padL + plotW}
        y2={padT + plotH}
        stroke="var(--border)"
      />

      {yticks.map((y) => (
        <g key={y}>
          <line
            x1={padL}
            y1={yToPx(y)}
            x2={padL + plotW}
            y2={yToPx(y)}
            stroke="var(--border)"
            strokeDasharray="2 4"
          />
          <text
            x={padL - 8}
            y={yToPx(y) + 3}
            textAnchor="end"
            fontSize="10"
            fill="var(--muted-foreground)"
            fontFamily="var(--font-mono)"
          >
            {formatDays(y)}
          </text>
        </g>
      ))}

      {[xMin, xMin / 2, 0, xMax / 2, xMax].map((x, i) => (
        <g key={i}>
          <line x1={xToPx(x)} y1={padT + plotH} x2={xToPx(x)} y2={padT + plotH + 4} stroke="var(--border)" />
          <text
            x={xToPx(x)}
            y={padT + plotH + 16}
            textAnchor="middle"
            fontSize="10"
            fontFamily="var(--font-mono)"
            fill="var(--muted-foreground)"
          >
            {x.toFixed(0)}
          </text>
        </g>
      ))}
      <text
        x={padL + plotW / 2}
        y={padT + plotH + 32}
        textAnchor="middle"
        fontSize="11"
        fill="var(--muted-foreground)"
      >
        net votes (approval − rejection)
      </text>

      <line
        x1={padL}
        y1={yToPx(initialDelay)}
        x2={padL + plotW}
        y2={yToPx(initialDelay)}
        stroke="var(--muted-foreground)"
        strokeDasharray="3 3"
      />
      <text
        x={padL + plotW - 6}
        y={yToPx(initialDelay) - 4}
        textAnchor="end"
        fontSize="10"
        fill="var(--muted-foreground)"
        fontFamily="var(--font-mono)"
      >
        initial_delay
      </text>

      {fastTrackNet <= xMax && (
        <g>
          <line
            x1={xToPx(fastTrackNet)}
            y1={padT}
            x2={xToPx(fastTrackNet)}
            y2={padT + plotH}
            stroke="var(--success)"
            strokeDasharray="3 3"
          />
          <text
            x={xToPx(fastTrackNet)}
            y={16}
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill="var(--success)"
            fontFamily="var(--font-mono)"
          >
            fast_track
          </text>
          <text
            x={xToPx(fastTrackNet)}
            y={32}
            textAnchor="middle"
            fontSize="10.5"
            fill="var(--success)"
            fontFamily="var(--font-mono)"
          >
            net ≥ +{fastTrackNet}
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
            stroke="var(--destructive)"
            strokeDasharray="3 3"
          />
          <text
            x={xToPx(cancelNet)}
            y={16}
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill="var(--destructive)"
            fontFamily="var(--font-mono)"
          >
            cancel
          </text>
          <text
            x={xToPx(cancelNet)}
            y={32}
            textAnchor="middle"
            fontSize="10.5"
            fill="var(--destructive)"
            fontFamily="var(--font-mono)"
          >
            net ≤ {cancelNet}
          </text>
        </g>
      )}

      <path d={path} fill="none" stroke="var(--primary)" strokeWidth={2} />

      <circle
        cx={xToPx(approval - rejection)}
        cy={yToPx(currentDelay)}
        r={5}
        fill="var(--primary)"
        stroke="var(--background)"
        strokeWidth={2}
      />
    </svg>
  );
}

function formatDays(blocks: number): string {
  const days = blocks / DAYS;
  if (days === 0) return "0";
  if (days < 1) {
    const hours = blocks / HOURS;
    if (hours < 1) return `${(hours * 60).toFixed(0)}m`;
    return `${hours.toFixed(0)}h`;
  }
  if (days < 10) return `${days.toFixed(1)}d`;
  return `${days.toFixed(0)}d`;
}
