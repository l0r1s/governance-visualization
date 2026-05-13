import type { MouseEvent, ReactNode } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type EdgeTypes,
  type Node,
  type NodeTypes,
  type OnNodesChange,
} from "@xyflow/react";
import { FloatingEdge } from "./floating-edge";

export type NodeClickHandler = (event: MouseEvent, node: Node) => void;

const DEFAULT_EDGE_TYPES: EdgeTypes = {
  floating: FloatingEdge,
};

const DEFAULT_EDGE_OPTIONS = { type: "floating" };

interface Props {
  nodes: Node[];
  edges: Edge[];
  nodeTypes?: NodeTypes;
  edgeTypes?: EdgeTypes;
  onNodeClick?: NodeClickHandler;
  onNodesChange?: OnNodesChange;
  fitView?: boolean;
  nodesDraggable?: boolean;
  height?: number | string;
  className?: string;
  children?: ReactNode;
}

export function FlowGraph({
  nodes,
  edges,
  nodeTypes,
  edgeTypes,
  onNodeClick,
  onNodesChange,
  fitView = true,
  nodesDraggable = true,
  height = 360,
  className,
  children,
}: Props) {
  return (
    <div className={className} style={{ height, width: "100%" }}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes ?? DEFAULT_EDGE_TYPES}
          defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
          onNodeClick={onNodeClick}
          onNodesChange={onNodesChange}
          fitView={fitView}
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
          minZoom={0.4}
          maxZoom={1.5}
          nodesDraggable={nodesDraggable}
          nodesConnectable={false}
          elementsSelectable={true}
          panOnDrag={true}
          zoomOnDoubleClick={false}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={18}
            size={1.2}
            className="!bg-background"
          />
          <Controls
            showInteractive={false}
            className="!border-border !bg-card !shadow-none [&>button]:!border-border [&>button]:!bg-card [&>button]:!text-foreground hover:[&>button]:!bg-accent"
          />
          {children}
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}
