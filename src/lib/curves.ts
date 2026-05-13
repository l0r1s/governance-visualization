// Mirrors Pallet::do_adjust_delay in pallets/referenda/src/lib.rs.
// `progress` is the position of net votes between 0 and the side-specific threshold (0..1).

export type CurveKind = "linear" | "ease-in" | "ease-out" | "step" | "quadratic";

export function applyCurve(kind: CurveKind, progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  switch (kind) {
    case "linear":
      return p;
    case "quadratic":
      return p * p;
    case "ease-in":
      return p * p * p;
    case "ease-out":
      return 1 - Math.pow(1 - p, 3);
    case "step":
      return p < 0.5 ? 0 : 1;
  }
}

export interface DelayInputs {
  approvalCount: number;
  rejectionCount: number;
  totalVoters: number;
  initialDelayBlocks: number;
  maxDelayBlocks: number;
  fastTrackThreshold: number; // 0..1
  cancelThreshold: number; // 0..1
  curve: CurveKind;
}

export interface DelayOutput {
  delayBlocks: number;
  branch: "fast-track" | "cancel" | "approval" | "rejection";
  netVotes: number;
  netRatio: number; // signed
  progress: number; // 0..1 on relevant side
  curvedProgress: number;
}

export function computeDelay(inputs: DelayInputs): DelayOutput {
  const {
    approvalCount,
    rejectionCount,
    totalVoters,
    initialDelayBlocks,
    maxDelayBlocks,
    fastTrackThreshold,
    cancelThreshold,
    curve,
  } = inputs;

  const approval = totalVoters > 0 ? approvalCount / totalVoters : 0;
  const rejection = totalVoters > 0 ? rejectionCount / totalVoters : 0;

  // Fast-track / cancel thresholds are checked against absolute ratios first,
  // matching the conclude logic in the pallet (advance_ongoing).
  if (approval >= fastTrackThreshold) {
    return {
      delayBlocks: 0,
      branch: "fast-track",
      netVotes: approvalCount - rejectionCount,
      netRatio: approval - rejection,
      progress: 1,
      curvedProgress: 1,
    };
  }
  if (rejection >= cancelThreshold) {
    return {
      delayBlocks: maxDelayBlocks,
      branch: "cancel",
      netVotes: approvalCount - rejectionCount,
      netRatio: approval - rejection,
      progress: 1,
      curvedProgress: 1,
    };
  }

  if (approval >= rejection) {
    const net = approval - rejection;
    const progress = fastTrackThreshold > 0 ? Math.min(1, net / fastTrackThreshold) : 0;
    const curved = applyCurve(curve, progress);
    const remaining = 1 - curved;
    const delay = Math.floor(remaining * initialDelayBlocks);
    return {
      delayBlocks: delay,
      branch: "approval",
      netVotes: approvalCount - rejectionCount,
      netRatio: approval - rejection,
      progress,
      curvedProgress: curved,
    };
  } else {
    const net = rejection - approval;
    const progress = cancelThreshold > 0 ? Math.min(1, net / cancelThreshold) : 0;
    const curved = applyCurve(curve, progress);
    const maxExtension = Math.max(0, maxDelayBlocks - initialDelayBlocks);
    const delay = initialDelayBlocks + Math.floor(curved * maxExtension);
    return {
      delayBlocks: delay,
      branch: "rejection",
      netVotes: approvalCount - rejectionCount,
      netRatio: approval - rejection,
      progress,
      curvedProgress: curved,
    };
  }
}

export function formatBlocks(blocks: number, blockTimeS = 12): string {
  const seconds = blocks * blockTimeS;
  if (seconds < 60) return `${seconds}s · ${blocks} blk`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${minutes.toFixed(1)}m · ${blocks} blk`;
  const hours = minutes / 60;
  if (hours < 48) return `${hours.toFixed(1)}h · ${blocks} blk`;
  const days = hours / 24;
  return `${days.toFixed(1)}d · ${blocks} blk`;
}
