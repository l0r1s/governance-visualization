import { useCallback, useEffect, useMemo, useState } from "react";
import { useNodesState, type Edge, type Node } from "@xyflow/react";
import { FlowGraph, type NodeClickHandler } from "@/components/flow/flow-graph";
import { nodeTypes } from "@/components/flow/nodes";
import { layoutWithDagre } from "@/components/flow/layout";
import { accentEdge, mutedEdge } from "@/components/flow/edges";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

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
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const edges: Edge[] = useMemo(
    () => [
      mutedEdge("runtime-referenda", "runtime", "referenda", "TracksInfo impl"),
      mutedEdge(
        "mc-referenda",
        "multi-collective",
        "referenda",
        "CollectiveInspect::members_of",
      ),
      mutedEdge(
        "referenda-sv",
        "referenda",
        "signed-voting",
        "OnPollCreated · OnPollCompleted",
        { offset: -45 }
      ),
      accentEdge(
        "sv-referenda",
        "signed-voting",
        "referenda",
        "Polls::on_tally_updated",
        { offset: 45 }
      ),
    ],
    [],
  );

  const initialNodes = useMemo<Node[]>(() => {
    const raw: Node[] = [
      {
        id: "runtime",
        type: "pallet",
        position: { x: 0, y: 0 },
        data: {
          label: "runtime/governance",
          sub: "Tracks · Collectives · AdjustmentCurve",
          tone: "muted",
          badge: "config",
        },
        selectable: false,
      },
      {
        id: "multi-collective",
        type: "pallet",
        position: { x: 0, y: 0 },
        data: {
          label: "pallet-multi-collective",
          sub: "Members of each CollectiveId",
          tone: "primary",
          badge: "membership",
        },
      },
      {
        id: "referenda",
        type: "pallet",
        position: { x: 0, y: 0 },
        data: {
          label: "pallet-referenda",
          sub: "Lifecycle + scheduler",
          tone: "info",
          badge: "state machine",
        },
      },
      {
        id: "signed-voting",
        type: "pallet",
        position: { x: 0, y: 0 },
        data: {
          label: "pallet-signed-voting",
          sub: "Per-account vote backend",
          tone: "success",
          badge: "voting",
        },
      },
    ];
    return layoutWithDagre(raw, edges, {
      direction: "TB",
      ranksep: 110,
      nodesep: 80,
      edgesep: 36,
    });
    // Layout runs once; subsequent re-renders only sync `data.selected`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);

  // Sync `selected` flag without disturbing manual drag positions.
  useEffect(() => {
    setNodes((nds) =>
      nds.map((n) =>
        n.id === "runtime"
          ? n
          : { ...n, data: { ...n.data, selected: n.id === selectedId } },
      ),
    );
  }, [selectedId, setNodes]);

  const onNodeClick = useCallback<NodeClickHandler>((_, node) => {
    if (PALLETS[node.id]) setSelectedId(node.id);
  }, []);

  const selected = selectedId ? PALLETS[selectedId] : null;

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        Three pallets compose into the governance system. They share nothing
        but well-defined traits — you can swap any of them for an alternative
        implementation. The runtime in <code>runtime/src/governance/</code>{" "}
        wires them together with concrete collectives, tracks, and an
        adjustment curve.{" "}
        <span className="text-foreground">
          Click a pallet to inspect its responsibilities, storage, and
          configuration.
        </span>
      </p>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            Data flow
          </CardTitle>
          <CardDescription>Pan, zoom, drag nodes, click to inspect</CardDescription>
        </CardHeader>
        <CardContent>
          <FlowGraph
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onNodeClick={onNodeClick}
            height={420}
          />
        </CardContent>
      </Card>

      {selected ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="font-mono text-[14px]">{selected.name}</CardTitle>
              <Badge variant="accent">{selected.id}</Badge>
            </div>
            <CardDescription>{selected.role}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-6">
            <div>
              <SectionLabel>Responsibilities</SectionLabel>
              <ul className="m-0 mt-2 space-y-1 pl-0">
                {selected.responsibilities.map((r) => (
                  <li key={r} className="list-none text-[13px] leading-snug text-foreground">
                    · {r}
                  </li>
                ))}
              </ul>
              <SectionLabel className="mt-5">Extrinsics</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selected.extrinsics.map((x) => (
                  <code key={x} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11.5px]">
                    {x}
                  </code>
                ))}
              </div>
            </div>
            <div>
              <SectionLabel>Storage</SectionLabel>
              <div className="mt-2 space-y-1 font-mono text-[11.5px] text-muted-foreground">
                {selected.storage.map((s) => (
                  <div key={s}>{s}</div>
                ))}
              </div>
              <SectionLabel className="mt-5">Configurable</SectionLabel>
              <ul className="m-0 mt-2 space-y-1 pl-0">
                {selected.configurables.map((c) => (
                  <li key={c} className="list-none text-[12.5px] leading-snug text-muted-foreground">
                    · {c}
                  </li>
                ))}
              </ul>
            </div>
            <div className="col-span-2">
              <Separator className="mb-3" />
              <div className="flex gap-2 rounded-md border bg-muted/40 p-3 text-[12.5px] text-muted-foreground">
                <Badge variant="info" className="self-start">
                  note
                </Badge>
                <span>{selected.notes}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
              Runtime wiring
            </CardTitle>
            <CardDescription>
              How the runtime connects the three pallets in{" "}
              <code>runtime/src/governance/mod.rs</code>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-md border bg-muted/40 p-4 font-mono text-[12px] leading-relaxed text-foreground">
{`impl pallet_multi_collective::Config for Runtime {
    type CollectiveId  = CollectiveId;     // 5 variants
    type Collectives   = Collectives;      // CollectivesInfo impl
    type OnNewTerm     = TermManagement;   // rotates Economic/Building
    type MaxMembers    = ConstU32<64>;
}

impl pallet_referenda::Config for Runtime {
    type Tracks            = tracks::Tracks;            // Triumvirate + Review
    type AdjustmentCurve   = LinearAdjustmentCurve;
    type OnPollCreated     = SignedVoting;
    type OnPollCompleted   = SignedVoting;
}

impl pallet_signed_voting::Config for Runtime {
    type Scheme = VotingScheme::Signed;
    type Polls  = Referenda;
}`}
            </pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SectionLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground ${
        className ?? ""
      }`}
    >
      {children}
    </div>
  );
}
