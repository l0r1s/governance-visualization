import { useState } from "react";
import { COLLECTIVES, type CollectiveInfo } from "@/data/governance";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

export function Collectives() {
  const [active, setActive] = useState<CollectiveInfo>(COLLECTIVES[0]);

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        Five named collectives live in <code>pallet-multi-collective</code>.
        Each is a sorted membership list keyed by{" "}
        <code>CollectiveId</code>. Two are curated; two rotate on a 60-day
        term boundary; one is synced incrementally from{" "}
        <code>pallet-subtensor</code>.
      </p>

      <Tabs
        value={active.id}
        onValueChange={(v) =>
          setActive(COLLECTIVES.find((c) => c.id === v) ?? COLLECTIVES[0])
        }
      >
        <TabsList className="grid w-full grid-cols-5">
          {COLLECTIVES.map((c) => (
            <TabsTrigger key={c.id} value={c.id}>
              <span className="font-mono text-[11.5px]">{c.name}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="font-mono text-[14px]">{active.name}</CardTitle>
              <Badge variant={active.curated ? "info" : "success"}>
                {active.curated ? "curated" : "rotating"}
              </Badge>
            </div>
            <CardDescription>{active.role}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/40 p-3 text-[12.5px]">
              <KV k="CollectiveId" v={active.id} />
              <KV k="min_members" v={String(active.minMembers)} />
              <KV k="max_members" v={String(active.maxMembers)} />
              <KV
                k="term_duration"
                v={
                  active.termDurationDays
                    ? `${active.termDurationDays} days`
                    : "None"
                }
              />
              <div className="col-span-2">
                <Separator className="my-2" />
                <KV k="membership source" v={active.source} mono={false} />
              </div>
            </div>
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              {active.notes}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
              Membership lifecycle
            </CardTitle>
          </CardHeader>
          <CardContent>
            {active.termDurationDays ? (
              <RotationDiagram days={active.termDurationDays} />
            ) : active.id === "EconomicEligible" ? (
              <EligibleSyncDiagram />
            ) : (
              <CuratedDiagram />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            How each collective is populated
          </CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-left text-[12.5px]">
            <thead className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="pb-2 pr-3">Collective</th>
                <th className="pb-2 pr-3">Populated by</th>
                <th className="pb-2 pr-3">Trigger</th>
                <th className="pb-2 pr-3">Ranking</th>
              </tr>
            </thead>
            <tbody className="text-foreground">
              <Row
                name="proposers"
                by="add_member / remove_member"
                trig="On-chain extrinsic (Root)"
                rank="—"
              />
              <Row
                name="triumvirate"
                by="add_member / swap_member"
                trig="On-chain extrinsic (Root)"
                rank="—"
              />
              <Row
                name="economic"
                by="set_members via OnNewTerm"
                trig="block % 60d == 0"
                rank="Top 16 by total TAO stake"
              />
              <Row
                name="building"
                by="set_members via OnNewTerm"
                trig="block % 60d == 0"
                rank="Top 16 subnet owners by SubnetMovingPrice (age ≥ 180d)"
              />
              <Row
                name="economic_eligible"
                by="do_add_member / do_remove_member"
                trig="OnRootRegistrationChange hook"
                rank="Any coldkey with ≥1 root-registered hotkey"
              />
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

function KV({
  k,
  v,
  mono = true,
}: {
  k: string;
  v: string;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10.5px] uppercase tracking-wide text-muted-foreground">
        {k}
      </span>
      <span className={mono ? "font-mono text-[12.5px] text-foreground" : "text-[12.5px] text-foreground"}>
        {v}
      </span>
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
    <tr className="border-t">
      <td className="py-2 pr-3 align-top">
        <code className="bg-transparent p-0 font-mono">{name}</code>
      </td>
      <td className="py-2 pr-3 align-top text-muted-foreground">{by}</td>
      <td className="py-2 pr-3 align-top text-muted-foreground">{trig}</td>
      <td className="py-2 pr-3 align-top text-muted-foreground">{rank}</td>
    </tr>
  );
}

function RotationDiagram({ days }: { days: number }) {
  return (
    <div className="space-y-3">
      <p className="m-0 text-[12.5px] text-muted-foreground">
        Rotates every {days} days. <code>OnNewTerm</code> fires when{" "}
        <code>block_number % term_duration == 0</code>; the runtime hook
        re-ranks membership and replaces the list via <code>set_members</code>.
      </p>
      <div className="relative my-10 h-1.5 rounded-full bg-muted">
        <div className="absolute inset-0 flex items-center justify-between px-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="relative">
              <div className="h-3 w-3 rounded-full border-2 border-primary bg-card" />
              <div className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">
                T+{i * days}d
              </div>
              <div className="absolute top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-muted-foreground">
                {i === 0 ? "force_rotate" : "re-rank"}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="m-0 text-[12px] leading-relaxed text-muted-foreground">
        The first term is bootstrapped via <code>force_rotate</code> (the
        natural cadence only fires at the first boundary). Active polls
        snapshot the voter set at creation, so a rotation does not
        retroactively invalidate votes.
      </p>
    </div>
  );
}

function EligibleSyncDiagram() {
  return (
    <div className="space-y-3 text-[13px] text-muted-foreground">
      <p className="m-0">
        Incrementally synced via <code>OnRootRegistrationChange</code>, fired
        by <code>pallet-subtensor</code> whenever a coldkey crosses the 0↔1
        boundary in <code>RootRegisteredHotkeyCount</code>.
      </p>
      <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-[11.5px] leading-relaxed text-foreground">
{`// subtensor::do_root_register
RootRegisteredHotkeyCount[ck] += 1;
if count was 0:
    OnRootRegistrationChange::on_added(&ck);
    → multi_collective::do_add_member(EconomicEligible, ck)`}
      </pre>
      <p className="m-0">
        On each Economic rotation, the top <code>ECONOMIC_SIZE</code> from
        this pool are projected into the Economic collective ranked by{" "}
        <code>get_total_stake_for_coldkey</code>.
      </p>
    </div>
  );
}

function CuratedDiagram() {
  return (
    <div className="space-y-3 text-[13px] text-muted-foreground">
      <p className="m-0">
        Curated membership. Updated only by privileged extrinsics from{" "}
        <code>T::AddOrigin</code> / <code>T::SwapOrigin</code>:
      </p>
      <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-[11.5px] leading-relaxed text-foreground">
{`multi_collective::add_member(id, account)
multi_collective::remove_member(id, account)
multi_collective::swap_member(id, out, in)
multi_collective::set_members(id, sorted)`}
      </pre>
      <p className="m-0">
        No rotation hook — <code>term_duration: None</code> ensures{" "}
        <code>force_rotate</code> rejects with{" "}
        <code>CollectiveDoesNotRotate</code>.
      </p>
    </div>
  );
}
