import dagre from "@dagrejs/dagre";
import type { Edge, Node } from "@xyflow/react";

export type Direction = "TB" | "BT" | "LR" | "RL";

interface DagreOptions {
  direction?: Direction;
  ranksep?: number;
  nodesep?: number;
  edgesep?: number;
  marginX?: number;
  marginY?: number;
  widthFor?: (node: Node) => number;
  heightFor?: (node: Node) => number;
}

// Per-node-type size estimates. Dagre needs explicit dimensions before render,
// so these match the tailwind min-widths declared in nodes.tsx plus padding
// and one extra line of room for the sub-label.
const DEFAULT_SIZES: Record<string, { w: number; h: number }> = {
  pallet: { w: 250, h: 96 },
  state: { w: 168, h: 64 },
  step: { w: 230, h: 90 },
};

export function defaultWidthFor(node: Node): number {
  return DEFAULT_SIZES[node.type ?? ""]?.w ?? 220;
}
export function defaultHeightFor(node: Node): number {
  return DEFAULT_SIZES[node.type ?? ""]?.h ?? 70;
}

export function layoutWithDagre(
  nodes: Node[],
  edges: Edge[],
  options: DagreOptions = {},
): Node[] {
  const {
    direction = "TB",
    ranksep = 90,
    nodesep = 60,
    edgesep = 32,
    marginX = 24,
    marginY = 24,
    widthFor = defaultWidthFor,
    heightFor = defaultHeightFor,
  } = options;

  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: direction,
    ranksep,
    nodesep,
    edgesep,
    marginx: marginX,
    marginy: marginY,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const node of nodes) {
    g.setNode(node.id, { width: widthFor(node), height: heightFor(node) });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  return nodes.map((n) => {
    const pos = g.node(n.id);
    const w = widthFor(n);
    const h = heightFor(n);
    // Remove explicit width/height to force React Flow to measure the DOM nodes.
    // This fixes edge intersections that rely on exact bounding boxes.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { width, height, ...rest } = n;
    return {
      ...rest,
      position: { x: pos.x - w / 2, y: pos.y - h / 2 },
    };
  });
}
