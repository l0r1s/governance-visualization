import { useState } from "react";
import { CONFIG_KNOBS } from "../data/governance";
import { Panel, Pill } from "../ui/Panel";

export function ConfigReference() {
  const [filter, setFilter] = useState("");

  const visible = CONFIG_KNOBS.filter((k) =>
    [k.name, k.effect, k.failureMode, k.current]
      .join(" ")
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        Every governance knob in the runtime, what it does, and how the system
        fails if it's misconfigured. Almost all of these are compile-time —
        they ship with the WASM blob, so changes require a runtime upgrade
        (which itself goes through this governance flow).
      </p>

      <Panel
        title="All configuration knobs"
        hint={`${visible.length} / ${CONFIG_KNOBS.length} shown`}
      >
        <div className="mb-3">
          <input
            type="text"
            placeholder="Filter by name, effect, failure mode…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full rounded border border-[var(--color-border-2)] bg-[var(--color-bg)] px-3 py-2 text-[13px] text-[var(--color-text)] outline-none focus:border-[var(--color-accent)]"
          />
        </div>
        <table className="w-full text-left text-[12.5px]">
          <thead className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
            <tr>
              <th className="pb-2 pr-3">Knob</th>
              <th className="pb-2 pr-3">Type</th>
              <th className="pb-2 pr-3">Current</th>
              <th className="pb-2 pr-3">Effect</th>
              <th className="pb-2 pr-3">Failure mode</th>
            </tr>
          </thead>
          <tbody className="text-[var(--color-text)]">
            {visible.map((k) => (
              <tr
                key={k.name}
                className="border-t border-[var(--color-border)] align-top"
              >
                <td className="py-2 pr-3">
                  <code className="bg-transparent p-0 text-[12px]">{k.name}</code>
                </td>
                <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                  {k.type}
                </td>
                <td className="py-2 pr-3">
                  <span className="font-[family-name:var(--font-mono)] text-[11.5px]">
                    {k.current}
                  </span>
                </td>
                <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                  {k.effect}
                </td>
                <td className="py-2 pr-3 text-[var(--color-text-dim)]">
                  {k.failureMode}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel title="Snapshotting" hint="why this matters when changing config">
        <div className="grid grid-cols-2 gap-6 text-[13px]">
          <div className="space-y-3 text-[var(--color-text)]">
            <div className="flex items-center gap-2">
              <Pill tone="success">snapshotted</Pill>
              <span className="text-[var(--color-text-muted)]">
                Captured into <code>ReferendumInfo</code> at submit time.
              </span>
            </div>
            <ul className="m-0 space-y-1 pl-4 text-[var(--color-text-muted)]">
              <li>Track id and decision_strategy (entire enum value)</li>
              <li>
                Proposal payload (preimage hash; the inner call itself lives
                in pallet-preimage)
              </li>
              <li>Submitter account</li>
            </ul>
            <p className="m-0 text-[12px] text-[var(--color-text-dim)]">
              A runtime upgrade that flips thresholds or swaps the strategy
              only affects new submissions. Live referenda continue to resolve
              under their original rules.
            </p>
          </div>
          <div className="space-y-3 text-[var(--color-text)]">
            <div className="flex items-center gap-2">
              <Pill tone="warn">runtime-global (not snapshotted)</Pill>
              <span className="text-[var(--color-text-muted)]">
                Reshapes all live referenda on next evaluation.
              </span>
            </div>
            <ul className="m-0 space-y-1 pl-4 text-[var(--color-text-muted)]">
              <li>
                <code>Config::AdjustmentCurve</code> — swap reshapes the
                delay function for every live Adjustable referendum
              </li>
              <li>
                Voter-set membership (Economic / Building rotate; new
                members can vote on referenda existing when they joined?
                No — set is frozen at poll creation)
              </li>
              <li>Compile-time bounds: MaxMembers, MaxQueued, …</li>
            </ul>
          </div>
        </div>
      </Panel>

      <Panel title="Integrity tests">
        <p className="text-[13px] text-[var(--color-text-muted)]">
          Both pallets run an <code>integrity_test</code> at runtime
          construction. A misconfigured runtime panics at boot rather than
          shipping broken governance.
        </p>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
            <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
              pallet-multi-collective
            </div>
            <ul className="m-0 mt-2 space-y-1 pl-3 text-[12px] text-[var(--color-text)]">
              <li>· min_members &gt; MaxMembers → panic</li>
              <li>· max_members &gt; MaxMembers → panic</li>
              <li>· min_members &gt; max_members → panic</li>
              <li>· term_duration: Some(0) → panic (use None)</li>
            </ul>
          </div>
          <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
            <div className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
              pallet-referenda
            </div>
            <ul className="m-0 mt-2 space-y-1 pl-3 text-[12px] text-[var(--color-text)]">
              <li>· Duplicate track ids → panic</li>
              <li>· ApprovalAction::Review references unknown / non-Adjustable track → panic</li>
              <li>· PassOrFail: any zero threshold or zero period → panic</li>
              <li>
                · Adjustable: zero initial_delay / fast_track / cancel → panic
              </li>
              <li>· Adjustable: max_delay &lt; initial_delay → panic</li>
              <li>· Adjustable: fast_track + cancel ≤ 100% → panic</li>
            </ul>
          </div>
        </div>
        <p className="mt-3 text-[12.5px] text-[var(--color-text-muted)]">
          Plus two compile-time <code>const _: () = &#123; assert!(…) &#125;;</code>{" "}
          guards in <code>governance/mod.rs</code>:{" "}
          <code>MaxVoterSetSize ≥ widest union</code> and{" "}
          <code>MaxPendingCleanup ≥ MaxQueued</code>.
        </p>
      </Panel>
    </div>
  );
}
