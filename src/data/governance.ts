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

export type Pallet = "multi-collective" | "referenda" | "signed-voting";
export type ConfigScope = "pallet" | "item";

export interface ConfigKnob {
  name: string;
  pallet: Pallet;
  scope: ConfigScope;
  type: string;
  current: string;
  effect: string;
  failureMode?: string;
  appliesWhen?: string;
}

export const CONFIG_KNOBS: ConfigKnob[] = [
  // ─── pallet-multi-collective · pallet-level ───────────────────────────────
  {
    name: "MaxMembers",
    pallet: "multi-collective",
    scope: "pallet",
    type: "u32",
    current: "64 (ECONOMIC_ELIGIBLE_SIZE)",
    effect:
      "Storage capacity shared by all collectives; per-collective max_members is the logical cap.",
    failureMode:
      "Too small → set_members rejects with TooManyMembers on the widest collective. integrity_test panics if any collective's max_members exceeds this.",
  },
  {
    name: "AddOrigin / RemoveOrigin / SwapOrigin / SetOrigin / RotateOrigin",
    pallet: "multi-collective",
    scope: "pallet",
    type: "EnsureOrigin",
    current: "AsEnsureOriginWithArg<EnsureRoot<AccountId>>",
    effect: "Privileged origin required to mutate membership lists.",
  },
  {
    name: "OnNewTerm",
    pallet: "multi-collective",
    scope: "pallet",
    type: "impl OnNewTerm<CollectiveId>",
    current: "TermManagement",
    effect:
      "Hook fired when a rotating collective hits its term boundary. The runtime supplies the ranking strategy (top validators / subnet owners).",
  },
  {
    name: "OnMembersChanged",
    pallet: "multi-collective",
    scope: "pallet",
    type: "tuple of hooks",
    current: "()",
    effect:
      "Hook for incoming/outgoing accounts on every mutation. Wired to () because active polls snapshot the voter set at creation, so rotations can't invalidate votes.",
  },
  // ─── pallet-multi-collective · per-collective ─────────────────────────────
  {
    name: "name",
    pallet: "multi-collective",
    scope: "item",
    type: "[u8; MAX_NAME_LEN]",
    current: "5 collectives: proposers, triumvirate, economic, building, economic_eligible",
    effect: "Display name. pad_name pads to fixed width.",
  },
  {
    name: "min_members",
    pallet: "multi-collective",
    scope: "item",
    type: "u32",
    current: "Proposers 1 · Triumvirate 3 · Economic 1 · Building 1 · EconomicEligible 0",
    effect:
      "Lower bound on membership. remove_member fails if dropping below this.",
    failureMode: "integrity_test panics if min_members > max_members.",
  },
  {
    name: "max_members",
    pallet: "multi-collective",
    scope: "item",
    type: "Option<u32>",
    current: "Proposers 20 · Triumvirate 3 · Economic 16 · Building 16 · EconomicEligible 64",
    effect: "Per-collective logical cap.",
    failureMode: "integrity_test panics if max_members > MaxMembers.",
  },
  {
    name: "term_duration",
    pallet: "multi-collective",
    scope: "item",
    type: "Option<BlockNumber>",
    current: "Economic / Building 60 days; others None",
    effect:
      "How often OnNewTerm fires. None = curated (no rotation). Some(d) triggers re-ranking every d blocks.",
    failureMode:
      "Some(0) panics at boot (use None to opt out). force_rotate rejects collectives with None.",
  },

  // ─── pallet-referenda · pallet-level ───────────────────────────────────────
  {
    name: "Tracks",
    pallet: "referenda",
    scope: "pallet",
    type: "impl TracksInfo",
    current: "Tracks (2 tracks: Triumvirate, Review)",
    effect: "Runtime-supplied track table. Each entry declares proposer set, voter set, voting scheme, decision strategy.",
    failureMode: "integrity_test panics on duplicate ids, dangling ApprovalAction::Review, or any zero-threshold strategy.",
  },
  {
    name: "AdjustmentCurve",
    pallet: "referenda",
    scope: "pallet",
    type: "impl AdjustmentCurve",
    current: "LinearAdjustmentCurve (identity)",
    effect: "Maps net-vote progress to delay fraction on Adjustable tracks.",
    failureMode: "Not snapshotted: a runtime upgrade reshapes every live Adjustable referendum on next evaluation.",
  },
  {
    name: "MaxQueued",
    pallet: "referenda",
    scope: "pallet",
    type: "u32",
    current: "20",
    effect: "Global cap on simultaneously active referenda across all tracks.",
    failureMode: "Reached → new submissions fail with TooManyQueued.",
  },
  {
    name: "MaxActivePerProposer",
    pallet: "referenda",
    scope: "pallet",
    type: "u32",
    current: "5",
    effect: "Per-proposer slot cap. Caps blast radius of a compromised proposer key.",
    failureMode: "Reached → submissions from that proposer fail with TooManyActiveForProposer.",
  },
  {
    name: "KillOrigin",
    pallet: "referenda",
    scope: "pallet",
    type: "EnsureOrigin",
    current: "EnsureRoot<AccountId>",
    effect: "Origin allowed to call kill — privileged termination of an undispatched referendum.",
  },
  {
    name: "OnPollCreated / OnPollCompleted",
    pallet: "referenda",
    scope: "pallet",
    type: "Hooks tuple",
    current: "SignedVoting",
    effect: "Hooks the voting backend fires when polls open/close. Lets the producer be swapped without changing the voting layer.",
  },

  // ─── pallet-referenda · per-track common ──────────────────────────────────
  {
    name: "id",
    pallet: "referenda",
    scope: "item",
    type: "u8",
    current: "0 (triumvirate) · 1 (review)",
    effect: "Stable identifier. Referenced from ReferendumInfo and ApprovalAction::Review.",
    failureMode: "integrity_test panics on duplicate ids.",
  },
  {
    name: "proposer_set",
    pallet: "referenda",
    scope: "item",
    type: "Option<MemberSet>",
    current: "Triumvirate: Single(Proposers) · Review: None",
    effect:
      "Who can submit. None makes the track unreachable from outside — only ApprovalAction::Review can file referenda there.",
  },
  {
    name: "voter_set",
    pallet: "referenda",
    scope: "item",
    type: "MemberSet",
    current: "Triumvirate: Single(Triumvirate) · Review: Union(Economic, Building)",
    effect: "Who can vote. Snapshotted into VoterSetOf at poll creation (frozen denominator).",
  },
  {
    name: "voting_scheme",
    pallet: "referenda",
    scope: "item",
    type: "VotingScheme",
    current: "Signed (both tracks)",
    effect: "Tag routing tally updates to the matching voting backend. Lets multiple backends coexist on the runtime.",
  },
  {
    name: "decision_strategy",
    pallet: "referenda",
    scope: "item",
    type: "DecisionStrategy",
    current: "Triumvirate: PassOrFail · Review: Adjustable",
    effect: "How outcomes are decided. Snapshotted into ReferendumInfo at submit time, so live referenda survive runtime upgrades.",
  },

  // ─── pallet-referenda · per-track PassOrFail ──────────────────────────────
  {
    name: "decision_period",
    pallet: "referenda",
    scope: "item",
    appliesWhen: "PassOrFail strategy",
    type: "BlockNumber",
    current: "Triumvirate: 7 days",
    effect: "Time within which approval or rejection must be reached.",
    failureMode: "Must be non-zero (integrity_test).",
  },
  {
    name: "approve_threshold",
    pallet: "referenda",
    scope: "item",
    appliesWhen: "PassOrFail strategy",
    type: "Perbill",
    current: "Triumvirate: 2/3",
    effect: "Ratio of ayes that approves the referendum.",
    failureMode: "Must be non-zero.",
  },
  {
    name: "reject_threshold",
    pallet: "referenda",
    scope: "item",
    appliesWhen: "PassOrFail strategy",
    type: "Perbill",
    current: "Triumvirate: 2/3",
    effect: "Ratio of nays that rejects the referendum.",
    failureMode: "Must be non-zero.",
  },
  {
    name: "on_approval",
    pallet: "referenda",
    scope: "item",
    appliesWhen: "PassOrFail strategy",
    type: "ApprovalAction",
    current: "Triumvirate: Review { track: 1 }",
    effect: "What happens when the approve threshold is hit. Execute dispatches the call directly; Review hands off to an Adjustable track.",
    failureMode: "integrity_test rejects Review with an unknown or non-Adjustable target track.",
  },

  // ─── pallet-referenda · per-track Adjustable ──────────────────────────────
  {
    name: "initial_delay",
    pallet: "referenda",
    scope: "item",
    appliesWhen: "Adjustable strategy",
    type: "BlockNumber",
    current: "Review: 24 hours",
    effect: "Default scheduled dispatch delay at net votes = 0.",
    failureMode: "Must be non-zero.",
  },
  {
    name: "max_delay",
    pallet: "referenda",
    scope: "item",
    appliesWhen: "Adjustable strategy",
    type: "BlockNumber",
    current: "Review: 2 days",
    effect: "Upper bound on dispatch delay; reached as net rejection approaches cancel_threshold.",
    failureMode: "Must be ≥ initial_delay (integrity_test).",
  },
  {
    name: "fast_track_threshold",
    pallet: "referenda",
    scope: "item",
    appliesWhen: "Adjustable strategy",
    type: "Perbill",
    current: "Review: 75%",
    effect: "Net approval ratio at which the call is rescheduled to next block (FastTracked).",
    failureMode: "Must be non-zero; fast_track + cancel must exceed 100%.",
  },
  {
    name: "cancel_threshold",
    pallet: "referenda",
    scope: "item",
    appliesWhen: "Adjustable strategy",
    type: "Perbill",
    current: "Review: 51%",
    effect: "Net rejection ratio at which the scheduled task is cancelled.",
    failureMode: "Must be non-zero; fast_track + cancel must exceed 100%.",
  },

  // ─── pallet-signed-voting · pallet-level ──────────────────────────────────
  {
    name: "Polls",
    pallet: "signed-voting",
    scope: "pallet",
    type: "impl Polls",
    current: "Referenda",
    effect: "The poll producer. signed-voting reads voter sets and pushes tally updates back through this trait.",
  },
  {
    name: "Scheme",
    pallet: "signed-voting",
    scope: "pallet",
    type: "VotingScheme",
    current: "Signed",
    effect: "Which voting-scheme tag this backend handles. Mismatched polls are skipped, letting multiple backends coexist.",
  },
  {
    name: "MaxVoterSetSize",
    pallet: "signed-voting",
    scope: "pallet",
    type: "u32",
    current: "64",
    effect: "Headroom over the widest track's voter set.",
    failureMode: "Compile-time guard panics if < widest union (Economic + Building). Oversized snapshot collapses to empty.",
  },
  {
    name: "MaxPendingCleanup",
    pallet: "signed-voting",
    scope: "pallet",
    type: "u32",
    current: "40 (2 × MaxQueued)",
    effect: "Backlog of completed polls awaiting VotingFor cleanup.",
    failureMode: "Overflow emits CleanupQueueFull and leaks VotingFor entries.",
  },
  {
    name: "CleanupChunkSize",
    pallet: "signed-voting",
    scope: "pallet",
    type: "u32",
    current: "16",
    effect: "VotingFor entries drained per on_idle step.",
    failureMode: "Too small → cleanup queue grows faster than it drains under load.",
  },
];
