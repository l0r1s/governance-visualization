import { MarkerType, type Edge } from "@xyflow/react";

/**
 * All edges use the floating edge type so they hook onto the nearest perimeter
 * point of the source / target node. Tone + dash style live in `data` and are
 * read by `FloatingEdge` to color the stroke and label.
 */
function build(
  id: string,
  source: string,
  target: string,
  label: string | undefined,
  tone: "muted" | "primary" | "success" | "destructive",
  options: { dashed?: boolean; offset?: number } = {},
): Edge {
  const color =
    tone === "muted"
      ? "var(--muted-foreground)"
      : tone === "primary"
        ? "var(--primary)"
        : tone === "success"
          ? "var(--success)"
          : "var(--destructive)";
  return {
    id,
    source,
    target,
    type: "floating",
    label,
    data: { tone, dashed: options.dashed, offset: options.offset },
    markerEnd: { type: MarkerType.ArrowClosed, color },
  };
}

export function mutedEdge(id: string, source: string, target: string, label?: string, options?: { offset?: number }): Edge {
  return build(id, source, target, label, "muted", options);
}

export function accentEdge(id: string, source: string, target: string, label?: string, options?: { offset?: number }): Edge {
  return build(id, source, target, label, "primary", { dashed: true, ...options });
}

export function tonedEdge(
  id: string,
  source: string,
  target: string,
  label: string | undefined,
  tone: "success" | "destructive",
  options?: { offset?: number }
): Edge {
  return build(id, source, target, label, tone, options);
}
