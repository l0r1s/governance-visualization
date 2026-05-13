import { useEffect, useMemo, useState } from "react";
import { useNodesState, type Edge, type Node } from "@xyflow/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FlowGraph } from "@/components/flow/flow-graph";
import { nodeTypes } from "@/components/flow/nodes";
import { layoutWithDagre } from "@/components/flow/layout";
import { accentEdge, mutedEdge } from "@/components/flow/edges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Step {
  num: number;
  pallet: "multi-collective" | "referenda" | "signed-voting" | "scheduler" | "runtime";
  actor: string;
  call: string;
  storage: string;
  hooks: string;
  detail: string;
  label: string;
}

const STEPS: Step[] = [
  {
    num: 1,
    pallet: "referenda",
    label: "submit",
    actor: "Proposer (∈ CollectiveId::Proposers)",
    call: "Referenda::submit(0, call)",
    storage: "ReferendumInfoFor[i] = Ongoing { track: 0, tally: 0/0/3, ... }",
    hooks: "SignedVoting::on_poll_created snapshots VoterSet[i] = Triumvirate (3)",
    detail:
      "Track 0 is PassOrFail. The decision_strategy is snapshotted into ReferendumInfo. An alarm is armed at submitted + decision_period (7 days). The proposer's slot count and the global queue count are incremented.",
  },
  {
    num: 2,
    pallet: "signed-voting",
    label: "vote × 3",
    actor: "Triumvirate member",
    call: "SignedVoting::vote(i, aye)",
    storage: "VotingFor[acct, i] = true; TallyOf[i].approval += 1",
    hooks: "Polls::on_tally_updated → Referenda arms an alarm at now + 1",
    detail:
      "Each member votes at most once per poll. Eligibility is checked via binary_search on the frozen VoterSet snapshot. Tally updates are deferred: the producer arms an alarm and lets advance_referendum re-evaluate without re-entering the voting pallet.",
  },
  {
    num: 3,
    pallet: "referenda",
    label: "advance → Delegated",
    actor: "Scheduler alarm",
    call: "Referenda::advance_referendum(i)",
    storage: "approval = 2/3 ≥ approve_threshold → state transition",
    hooks: "SignedVoting::on_poll_completed enqueues VotingFor cleanup",
    detail:
      "Track 0's on_approval = Review { track: 1 }. The pallet files a new referendum on track 1 with the same inner call. The original referendum concludes as Delegated. The Proposer's quota slot is released so a chain of approvals doesn't lock them out.",
  },
  {
    num: 4,
    pallet: "scheduler",
    label: "schedule enact(i')",
    actor: "Referenda (delegated submit)",
    call: "Referenda::do_submit_review(i' on track 1, call)",
    storage: "ReferendumInfoFor[i'] = Ongoing { track: 1, proposal: Review, ... }",
    hooks: "Scheduler::schedule(task_name(i'), call) at submitted + initial_delay (24h)",
    detail:
      "The inner call is scheduled as a wrapper Pallet::enact(i', call) — not the call directly. This makes dispatch and the Enacted status transition atomic. SignedVoting::on_poll_created snapshots VoterSet[i'] = Economic ∪ Building (deduped).",
  },
  {
    num: 5,
    pallet: "signed-voting",
    label: "vote × N",
    actor: "Collective members (Economic + Building)",
    call: "SignedVoting::vote(i', aye | nay)",
    storage: "TallyOf[i'] updated; pushed back to Referenda",
    hooks: "advance_referendum reschedules enact target via do_adjust_delay",
    detail:
      "Each vote shifts the scheduled dispatch. Net approval pulls it earlier (toward 0). Net rejection pushes it later (toward max_delay). When approval ≥ fast_track_threshold → FastTracked. When rejection ≥ cancel_threshold → Cancelled.",
  },
  {
    num: 6,
    pallet: "scheduler",
    label: "enact() → Enacted",
    actor: "Scheduler",
    call: "Pallet::enact(i', call)",
    storage: "ReferendumInfoFor[i'] = Enacted(now)",
    hooks: "Inner call dispatched with root origin",
    detail:
      "The wrapper marks the referendum as enacted in the same call that runs the inner code. If a stale wrapper fires after a cancel, enact() no-ops on terminal-no-dispatch statuses. If dispatch fails, the referendum still transitions to Enacted — the proposal is not retried.",
  },
];

const PALLET_BADGE: Record<
  Step["pallet"],
  { variant: "accent" | "info" | "success" | "warn" | "outline"; label: string }
> = {
  "multi-collective": { variant: "accent", label: "multi-collective" },
  referenda: { variant: "info", label: "referenda" },
  "signed-voting": { variant: "success", label: "signed-voting" },
  scheduler: { variant: "warn", label: "scheduler" },
  runtime: { variant: "outline", label: "runtime" },
};

export function Lifecycle() {
  const [step, setStep] = useState(1);
  const current = STEPS[step - 1];

  const edges = useMemo<Edge[]>(
    () =>
      STEPS.slice(0, -1).map((s) => {
        const id = `e-${s.num}`;
        const src = String(s.num);
        const dst = String(s.num + 1);
        return step > s.num ? accentEdge(id, src, dst) : mutedEdge(id, src, dst);
      }),
    [step],
  );

  const initialNodes = useMemo<Node[]>(() => {
    const raw: Node[] = STEPS.map((s) => ({
      id: String(s.num),
      type: "step",
      position: { x: 0, y: 0 },
      data: {
        label: s.label,
        sub: s.call,
        num: `#${String(s.num).padStart(2, "0")} · ${s.pallet}`,
        tone: "muted",
        active: false,
      },
    }));
    return layoutWithDagre(raw, edges, {
      direction: "LR",
      ranksep: 80,
      nodesep: 50,
      edgesep: 24,
    });
    // Layout runs once; subsequent re-renders sync `tone` / `active` from `step`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);

  useEffect(() => {
    setNodes((nds) =>
      nds.map((n) => {
        const isActive = Number(n.id) === step;
        return {
          ...n,
          data: { ...n.data, tone: isActive ? "primary" : "muted", active: isActive },
        };
      }),
    );
  }, [step, setNodes]);

  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-[14px] leading-relaxed text-muted-foreground">
        Walk through a full proposal lifecycle — from a Proposer's{" "}
        <code>submit</code> on track 0, through Triumvirate approval, the
        handoff to track 1, collective oversight on the Review track, and
        final dispatch. Each step shows the call, the storage delta, and the
        hooks fired.
      </p>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-[13px] font-medium uppercase tracking-wider">
              Cross-pallet flow
            </CardTitle>
            <CardDescription>
              Step {step} of {STEPS.length}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              disabled={step === STEPS.length}
              onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <FlowGraph
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            height={380}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="font-mono text-[14px]">
                #{String(current.num).padStart(2, "0")} · {current.label}
              </CardTitle>
              <Badge variant={PALLET_BADGE[current.pallet].variant}>
                {PALLET_BADGE[current.pallet].label}
              </Badge>
            </div>
            <CardDescription>{current.actor}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <SectionLabel>Call</SectionLabel>
              <div className="mt-1 rounded-md border bg-muted/40 p-2 font-mono text-[12.5px] text-foreground">
                {current.call}
              </div>
            </div>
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
