import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useInternalNode,
  type EdgeProps,
} from "@xyflow/react";
import { getEdgeParams } from "./floating-utils";

interface FloatingEdgeData {
  tone?: "muted" | "primary" | "success" | "destructive";
  dashed?: boolean;
  offset?: number;
  [key: string]: unknown;
}

const TONE_COLOR: Record<NonNullable<FloatingEdgeData["tone"]>, string> = {
  muted: "var(--muted-foreground)",
  primary: "var(--primary)",
  success: "var(--success)",
  destructive: "var(--destructive)",
};

export function FloatingEdge({
  id,
  source,
  target,
  markerEnd,
  label,
  data,
}: EdgeProps) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  if (!sourceNode || !targetNode) return null;

  const { sx, sy, tx, ty, sourcePos, targetPos } = getEdgeParams(sourceNode, targetNode);
  const d = (data ?? {}) as FloatingEdgeData;
  const tone = d.tone ?? "muted";
  const color = TONE_COLOR[tone];
  const offset = d.offset ?? 0;

  let edgePath: string;
  let labelX: number;
  let labelY: number;

  if (offset !== 0) {
    const midX = (sx + tx) / 2;
    const midY = (sy + ty) / 2;

    if (sourcePos === "top" || sourcePos === "bottom") {
      // Shift the anchor points slightly so they don't perfectly overlap
      const shift = offset * 0.4;
      const finalSx = sx + shift;
      const finalTx = tx + shift;
      
      // Bow the curve outwards significantly to clear long text labels
      const controlX = (finalSx + finalTx) / 2 + offset * 4.0;
      edgePath = `M ${finalSx} ${sy} Q ${controlX} ${midY} ${finalTx} ${ty}`;
      
      labelX = (finalSx + finalTx) / 2 + offset * 2.0;
      labelY = midY;
    } else {
      const shift = offset * 0.4;
      const finalSy = sy + shift;
      const finalTy = ty + shift;
      
      const controlY = (finalSy + finalTy) / 2 + offset * 4.0;
      edgePath = `M ${sx} ${finalSy} Q ${midX} ${controlY} ${tx} ${finalTy}`;
      
      labelX = midX;
      labelY = (finalSy + finalTy) / 2 + offset * 2.0;
    }
  } else {
    const [ep, lX, lY] = getBezierPath({
      sourceX: sx,
      sourceY: sy,
      targetX: tx,
      targetY: ty,
      sourcePosition: sourcePos,
      targetPosition: targetPos,
    });
    edgePath = ep;
    labelX = lX;
    labelY = lY;
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: color,
          strokeWidth: 1.5,
          strokeDasharray: d.dashed ? "4 4" : undefined,
        }}
      />
      {label && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              background: "var(--background)",
              border: `1px solid ${color}`,
              color,
              padding: "1px 6px",
              borderRadius: 4,
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              lineHeight: 1.3,
              pointerEvents: "all",
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
