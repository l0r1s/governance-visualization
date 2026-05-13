import { useEffect, useMemo, useState } from "react";
import { useNodesState, type Edge, type Node } from "@xyflow/react";
import { FlowGraph } from "@/components/flow/flow-graph";
import { nodeTypes } from "@/components/flow/nodes";
import { layoutWithDagre } from "@/components/flow/layout";
import { accentEdge, mutedEdge, tonedEdge } from "@/components/flow/edges";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type PalletName = "multi-collective" | "referenda" | "signed-voting" | "scheduler" | "runtime";

interface StateDetail {
  id: string;
  label: string;
  pallet: PalletName;
  actor: string;
  detail: string;
  storage: string;
  hooks: string;
}

const STATE_DETAILS: Record<string, StateDetail> = {
  submit: {
    id: "submit",
    label: "Submit (Track 0)",
    actor: "Proposer (∈ CollectiveId::Proposers)",
    pallet: "referenda",
    detail: "A proposer submits a call on Track 0. The decision strategy and track rules are snapshotted.",
    storage: "ReferendumInfoFor[i] = Ongoing { ... }",
    hooks: "SignedVoting::on_poll_created snapshots VoterSet[i] = Triumvirate",
  },
  "ongoing-0": {
    id: "ongoing-0",
    label: "Ongoing (PassOrFail)",
    actor: "Triumvirate member",
    pallet: "signed-voting",
    detail: "Members vote. Eligibility is checked against the frozen snapshot. advance_referendum evaluates the tally.",
    storage: "VotingFor[acct, i] = true; TallyOf[i].approval += 1",
    hooks: "Polls::on_tally_updated → Referenda arms an alarm",
  },
  delegated: {
    id: "delegated",
    label: "Delegated (Approved)",
    actor: "Scheduler / advance_referendum",
    pallet: "referenda",
    detail: "Triumvirate approval threshold reached. Track 0 is terminal. The call is delegated to Track 1 via Review action.",
    storage: "ReferendumStatus::Delegated(now)",
    hooks: "SignedVoting::on_poll_completed; Referenda::do_submit_review",
  },
  "ongoing-1": {
    id: "ongoing-1",
    label: "Ongoing (Adjustable)",
    actor: "Economic + Building members",
    pallet: "signed-voting",
    detail: "Voting shifts the scheduled dispatch delay dynamically. Net approval pulls it to 0, net rejection to max_delay.",
    storage: "TallyOf[i'] updated",
    hooks: "advance_referendum reschedules the enact task via do_adjust_delay",
  },
  "fasttracked-1": {
    id: "fasttracked-1",
    label: "FastTracked",
    actor: "Scheduler / advance_referendum",
    pallet: "referenda",
    detail: "Net approval reached fast_track_threshold. The delay is set to 0 and enactment is rescheduled for the very next block.",
    storage: "ReferendumStatus::FastTracked(now)",
    hooks: "Scheduler::schedule(task, next_block)",
  },
  "cancelled-1": {
    id: "cancelled-1",
    label: "Cancelled",
    actor: "Scheduler / advance_referendum",
    pallet: "referenda",
    detail: "Net rejection reached cancel_threshold. The enactment task is unscheduled and the referendum terminates.",
    storage: "ReferendumStatus::Cancelled(now)",
    hooks: "Scheduler::cancel(task_name)",
  },
  "enacted-1": {
    id: "enacted-1",
    label: "Enacted",
    actor: "Scheduler",
    pallet: "scheduler",
    detail: "The delay period expires (or was fast-tracked). The scheduler triggers Pallet::enact() which dispatches the inner call with Root origin.",
    storage: "ReferendumStatus::Enacted(now)",
    hooks: "Inner call dispatched with root origin",
  },
  "rejected-0": {
    id: "rejected-0",
    label: "Rejected",
    actor: "advance_referendum",
    pallet: "referenda",
    detail: "Triumvirate rejection threshold reached. The referendum is terminated early.",
    storage: "ReferendumStatus::Rejected(now)",
    hooks: "SignedVoting::on_poll_completed",
  },
  "expired-0": {
    id: "expired-0",
    label: "Expired",
    actor: "advance_referendum",
    pallet: "referenda",
    detail: "Decision period elapsed without crossing approve or reject thresholds. Referendum fails by default.",
    storage: "ReferendumStatus::Expired(now)",
    hooks: "SignedVoting::on_poll_completed",
  },
  "killed-0": {
    id: "killed-0",
    label: "Killed",
    actor: "KillOrigin (Root)",
    pallet: "referenda",
    detail: "An admin manually kills the referendum on track 0. Bypasses all voting rules. Cancels any pending enactment.",
    storage: "ReferendumStatus::Killed(now)",
    hooks: "SignedVoting::on_poll_completed",
  },
  "killed-1": {
    id: "killed-1",
    label: "Killed",
    actor: "KillOrigin (Root)",
    pallet: "referenda",
    detail: "An admin manually kills the referendum on track 1. Bypasses all voting rules. Cancels any pending enactment.",
    storage: "ReferendumStatus::Killed(now)",
    hooks: "Scheduler::cancel(task_name) if applicable",
  },
};

const PALLET_BADGE: Record<PalletName, { variant: "accent" | "info" | "success" | "warn" | "outline"; label: string }> = {
  "multi-collective": { variant: "accent", label: "multi-collective" },
  referenda: { variant: "info", label: "referenda" },
  "signed-voting": { variant: "success", label: "signed-voting" },
  scheduler: { variant: "warn", label: "scheduler" },
  runtime: { variant: "outline", label: "runtime" },
};

export function Lifecycle() {
  const [selectedId, setSelectedId] = useState<string>("submit");

  const edges = useMemo<Edge[]>(
    () => [
      mutedEdge("e-sub", "submit", "ongoing-0"),
      tonedEdge("e-rej0", "ongoing-0", "rejected-0", "≥ reject_threshold", "destructive"),
      mutedEdge("e-exp0", "ongoing-0", "expired-0", "decision_period"),
      tonedEdge("e-del", "ongoing-0", "delegated", "≥ approve_threshold", "success"),
      mutedEdge("e-kill0", "ongoing-0", "killed-0", "kill origin"),

      accentEdge("e-handoff", "delegated", "ongoing-1", "do_submit_review"),

      tonedEdge("e-can1", "ongoing-1", "cancelled-1", "net rej ≥ cancel_threshold", "destructive"),
      tonedEdge("e-ft1", "ongoing-1", "fasttracked-1", "net app ≥ fast_track", "success"),
      mutedEdge("e-enact1", "ongoing-1", "enacted-1", "delay expires"),
      mutedEdge("e-kill1", "ongoing-1", "killed-1", "kill origin"),

      tonedEdge("e-ftenact", "fasttracked-1", "enacted-1", "next block", "success"),
    ],
    [],
  );

  const initialNodes = useMemo<Node[]>(() => {
    const raw: Node[] = [
      { id: "submit", type: "state", position: { x: 0, y: 0 }, data: { label: "submit", sub: "Track 0", tone: "primary" } },
      { id: "ongoing-0", type: "state", position: { x: 0, y: 0 }, data: { label: "Ongoing", sub: "Triumvirate", tone: "info" } },
      { id: "rejected-0", type: "state", position: { x: 0, y: 0 }, data: { label: "Rejected", tone: "destructive" } },
      { id: "expired-0", type: "state", position: { x: 0, y: 0 }, data: { label: "Expired", tone: "warn" } },
      { id: "killed-0", type: "state", position: { x: 0, y: 0 }, data: { label: "Killed", tone: "muted" } },
      
      { id: "delegated", type: "state", position: { x: 0, y: 0 }, data: { label: "Delegated", sub: "ApprovalAction::Review", tone: "success" } },
      
      { id: "ongoing-1", type: "state", position: { x: 0, y: 0 }, data: { label: "Ongoing", sub: "Track 1 (Review)", tone: "info" } },
      { id: "cancelled-1", type: "state", position: { x: 0, y: 0 }, data: { label: "Cancelled", tone: "destructive" } },
      { id: "fasttracked-1", type: "state", position: { x: 0, y: 0 }, data: { label: "FastTracked", tone: "success" } },
      { id: "enacted-1", type: "state", position: { x: 0, y: 0 }, data: { label: "Enacted", sub: "Dispatched", tone: "success" } },
      { id: "killed-1", type: "state", position: { x: 0, y: 0 }, data: { label: "Killed", tone: "muted" } },
    ];
    return layoutWithDagre(raw, edges, {
      direction: "TB",
      ranksep: 90,
      nodesep: 60,
      edgesep: 32,
    });
    // Layout runs once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);

  useEffect(() => {
    setNodes((nds) =>
      nds.map((n) => ({
        ...n,
        data: { ...n.data, selected: n.id === selectedId },
      })),
    );
  }, [selectedId, setNodes]);

  const onNodeClick = (_: React.MouseEvent, node: Node) => {
    setSelectedId(node.id);
  };

  const current = STATE_DETAILS[selectedId] ?? STATE_DETAILS["submit"];

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        The complete state machine for a referendum. A proposal begins on{" "}
        <strong className="text-foreground">Track 0 (PassOrFail)</strong>. If approved by the Triumvirate,
        it transitions to <code>Delegated</code> and is handed off to{" "}
        <strong className="text-foreground">Track 1 (Adjustable)</strong> where the broader collectives evaluate it.{" "}
        <span className="text-foreground">Click any state to inspect its details and side effects.</span>
      </p>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            Lifecycle Graph
          </CardTitle>
          <CardDescription>
            Pan, zoom, drag nodes, click to inspect
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FlowGraph
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onNodeClick={onNodeClick}
            height={520}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="font-mono text-[14px]">
                {current.label}
              </CardTitle>
              <Badge variant={PALLET_BADGE[current.pallet].variant}>
                {PALLET_BADGE[current.pallet].label}
              </Badge>
            </div>
            <CardDescription>{current.actor}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <SectionLabel>Detail</SectionLabel>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {current.detail}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
              Side effects
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <SectionLabel>Storage delta</SectionLabel>
              <div className="mt-1 rounded-md border bg-muted/40 p-2 font-mono text-[11.5px] text-muted-foreground">
                {current.storage}
              </div>
            </div>
            <div>
              <SectionLabel>Hooks fired</SectionLabel>
              <div className="mt-1 rounded-md border bg-muted/40 p-2 font-mono text-[11.5px] text-muted-foreground">
                {current.hooks}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
      {children}
    </div>
  );
}
