import { useState } from "react";
import { BLOCK_TIME_S, DAYS, HOURS, COLLECTIVES, type CollectiveId } from "../data/governance";
import { applyCurve, formatBlocks, type CurveKind } from "../lib/curves";
import { Panel, Pill } from "../ui/Panel";

type Strategy = "PassOrFail" | "Adjustable";
type ProposerKind = "single" | "none";

interface DraftTrack {
  id: number;
  name: string;
  proposerKind: ProposerKind;
  proposerCollective: CollectiveId;
  voterMode: "single" | "union";
  voterSingle: CollectiveId;
  voterUnion: CollectiveId[];
  strategy: Strategy;
  decisionPeriod: number;
  approveThreshold: number;
  rejectThreshold: number;
  initialDelay: number;
  maxDelay: number;
  fastTrack: number;
  cancel: number;
  curve: CurveKind;
}

const DEFAULT: DraftTrack = {
  id: 2,
  name: "treasury",
  proposerKind: "single",
  proposerCollective: "Proposers",
  voterMode: "union",
  voterSingle: "Economic",
  voterUnion: ["Economic", "Building"],
  strategy: "Adjustable",
  decisionPeriod: 7 * DAYS,
  approveThreshold: 2 / 3,
  rejectThreshold: 2 / 3,
  initialDelay: 24 * HOURS,
  maxDelay: 2 * DAYS,
  fastTrack: 0.75,
  cancel: 0.51,
  curve: "linear",
};

export function TrackConfigurator() {
  const [t, setT] = useState<DraftTrack>(DEFAULT);
  const validation = validate(t);

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        Build a new track interactively. The form shows every knob in{" "}
        <code>TrackInfo</code> and surfaces the invariants{" "}
        <code>integrity_test</code> enforces at boot. The right column shows
        the generated Rust and what would happen with this configuration.
      </p>

      <div className="grid grid-cols-2 gap-6">
        <Panel title="Track config">
          <div className="space-y-3">
            <Row label="name">
              <input
                type="text"
                value={t.name}
                onChange={(e) =>
                  setT({ ...t, name: e.target.value.slice(0, 32) })
                }
                className="rounded border border-[var(--color-border-2)] bg-[var(--color-bg)] px-2 py-1 text-[12.5px] text-[var(--color-text)] outline-none focus:border-[var(--color-accent)]"
              />
            </Row>
            <Row label="id (u8)">
              <input
                type="number"
                value={t.id}
                min={0}
                max={255}
                onChange={(e) => setT({ ...t, id: parseInt(e.target.value) })}
                className="w-24 rounded border border-[var(--color-border-2)] bg-[var(--color-bg)] px-2 py-1 text-[12.5px] text-[var(--color-text)] outline-none"
              />
            </Row>

            <SectionLabel>proposer_set</SectionLabel>
            <Row label="kind">
              <Toggle
                options={[
                  { value: "single", label: "Single(collective)" },
                  { value: "none", label: "None (closed)" },
                ]}
                value={t.proposerKind}
                onChange={(v) => setT({ ...t, proposerKind: v as ProposerKind })}
              />
            </Row>
            {t.proposerKind === "single" && (
              <Row label="collective">
                <CollectivePicker
                  value={t.proposerCollective}
                  onChange={(v) => setT({ ...t, proposerCollective: v })}
                />
              </Row>
            )}

            <SectionLabel>voter_set</SectionLabel>
            <Row label="kind">
              <Toggle
                options={[
                  { value: "single", label: "Single" },
                  { value: "union", label: "Union" },
                ]}
                value={t.voterMode}
                onChange={(v) =>
                  setT({ ...t, voterMode: v as "single" | "union" })
                }
              />
            </Row>
            {t.voterMode === "single" ? (
              <Row label="collective">
                <CollectivePicker
                  value={t.voterSingle}
                  onChange={(v) => setT({ ...t, voterSingle: v })}
                />
              </Row>
            ) : (
              <Row label="collectives">
                <div className="flex flex-wrap gap-1">
                  {COLLECTIVES.map((c) => {
                    const on = t.voterUnion.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        onClick={() =>
                          setT({
                            ...t,
                            voterUnion: on
                              ? t.voterUnion.filter((x) => x !== c.id)
                              : [...t.voterUnion, c.id],
                          })
                        }
                        className={`cursor-pointer rounded border px-2 py-1 text-[11px] ${
                          on
                            ? "border-[var(--color-accent)] bg-[var(--color-accent)]/15 text-[var(--color-accent)]"
                            : "border-[var(--color-border-2)] text-[var(--color-text-muted)]"
                        }`}
                      >
                        {c.id}
                      </button>
                    );
                  })}
                </div>
              </Row>
            )}

            <SectionLabel>decision_strategy</SectionLabel>
            <Row label="kind">
              <Toggle
                options={[
                  { value: "PassOrFail", label: "PassOrFail" },
                  { value: "Adjustable", label: "Adjustable" },
                ]}
                value={t.strategy}
                onChange={(v) => setT({ ...t, strategy: v as Strategy })}
              />
            </Row>
            {t.strategy === "PassOrFail" ? (
              <>
                <BlockRow
                  label="decision_period"
                  value={t.decisionPeriod}
                  onChange={(v) => setT({ ...t, decisionPeriod: v })}
                  min={1}
                  max={14 * DAYS}
                />
                <PercRow
                  label="approve_threshold"
                  value={t.approveThreshold}
                  onChange={(v) => setT({ ...t, approveThreshold: v })}
                />
                <PercRow
                  label="reject_threshold"
                  value={t.rejectThreshold}
                  onChange={(v) => setT({ ...t, rejectThreshold: v })}
                />
              </>
            ) : (
              <>
                <BlockRow
                  label="initial_delay"
                  value={t.initialDelay}
                  onChange={(v) => {
                    setT({
                      ...t,
                      initialDelay: v,
                      maxDelay: Math.max(t.maxDelay, v),
                    });
                  }}
                  min={1}
                  max={3 * DAYS}
                />
                <BlockRow
                  label="max_delay"
                  value={t.maxDelay}
                  onChange={(v) => setT({ ...t, maxDelay: v })}
                  min={t.initialDelay}
                  max={14 * DAYS}
                />
                <PercRow
                  label="fast_track_threshold"
                  value={t.fastTrack}
                  onChange={(v) => setT({ ...t, fastTrack: v })}
                />
                <PercRow
                  label="cancel_threshold"
                  value={t.cancel}
                  onChange={(v) => setT({ ...t, cancel: v })}
                />
              </>
            )}
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel
            title="Integrity check"
            hint="invariants enforced at boot"
          >
            {validation.length === 0 ? (
              <div className="flex items-center gap-2">
                <Pill tone="success">PASS</Pill>
                <span className="text-[12.5px] text-[var(--color-text-muted)]">
                  This track would be accepted by{" "}
                  <code>TracksInfo::check_integrity</code>.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {validation.map((v, i) => (
                  <div
                    key={i}
                    className="flex gap-2 rounded-md border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 p-2 text-[12.5px] text-[var(--color-danger)]"
                  >
                    <Pill tone="danger">FAIL</Pill>
                    <span>{v}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Behaviour summary">
            <Behaviour t={t} />
          </Panel>

          <Panel title="Generated Rust">
            <pre className="overflow-x-auto rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3 font-[family-name:var(--font-mono)] text-[11.5px] leading-relaxed">
{generateRust(t)}
            </pre>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function validate(t: DraftTrack): string[] {
  const errs: string[] = [];
  if (t.voterMode === "union" && t.voterUnion.length === 0)
    errs.push("Union voter set is empty — no one could vote.");
  if (t.strategy === "PassOrFail") {
    if (t.decisionPeriod === 0)
      errs.push("PassOrFail: decision_period must be non-zero.");
    if (t.approveThreshold === 0)
      errs.push("PassOrFail: approve_threshold must be non-zero.");
    if (t.rejectThreshold === 0)
      errs.push("PassOrFail: reject_threshold must be non-zero.");
  } else {
    if (t.initialDelay === 0)
      errs.push("Adjustable: initial_delay must be non-zero.");
    if (t.maxDelay < t.initialDelay)
      errs.push("Adjustable: max_delay must be ≥ initial_delay.");
    if (t.fastTrack === 0)
      errs.push("Adjustable: fast_track_threshold must be non-zero.");
    if (t.cancel === 0)
      errs.push("Adjustable: cancel_threshold must be non-zero.");
    if (t.fastTrack + t.cancel <= 1.0)
      errs.push(
        "Adjustable: fast_track_threshold + cancel_threshold must exceed 100% so the cancel branch isn't masked by a fast-track on the same split.",
      );
  }
  return errs;
}

function Behaviour({ t }: { t: DraftTrack }) {
  const voterCount =
    t.voterMode === "single"
      ? COLLECTIVES.find((c) => c.id === t.voterSingle)!.maxMembers
      : t.voterUnion.reduce(
          (acc, id) =>
            acc + COLLECTIVES.find((c) => c.id === id)!.maxMembers,
          0,
        );

  if (t.strategy === "PassOrFail") {
    return (
      <div className="space-y-2 text-[13px] text-[var(--color-text-muted)]">
        <p className="m-0">
          Up to <strong>{voterCount}</strong> voters have{" "}
          <strong>{formatBlocks(t.decisionPeriod, BLOCK_TIME_S)}</strong> to
          reach a decision.
        </p>
        <p className="m-0">
          Approve when ≥{" "}
          <strong>{Math.ceil(t.approveThreshold * voterCount)}</strong>{" "}
          {t.approveThreshold === 2 / 3 ? "(2/3)" : ""} aye votes.
        </p>
        <p className="m-0">
          Reject when ≥{" "}
          <strong>{Math.ceil(t.rejectThreshold * voterCount)}</strong>{" "}
          nay votes.
        </p>
        <p className="m-0 text-[var(--color-text-dim)]">
          Otherwise the referendum expires at the deadline.
        </p>
      </div>
    );
  }
  // Adjustable: show key boundaries
  return (
    <div className="space-y-2 text-[13px] text-[var(--color-text-muted)]">
      <p className="m-0">
        Up to <strong>{voterCount}</strong> voters reschedule the call between
        <strong> 0</strong> and <strong>{formatBlocks(t.maxDelay, BLOCK_TIME_S)}</strong>.
      </p>
      <p className="m-0">
        At net = 0 the call dispatches at{" "}
        <strong>{formatBlocks(t.initialDelay, BLOCK_TIME_S)}</strong> after
        submit.
      </p>
      <p className="m-0">
        Fast-track at ≥{" "}
        <strong>{Math.ceil(t.fastTrack * voterCount)}</strong> ayes ({(t.fastTrack * 100).toFixed(0)}%).
      </p>
      <p className="m-0">
        Cancel at ≥{" "}
        <strong>{Math.ceil(t.cancel * voterCount)}</strong> nays ({(t.cancel * 100).toFixed(0)}%).
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
        <DelayPreview label="net = 0" delay={t.initialDelay} />
        <DelayPreview
          label={`net = +${Math.ceil(0.5 * t.fastTrack * voterCount)}`}
          delay={Math.floor(
            (1 - applyCurve(t.curve, 0.5)) * t.initialDelay,
          )}
        />
        <DelayPreview
          label={`net = −${Math.ceil(0.5 * t.cancel * voterCount)}`}
          delay={
            t.initialDelay +
            Math.floor(applyCurve(t.curve, 0.5) * (t.maxDelay - t.initialDelay))
          }
        />
      </div>
    </div>
  );
}

function DelayPreview({ label, delay }: { label: string; delay: number }) {
  return (
    <div>
      <div className="text-[10.5px] uppercase tracking-wide text-[var(--color-text-dim)]">
        {label}
      </div>
      <div className="mt-1 font-[family-name:var(--font-mono)] text-[12px] text-[var(--color-text)]">
        {formatBlocks(delay, BLOCK_TIME_S)}
      </div>
    </div>
  );
}

function generateRust(t: DraftTrack): string {
  const voter =
    t.voterMode === "single"
      ? `MemberSet::Single(CollectiveId::${t.voterSingle})`
      : `MemberSet::Union(alloc::vec![${t.voterUnion
          .map((c) => `CollectiveId::${c}`)
          .join(", ")}])`;
  const proposer =
    t.proposerKind === "none"
      ? "None"
      : `Some(MemberSet::Single(CollectiveId::${t.proposerCollective}))`;
  const strategy =
    t.strategy === "PassOrFail"
      ? `DecisionStrategy::PassOrFail {
        decision_period: ${t.decisionPeriod}u32,
        approve_threshold: Perbill::from_rational(${Math.round(t.approveThreshold * 1000)}u32, 1000u32),
        reject_threshold: Perbill::from_rational(${Math.round(t.rejectThreshold * 1000)}u32, 1000u32),
        on_approval: ApprovalAction::Execute,
    }`
      : `DecisionStrategy::Adjustable {
        initial_delay: ${t.initialDelay}u32,
        max_delay: ${t.maxDelay}u32,
        fast_track_threshold: Perbill::from_percent(${Math.round(t.fastTrack * 100)}),
        cancel_threshold: Perbill::from_percent(${Math.round(t.cancel * 100)}),
    }`;
  return `RefTrack {
    id: ${t.id}u8,
    info: RefTrackInfo {
        name: pad_name(b"${t.name}"),
        proposer_set: ${proposer},
        voter_set: ${voter},
        voting_scheme: VotingScheme::Signed,
        decision_strategy: ${strategy},
    },
}`;
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <code className="bg-transparent p-0 text-[12px] text-[var(--color-text-muted)]">
        {label}
      </code>
      <div>{children}</div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-2 border-t border-[var(--color-border)] pt-2 text-[10.5px] uppercase tracking-[0.1em] text-[var(--color-text-dim)]">
      {children}
    </div>
  );
}

function Toggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-md border border-[var(--color-border-2)] bg-[var(--color-bg)]">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`cursor-pointer px-3 py-1 text-[12px] transition-colors ${
            value === o.value
              ? "bg-[var(--color-accent)]/15 text-[var(--color-accent)]"
              : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function CollectivePicker({
  value,
  onChange,
}: {
  value: CollectiveId;
  onChange: (v: CollectiveId) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as CollectiveId)}
      className="rounded border border-[var(--color-border-2)] bg-[var(--color-bg)] px-2 py-1 text-[12.5px] text-[var(--color-text)] outline-none focus:border-[var(--color-accent)]"
    >
      {COLLECTIVES.map((c) => (
        <option key={c.id} value={c.id}>
          {c.id}
        </option>
      ))}
    </select>
  );
}

function BlockRow({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  return (
    <Row label={label}>
      <div className="flex items-center gap-2">
        <input
          type="range"
          value={value}
          min={min}
          max={max}
          step={HOURS / 2}
          onChange={(e) => onChange(parseInt(e.target.value))}
          className="w-40"
          style={{ accentColor: "var(--color-accent)" }}
        />
        <span className="w-24 text-right font-[family-name:var(--font-mono)] text-[12px] text-[var(--color-text)]">
          {formatBlocks(value, BLOCK_TIME_S)}
        </span>
      </div>
    </Row>
  );
}

function PercRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <Row label={label}>
      <div className="flex items-center gap-2">
        <input
          type="range"
          value={Math.round(value * 100)}
          min={0}
          max={100}
          onChange={(e) => onChange(parseInt(e.target.value) / 100)}
          className="w-40"
          style={{ accentColor: "var(--color-accent)" }}
        />
        <span className="w-12 text-right font-[family-name:var(--font-mono)] text-[12px] text-[var(--color-text)]">
          {(value * 100).toFixed(0)}%
        </span>
      </div>
    </Row>
  );
}
