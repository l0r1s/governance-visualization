// Ported from https://reactflow.dev/examples/edges/floating-edges
// Computes where an edge crosses the boundary rectangle of its source / target
// node, so the path lands on the closest perimeter point instead of a fixed
// handle. With this, dragging a node around still produces a clean edge.

import { Position, type InternalNode, type Node } from "@xyflow/react";

interface Point {
  x: number;
  y: number;
}

function getNodeIntersection(node: InternalNode<Node>, other: InternalNode<Node>): Point {
  const nodeW = node.measured?.width ?? node.width ?? 0;
  const nodeH = node.measured?.height ?? node.height ?? 0;
  const w = nodeW / 2;
  const h = nodeH / 2;
  const nodeCx = node.internals.positionAbsolute.x + w;
  const nodeCy = node.internals.positionAbsolute.y + h;

  const otherW = other.measured?.width ?? other.width ?? 0;
  const otherH = other.measured?.height ?? other.height ?? 0;
  const otherCx =
    other.internals.positionAbsolute.x + otherW / 2;
  const otherCy =
    other.internals.positionAbsolute.y + otherH / 2;

  // Parametric intersection of a line through (nodeCx, nodeCy) →
  // (otherCx, otherCy) with the rectangle of `node`. Avoids the standard
  // four-segment switch by working in normalized coords.
  if (w === 0 || h === 0) return { x: nodeCx, y: nodeCy };

  const xx1 = (otherCx - nodeCx) / (2 * w) - (otherCy - nodeCy) / (2 * h);
  const yy1 = (otherCx - nodeCx) / (2 * w) + (otherCy - nodeCy) / (2 * h);
  const a = 1 / (Math.abs(xx1) + Math.abs(yy1) || 1);
  const xx3 = a * xx1;
  const yy3 = a * yy1;
  return {
    x: w * (xx3 + yy3) + nodeCx,
    y: h * (yy3 - xx3) + nodeCy,
  };
}

function getEdgePosition(node: InternalNode<Node>, point: Point): Position {
  const nx = Math.round(node.internals.positionAbsolute.x);
  const ny = Math.round(node.internals.positionAbsolute.y);
  const w = node.measured?.width ?? node.width ?? 0;
  const h = node.measured?.height ?? node.height ?? 0;
  const px = Math.round(point.x);
  const py = Math.round(point.y);

  if (px <= nx + 1) return Position.Left;
  if (px >= nx + w - 1) return Position.Right;
  if (py <= ny + 1) return Position.Top;
  if (py >= ny + h - 1) return Position.Bottom;
  return Position.Top;
}

export interface EdgeParams {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  sourcePos: Position;
  targetPos: Position;
}

export function getEdgeParams(
  source: InternalNode<Node>,
  target: InternalNode<Node>,
): EdgeParams {
  const sourcePoint = getNodeIntersection(source, target);
  const targetPoint = getNodeIntersection(target, source);
  return {
    sx: sourcePoint.x,
    sy: sourcePoint.y,
    tx: targetPoint.x,
    ty: targetPoint.y,
    sourcePos: getEdgePosition(source, sourcePoint),
    targetPos: getEdgePosition(target, targetPoint),
  };
}
