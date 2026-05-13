import { useMemo, useState } from "react";
import { useNodesState, type Edge, type Node } from "@xyflow/react";
import { TRACKS, BLOCK_TIME_S, type TrackInfo } from "@/data/governance";
import { formatBlocks } from "@/lib/curves";
import { FlowGraph } from "@/components/flow/flow-graph";
import { nodeTypes } from "@/components/flow/nodes";
import { layoutWithDagre } from "@/components/flow/layout";
import { mutedEdge, tonedEdge } from "@/components/flow/edges";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";

export function Tracks() {
  const [selectedId, setSelectedId] = useState<number>(TRACKS[0].id);
  const selected = TRACKS.find((t) => t.id === selectedId) ?? TRACKS[0];

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        A track is the unit of policy in <code>pallet-referenda</code>. It
        declares who can submit, who can vote, the voting scheme, and the
        decision strategy. The runtime defines exactly two tracks today —{" "}
        <strong className="text-foreground">Triumvirate (track 0)</strong> for
        approval and{" "}
        <strong className="text-foreground">Review (track 1)</strong> for
        collective oversight. Track 0 hands approved proposals to track 1 via{" "}
        <code>ApprovalAction::Review</code>.
      </p>

      <Tabs
        value={String(selectedId)}
        onValueChange={(v) => setSelectedId(Number(v))}
      >
        <TabsList className="grid w-full max-w-md grid-cols-2">
          {TRACKS.map((t) => (
            <TabsTrigger key={t.id} value={String(t.id)}>
              <span className="font-mono text-[10.5px] text-muted-foreground">
                {String(t.id).padStart(2, "0")}
              </span>
              <span className="ml-2">{t.name}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="font-mono text-[14px]">
                track {selected.id} · {selected.name}
              </CardTitle>
              <Badge
                variant={selected.decisionStrategy.kind === "PassOrFail" ? "info" : "warn"}
              >
                {selected.decisionStrategy.kind}
              </Badge>
            </div>
            <CardDescription>{selected.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <ConfigRow
              k="proposer_set"
              v={
                selected.proposerSet
                  ? `Single(${selected.proposerSet.collective})`
                  : "None"
              }
              tone={selected.proposerSet ? "default" : "destructive"}
            />
            <ConfigRow
              k="voter_set"
              v={
                selected.voterSet.kind === "Single"
                  ? `Single(${selected.voterSet.collective})`
                  : `Union(${selected.voterSet.collectives.join(", ")})`
              }
            />
            <ConfigRow k="voting_scheme" v={selected.votingScheme} />
            {selected.decisionStrategy.kind === "PassOrFail" ? (
              <>
                <ConfigRow
                  k="decision_period"
                  v={formatBlocks(
                    selected.decisionStrategy.decisionPeriodBlocks,
                    BLOCK_TIME_S,
                  )}
                />
                <ConfigRow
                  k="approve_threshold"
                  v={`${(selected.decisionStrategy.approveThreshold * 100).toFixed(0)}%`}
                />
                <ConfigRow
                  k="reject_threshold"
                  v={`${(selected.decisionStrategy.rejectThreshold * 100).toFixed(0)}%`}
                />
                <ConfigRow
                  k="on_approval"
                  v={
                    selected.decisionStrategy.onApproval.type === "Execute"
                      ? "Execute (this index)"
                      : `Review { track: ${selected.decisionStrategy.onApproval.track} }`
                  }
                />
              </>
            ) : (
              <>
                <ConfigRow
                  k="initial_delay"
                  v={formatBlocks(
                    selected.decisionStrategy.initialDelayBlocks,
                    BLOCK_TIME_S,
                  )}
                />
                <ConfigRow
                  k="max_delay"
                  v={formatBlocks(
                    selected.decisionStrategy.maxDelayBlocks,
                    BLOCK_TIME_S,
                  )}
                />
                <ConfigRow
                  k="fast_track_threshold"
                  v={`${(selected.decisionStrategy.fastTrackThreshold * 100).toFixed(0)}%`}
                />
                <ConfigRow
                  k="cancel_threshold"
                  v={`${(selected.decisionStrategy.cancelThreshold * 100).toFixed(0)}%`}
                />
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
              State machine
            </CardTitle>
            <CardDescription>Auto-laid out · pan, zoom, drag states</CardDescription>
          </CardHeader>
          <CardContent>
            <StateMachineGraph key={selected.id} track={selected} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
            Why review (track 1) has{" "}
            <code className="text-[12px] normal-case tracking-normal">
              proposer_set: None
            </code>
          </CardTitle>
          <CardDescription>Load-bearing invariant</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-6">
          <div className="space-y-3 text-[13px] text-foreground">
            <p className="m-0">
              <code>proposer_set: None</code> on track 1 makes it{" "}
              <strong>unreachable from outside</strong>. The only way to file
              a referendum on track 1 is via track 0's{" "}
              <code>ApprovalAction::Review &#123; track: 1 &#125;</code>{" "}
              handoff fired when the Triumvirate approves.
            </p>
            <p className="m-0">
              If track 1 were directly submittable, a proposer could schedule
              a root call to auto-dispatch at{" "}
              <code>now + initial_delay</code> and{" "}
              <strong>bypass Triumvirate approval entirely</strong>. The unit
              test <code>track_1_review_is_not_directly_submittable</code>{" "}
              guards this property.
            </p>
          </div>
          <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-[11.5px] leading-relaxed">
{`// runtime/src/governance/tracks.rs
RefTrack {
    id: 1u8,
    info: RefTrackInfo {
        name: pad_name(b"review"),
        proposer_set: None,                    // ← load-bearing
        voter_set: MemberSet::Union(vec![
            CollectiveId::Economic,
            CollectiveId::Building,
        ]),
        voting_scheme: VotingScheme::Signed,
        decision_strategy: Adjustable { .. },
    },
}`}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}

function StateMachineGraph({ track }: { track: TrackInfo }) {
  const edges = useMemo(() => stateMachineEdges(track), [track]);
  const initialNodes = useMemo(
    () =>
      layoutWithDagre(stateMachineNodes(track), edges, {
        direction: "TB",
        ranksep: 80,
        nodesep: 60,
        edgesep: 28,
      }),
    [track, edges],
  );
  const [nodes, , onNodesChange] = useNodesState(initialNodes);

  return (
    <FlowGraph
      height={360}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
    />
  );
}

function ConfigRow({
  k,
  v,
  tone = "default",
}: {
  k: string;
  v: string;
  tone?: "default" | "destructive";
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <code className="bg-transparent p-0 text-[11.5px] text-muted-foreground">
        {k}
      </code>
      <span
        className={`text-right font-mono text-[12.5px] ${
          tone === "destructive" ? "text-destructive" : "text-foreground"
        }`}
      >
        {v}
      </span>
    </div>
  );
}

function stateMachineNodes(track: TrackInfo): Node[] {
  const origin = { x: 0, y: 0 };
  if (track.decisionStrategy.kind === "PassOrFail") {
    return [
      { id: "submit", type: "state", position: origin, data: { label: "submit", tone: "primary" } },
      { id: "ongoing", type: "state", position: origin, data: { label: "Ongoing", tone: "info" } },
      { id: "rejected", type: "state", position: origin, data: { label: "Rejected", tone: "destructive" } },
      { id: "expired", type: "state", position: origin, data: { label: "Expired", tone: "warn" } },
      { id: "delegated", type: "state", position: origin, data: { label: "Delegated", tone: "success", sub: "→ track 1" } },
      { id: "killed", type: "state", position: origin, data: { label: "Killed", tone: "muted" } },
    ];
  }
  return [
    { id: "submit", type: "state", position: origin, data: { label: "submit", tone: "primary" } },
    {
      id: "ongoing",
      type: "state",
      position: origin,
      data: {
        label: "Ongoing",
        tone: "info",
        sub: "enact @ submitted + initial_delay",
      },
    },
    { id: "cancelled", type: "state", position: origin, data: { label: "Cancelled", tone: "destructive" } },
    { id: "fasttracked", type: "state", position: origin, data: { label: "FastTracked", tone: "success" } },
    { id: "enacted", type: "state", position: origin, data: { label: "Enacted", tone: "success" } },
    { id: "killed", type: "state", position: origin, data: { label: "Killed", tone: "muted" } },
  ];
}

function stateMachineEdges(track: TrackInfo): Edge[] {
  if (track.decisionStrategy.kind === "PassOrFail") {
    return [
      mutedEdge("submit-ongoing", "submit", "ongoing"),
      tonedEdge("ongoing-rejected", "ongoing", "rejected", "2/3 reject", "destructive"),
      mutedEdge("ongoing-expired", "ongoing", "expired", "deadline"),
      tonedEdge("ongoing-delegated", "ongoing", "delegated", "2/3 approve", "success"),
      mutedEdge("ongoing-killed", "ongoing", "killed", "kill"),
    ];
  }
  return [
    mutedEdge("submit-ongoing", "submit", "ongoing"),
    tonedEdge(
      "ongoing-cancelled",
      "ongoing",
      "cancelled",
      "net rej ≥ cancel",
      "destructive",
    ),
    tonedEdge(
      "ongoing-fasttracked",
      "ongoing",
      "fasttracked",
      "net app ≥ fast_track",
      "success",
    ),
    mutedEdge("ongoing-enacted", "ongoing", "enacted", "enact fires"),
    mutedEdge("ongoing-killed", "ongoing", "killed", "kill"),
  ];
}
