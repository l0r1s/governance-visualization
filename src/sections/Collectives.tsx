import { useState } from "react";
import { COLLECTIVES, type CollectiveInfo } from "../data/governance";
import { KV, Panel, Pill } from "../ui/Panel";

export function Collectives() {
  const [selected, setSelected] = useState<CollectiveInfo>(COLLECTIVES[0]);

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-[var(--color-text-muted)]">
        Five named collectives live in <code>pallet-multi-collective</code>.
        Each is a sorted membership list keyed by{" "}
        <code>CollectiveId</code>. Two are curated (Proposers, Triumvirate);
        two rotate on a 60-day term boundary (Economic, Building); one is
        synced incrementally from <code>pallet-subtensor</code>{" "}
        (EconomicEligible).
      </p>

      <div className="grid grid-cols-5 gap-3">
        {COLLECTIVES.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelected(c)}
            className={`cursor-pointer rounded-lg border bg-[var(--color-panel)] p-4 text-left transition-colors ${
              selected.id === c.id
                ? "border-[var(--color-accent)] shadow-[0_0_0_1px_var(--color-accent)]"
                : "border-[var(--color-border)] hover:border-[var(--color-border-2)]"
            }`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <code className="bg-transparent p-0 text-[12px] text-[var(--color-text)]">
                {c.name}
              </code>
              <Pill tone={c.curated ? "info" : "success"}>
                {c.curated ? "curated" : "rotating"}
              </Pill>
            </div>
            <div className="mt-2 text-[12.5px] leading-snug text-[var(--color-text-muted)]">
              {c.role}
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-[family-name:var(--font-mono)] text-[18px] text-[var(--color-text)]">
                {c.maxMembers}
              </span>
              <span className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
                max
              </span>
            </div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-6">
        <Panel title={`${selected.name} · detail`}>
          <div className="space-y-3">
            <p className="m-0 text-[13px] text-[var(--color-text)]">
              {selected.role}
            </p>
            <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3">
              <KV k="CollectiveId" v={selected.id} />
              <KV k="min_members" v={String(selected.minMembers)} />
              <KV k="max_members" v={String(selected.maxMembers)} />
              <KV
                k="term_duration"
                v={
                  selected.termDurationDays
                    ? `${selected.termDurationDays} days`
                    : "None (curated)"
                }
              />
              <KV k="membership source" v={selected.source} mono={false} />
            </div>
            <div className="text-[12.5px] leading-relaxed text-[var(--color-text-muted)]">
              {selected.notes}
            </div>
          </div>
        </Panel>

        <Panel title="Membership lifecycle">
          <Timeline collective={selected} />
        </Panel>
      </div>

      <Panel title="How each collective is populated">
        <table className="w-full text-left text-[12.5px]">
          <thead className="text-[11px] uppercase tracking-wide text-[var(--color-text-dim)]">
            <tr>
              <th className="pb-2 pr-3">Collective</th>
              <th className="pb-2 pr-3">Populated by</th>
              <th className="pb-2 pr-3">Trigger</th>
              <th className="pb-2 pr-3">Ranking criterion</th>
            </tr>
          </thead>
          <tbody className="text-[var(--color-text)]">
            <Row
              name="proposers"
              by="add_member / remove_member (Root)"
              trig="On-chain extrinsic"
              rank="—"
            />
            <Row
              name="triumvirate"
              by="add_member / swap_member (Root)"
              trig="On-chain extrinsic"
              rank="—"
            />
            <Row
              name="economic"
              by="set_members via OnNewTerm hook"
              trig="block_number % 60d == 0"
              rank="Top 16 coldkeys by total TAO stake"
            />
            <Row
              name="building"
              by="set_members via OnNewTerm hook"
              trig="block_number % 60d == 0"
              rank="Top 16 subnet owners by SubnetMovingPrice (subnet age ≥ 180d)"
            />
            <Row
              name="economic_eligible"
              by="do_add_member / do_remove_member (no origin check)"
              trig="OnRootRegistrationChange hook"
              rank="Any coldkey with ≥1 root-registered hotkey"
            />
          </tbody>
        </table>
      </Panel>
    </div>
  );
}

function Row({
  name,
  by,
  trig,
  rank,
}: {
  name: string;
  by: string;
  trig: string;
  rank: string;
}) {
  return (
    <tr className="border-t border-[var(--color-border)]">
      <td className="py-2 pr-3">
        <code className="bg-transparent p-0">{name}</code>
      </td>
      <td className="py-2 pr-3 text-[var(--color-text-muted)]">{by}</td>
      <td className="py-2 pr-3 text-[var(--color-text-muted)]">{trig}</td>
      <td className="py-2 pr-3 text-[var(--color-text-muted)]">{rank}</td>
    </tr>
  );
}

function Timeline({ collective }: { collective: CollectiveInfo }) {
  if (collective.termDurationDays) {
    return (
      <div className="space-y-4">
        <div className="text-[12.5px] text-[var(--color-text-muted)]">
          Rotates every {collective.termDurationDays} days.{" "}
          <code>OnNewTerm</code> fires when{" "}
          <code>block_number % term_duration == 0</code>; the runtime hook
          re-ranks membership and replaces the list via{" "}
          <code>set_members</code>.
        </div>
        <svg viewBox="0 0 600 140" className="w-full">
          <line
            x1={20}
            y1={70}
            x2={580}
            y2={70}
            stroke="var(--color-border-2)"
            strokeWidth={1}
          />
          {[0, 1, 2, 3, 4].map((i) => {
            const x = 20 + (i * 560) / 4;
            return (
              <g key={i}>
                <line
                  x1={x}
                  y1={60}
                  x2={x}
                  y2={80}
                  stroke="var(--color-accent)"
                  strokeWidth={2}
                />
                <text
                  x={x}
                  y={50}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--color-text-muted)"
                  fontFamily="var(--font-mono)"
                >
                  T+{i * collective.termDurationDays!}d
                </text>
                <text
                  x={x}
                  y={100}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--color-text-dim)"
                >
                  {i === 0 ? "force_rotate" : "re-rank"}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="text-[12px] text-[var(--color-text-muted)]">
          The first term is bootstrapped via <code>force_rotate</code> (the
          natural cadence only fires at the first boundary, which could be
          months in). Active polls snapshot the voter set at creation, so a
          rotation does not retroactively invalidate votes.
        </div>
      </div>
    );
  }
  if (collective.id === "EconomicEligible") {
    return (
      <div className="space-y-3 text-[13px] text-[var(--color-text-muted)]">
        <div>
          Incrementally synced via{" "}
          <code>OnRootRegistrationChange</code>, fired by{" "}
          <code>pallet-subtensor</code> whenever a coldkey crosses the 0↔1
          boundary in <code>RootRegisteredHotkeyCount</code>.
        </div>
        <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3 font-[family-name:var(--font-mono)] text-[12px]">
          <div className="text-[var(--color-text-dim)]">
            // subtensor::do_root_register
          </div>
          <div>RootRegisteredHotkeyCount[ck] += 1;</div>
          <div>
            <span className="text-[var(--color-accent)]">if</span> count was 0:
          </div>
          <div className="ml-4">
            OnRootRegistrationChange::on_added(&ck);
          </div>
          <div className="ml-4 text-[var(--color-info)]">
            → multi_collective::do_add_member(EconomicEligible, ck)
          </div>
        </div>
        <div>
          On each Economic rotation, the top{" "}
          <code>ECONOMIC_SIZE</code> from this pool are projected into the
          Economic collective ranked by{" "}
          <code>get_total_stake_for_coldkey</code>.
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-[13px] text-[var(--color-text-muted)]">
      <div>
        Curated membership. Updated only by privileged extrinsics from{" "}
        <code>T::AddOrigin</code> / <code>T::SwapOrigin</code>:
      </div>
      <div className="rounded-md border border-[var(--color-border-2)] bg-[var(--color-panel-2)] p-3 font-[family-name:var(--font-mono)] text-[12px]">
        <div>multi_collective::add_member(id, account)</div>
        <div>multi_collective::remove_member(id, account)</div>
        <div>multi_collective::swap_member(id, out, in)</div>
        <div>multi_collective::set_members(id, sorted)</div>
      </div>
      <div>
        No rotation hook — <code>term_duration: None</code>{" "}
        ensures <code>force_rotate</code> rejects with{" "}
        <code>CollectiveDoesNotRotate</code>.
      </div>
    </div>
  );
}
