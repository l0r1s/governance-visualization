// Values mirror the Subtensor runtime (runtime/src/governance/*).
// Constants are reflected here for the presentation; treat the runtime as source of truth.

export const BLOCK_TIME_S = 12;
export const HOURS = (3600 / BLOCK_TIME_S) | 0;
export const DAYS = 24 * HOURS;

export type CollectiveId =
  | "Proposers"
  | "Triumvirate"
  | "Economic"
  | "Building"
  | "EconomicEligible";

export interface CollectiveInfo {
  id: CollectiveId;
  name: string;
  role: string;
  minMembers: number;
  maxMembers: number;
  termDurationDays: number | null;
  source: string;
  curated: boolean;
  notes: string;
}

export const COLLECTIVES: CollectiveInfo[] = [
  {
    id: "Proposers",
    name: "proposers",
    role: "Authorized to submit referenda on the Triumvirate track",
    minMembers: 1,
    maxMembers: 20,
    termDurationDays: null,
    source: "Curated by root governance",
    curated: true,
    notes:
      "Mostly OTF-controlled. Each proposer is rate-limited by MaxActivePerProposer to cap blast radius if a key is compromised.",
  },
  {
    id: "Triumvirate",
    name: "triumvirate",
    role: "Approval body for the Triumvirate track (2-of-3)",
    minMembers: 3,
    maxMembers: 3,
    termDurationDays: null,
    source: "Curated; can be rotated by Root via membership extrinsics",
    curated: true,
    notes:
      "Indefinite term. Members can be swapped any time by Root. Replacing a member also removes that member's active votes.",
  },
  {
    id: "Economic",
    name: "economic",
    role: "Half of the Review track voter set (top validators)",
    minMembers: 1,
    maxMembers: 16,
    termDurationDays: 60,
    source: "Top-N coldkeys by total TAO stake (incl. delegation)",
    curated: false,
    notes:
      "Recomputed on every term boundary via TermManagement::rotate_economic; pulls top 16 distinct coldkeys from StakingHotkeys ranked by get_total_stake_for_coldkey.",
  },
  {
    id: "Building",
    name: "building",
    role: "Half of the Review track voter set (top subnet owners)",
    minMembers: 1,
    maxMembers: 16,
    termDurationDays: 60,
    source: "Top-N subnet owners by SubnetMovingPrice (min 180-day-old subnets)",
    curated: false,
    notes:
      "Ranked by SubnetMovingPrice across subnets older than MIN_SUBNET_AGE. Multiple subnets owned by the same coldkey collapse to the owner's highest price — owning more subnets doesn't multiply governance weight.",
  },
  {
    id: "EconomicEligible",
    name: "economic_eligible",
    role: "Staging pool for the Economic rotation",
    minMembers: 0,
    maxMembers: 64,
    termDurationDays: null,
    source: "All coldkeys with ≥1 root-registered hotkey",
    curated: false,
    notes:
      "Mirrors pallet-subtensor::RootRegisteredHotkeyCount. Updated incrementally via the OnRootRegistrationChange hook (do_add_member / do_remove_member). Each rotation projects the top ECONOMIC_SIZE of this set into Economic.",
  },
];

export type DecisionStrategy =
  | {
      kind: "PassOrFail";
      decisionPeriodBlocks: number;
      approveThreshold: number; // Perbill 0..1
      rejectThreshold: number;
      onApproval: { type: "Execute" } | { type: "Review"; track: number };
    }
  | {
      kind: "Adjustable";
      initialDelayBlocks: number;
      maxDelayBlocks: number;
      fastTrackThreshold: number;
      cancelThreshold: number;
    };

export interface TrackInfo {
  id: number;
  name: string;
  proposerSet: { kind: "Single"; collective: CollectiveId } | null;
  voterSet:
    | { kind: "Single"; collective: CollectiveId }
    | { kind: "Union"; collectives: CollectiveId[] };
  votingScheme: "Signed";
  decisionStrategy: DecisionStrategy;
  description: string;
}

export const TRACKS: TrackInfo[] = [
  {
    id: 0,
    name: "triumvirate",
    proposerSet: { kind: "Single", collective: "Proposers" },
    voterSet: { kind: "Single", collective: "Triumvirate" },
    votingScheme: "Signed",
    decisionStrategy: {
      kind: "PassOrFail",
      decisionPeriodBlocks: 7 * DAYS,
      approveThreshold: 2 / 3,
      rejectThreshold: 2 / 3,
      onApproval: { type: "Review", track: 1 },
    },
    description:
      "Approval gate. A Proposer files a runtime upgrade or root call; the Triumvirate must reach 2-of-3 within 7 days. On approval, the call is handed off to track 1 (Review). On rejection or expiry, the referendum terminates.",
  },
  {
    id: 1,
    name: "review",
    proposerSet: null, // load-bearing — see comment in tracks.rs
    voterSet: { kind: "Union", collectives: ["Economic", "Building"] },
    votingScheme: "Signed",
    decisionStrategy: {
      kind: "Adjustable",
      initialDelayBlocks: 24 * HOURS,
      maxDelayBlocks: 2 * DAYS,
      fastTrackThreshold: 0.75,
      cancelThreshold: 0.51,
    },
    description:
      "Collective oversight. The call is scheduled at submit + initialDelay; net votes shift the dispatch time earlier (fast-track) or later (extend up to maxDelay) before cancel fires. proposer_set: None — track 1 is only reachable from track 0's ApprovalAction::Review handoff.",
  },
];

export interface ConfigKnob {
  name: string;
  type: string;
  current: string;
  effect: string;
  failureMode: string;
  configurableBy: "Compile-time" | "Runtime via Root proposal";
}

export const CONFIG_KNOBS: ConfigKnob[] = [
  // pallet-multi-collective
  {
    name: "MaxMembers",
    type: "u32 (compile-time)",
    current: "64 (ECONOMIC_ELIGIBLE_SIZE)",
    effect: "Storage capacity shared by all collectives; per-collective max_members is the logical cap.",
    failureMode: "Too small → set_members rejects with TooManyMembers on the widest collective.",
    configurableBy: "Compile-time",
  },
  {
    name: "CollectiveInfo.max_members",
    type: "Option<u32>",
    current: "Proposers 20 · Triumvirate 3 · Economic 16 · Building 16 · EconomicEligible 64",
    effect: "Logical cap on each collective.",
    failureMode: "If > MaxMembers, integrity_test panics at boot.",
    configurableBy: "Compile-time",
  },
  {
    name: "CollectiveInfo.term_duration",
    type: "Option<BlockNumber>",
    current: "60 days for Economic/Building; None for the others",
    effect: "How often OnNewTerm fires and re-ranks membership.",
    failureMode: "Some(0) is rejected at boot. Curated collectives use None.",
    configurableBy: "Compile-time",
  },
  // pallet-referenda
  {
    name: "MaxQueued",
    type: "u32",
    current: "20",
    effect: "Global cap on simultaneously active referenda across all tracks.",
    failureMode: "Reached → new submissions error with TooManyQueued.",
    configurableBy: "Compile-time",
  },
  {
    name: "MaxActivePerProposer",
    type: "u32",
    current: "5",
    effect: "Per-proposer cap. Limits how many slots one compromised proposer can occupy.",
    failureMode: "Reached → submissions from that proposer error with TooManyActiveForProposer.",
    configurableBy: "Compile-time",
  },
  {
    name: "AdjustmentCurve",
    type: "impl AdjustmentCurve",
    current: "LinearAdjustmentCurve (identity)",
    effect: "Maps net-vote progress to delay fraction on Adjustable tracks.",
    failureMode: "Not snapshotted: a runtime upgrade reshapes all live Adjustable referenda.",
    configurableBy: "Compile-time",
  },
  // Track config (snapshotted at submit)
  {
    name: "Track::decision_period (track 0)",
    type: "BlockNumber",
    current: "7 days",
    effect: "Triumvirate has this long to reach 2-of-3 or the referendum expires.",
    failureMode: "Snapshotted into ReferendumInfo at submit, so a runtime upgrade doesn't disturb live referenda.",
    configurableBy: "Compile-time",
  },
  {
    name: "Track::approve/reject_threshold (track 0)",
    type: "Perbill",
    current: "2/3 each",
    effect: "Voting threshold for the Triumvirate track.",
    failureMode: "Snapshotted at submit.",
    configurableBy: "Compile-time",
  },
  {
    name: "Track::initial_delay (track 1)",
    type: "BlockNumber",
    current: "24 hours",
    effect: "Default scheduled dispatch delay at net = 0.",
    failureMode: "Must be non-zero (integrity_test).",
    configurableBy: "Compile-time",
  },
  {
    name: "Track::max_delay (track 1)",
    type: "BlockNumber",
    current: "2 days",
    effect: "Upper bound on dispatch delay; reached as net rejection approaches cancel_threshold.",
    failureMode: "Must be >= initial_delay.",
    configurableBy: "Compile-time",
  },
  {
    name: "Track::fast_track_threshold (track 1)",
    type: "Perbill",
    current: "75%",
    effect: "Net approval ratio at which the call is rescheduled to next block.",
    failureMode: "Must be non-zero, and fast_track + cancel > 100% (integrity_test).",
    configurableBy: "Compile-time",
  },
  {
    name: "Track::cancel_threshold (track 1)",
    type: "Perbill",
    current: "51%",
    effect: "Net rejection ratio at which the scheduled task is cancelled.",
    failureMode: "Must be non-zero, sum with fast_track > 100%.",
    configurableBy: "Compile-time",
  },
  // pallet-signed-voting
  {
    name: "MaxVoterSetSize",
    type: "u32",
    current: "64",
    effect: "Headroom over the widest track's voter set; oversized snapshot collapses to empty.",
    failureMode: "Compile-time guard panics if < widest union (Economic + Building).",
    configurableBy: "Compile-time",
  },
  {
    name: "MaxPendingCleanup",
    type: "u32",
    current: "40 (2× MaxQueued)",
    effect: "Backlog of completed polls awaiting VotingFor cleanup.",
    failureMode: "Overflow emits CleanupQueueFull and leaks VotingFor entries.",
    configurableBy: "Compile-time",
  },
  {
    name: "CleanupChunkSize",
    type: "u32",
    current: "16",
    effect: "VotingFor entries drained per on_idle step.",
    failureMode: "Too small → cleanup queue grows under load.",
    configurableBy: "Compile-time",
  },
];
