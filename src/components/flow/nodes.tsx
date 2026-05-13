import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { cn } from "@/lib/utils";

type Tone = "default" | "primary" | "info" | "success" | "warn" | "destructive" | "muted";

interface BaseData {
  label: string;
  sub?: string;
  tone?: Tone;
  selected?: boolean;
  badge?: string;
}

const toneToClasses: Record<Tone, { border: string; bg: string; text: string; badge: string }> = {
  default: {
    border: "border-border",
    bg: "bg-card",
    text: "text-foreground",
    badge: "bg-muted text-muted-foreground",
  },
  primary: {
    border: "border-primary",
    bg: "bg-primary/10",
    text: "text-primary",
    badge: "bg-primary/15 text-primary",
  },
  info: {
    border: "border-info",
    bg: "bg-info/10",
    text: "text-info",
    badge: "bg-info/15 text-info",
  },
  success: {
    border: "border-success",
    bg: "bg-success/10",
    text: "text-success",
    badge: "bg-success/15 text-success",
  },
  warn: {
    border: "border-warn",
    bg: "bg-warn/10",
    text: "text-warn",
    badge: "bg-warn/15 text-warn",
  },
  destructive: {
    border: "border-destructive",
    bg: "bg-destructive/10",
    text: "text-destructive",
    badge: "bg-destructive/15 text-destructive",
  },
  muted: {
    border: "border-border",
    bg: "bg-muted/60",
    text: "text-muted-foreground",
    badge: "bg-muted text-muted-foreground",
  },
};

export const PalletNode = memo(function PalletNode({
  data,
}: NodeProps & { data: BaseData }) {
  const tone = data.tone ?? "primary";
  const c = toneToClasses[tone];
  return (
    <div
      className={cn(
        "min-w-[210px] rounded-lg border-2 px-4 py-3 shadow-sm transition-all",
        c.border,
        c.bg,
        data.selected ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : "",
      )}
    >
      {data.badge && (
        <div className={cn("mb-1.5 inline-flex rounded px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider", c.badge)}>
          {data.badge}
        </div>
      )}
      <div className={cn("font-mono text-[13px] font-medium leading-tight", c.text)}>
        {data.label}
      </div>
      {data.sub && (
        <div className="mt-1 text-[11px] leading-snug text-muted-foreground">
          {data.sub}
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!opacity-0" />
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <Handle type="source" position={Position.Bottom} id="b" className="!opacity-0" />
      <Handle type="target" position={Position.Top} id="t" className="!opacity-0" />
    </div>
  );
});

export const StateNode = memo(function StateNode({
  data,
}: NodeProps & { data: BaseData }) {
  const tone = data.tone ?? "default";
  const c = toneToClasses[tone];
  return (
    <div
      className={cn(
        "min-w-[120px] rounded-md border-2 px-3 py-2 text-center shadow-sm",
        c.border,
        c.bg,
      )}
    >
      <div className={cn("font-mono text-[12.5px] font-medium leading-tight", c.text)}>
        {data.label}
      </div>
      {data.sub && (
        <div className="mt-0.5 text-[10px] text-muted-foreground">{data.sub}</div>
      )}
      <Handle type="source" position={Position.Right} id="r" className="!opacity-0" />
      <Handle type="target" position={Position.Left} id="l" className="!opacity-0" />
      <Handle type="source" position={Position.Bottom} id="b" className="!opacity-0" />
      <Handle type="target" position={Position.Top} id="t" className="!opacity-0" />
    </div>
  );
});

export const StepNode = memo(function StepNode({
  data,
}: NodeProps & { data: BaseData & { num?: string; active?: boolean } }) {
  const tone = data.tone ?? "muted";
  const c = toneToClasses[tone];
  return (
    <div
      className={cn(
        "min-w-[170px] rounded-md border-2 px-3 py-2 shadow-sm transition-all",
        c.border,
        c.bg,
        data.active ? "scale-105" : "opacity-90",
      )}
    >
      {data.num && (
        <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {data.num}
        </div>
      )}
      <div className={cn("text-[12.5px] font-medium leading-tight", c.text)}>
        {data.label}
      </div>
      {data.sub && (
        <div className="mt-1 font-mono text-[10.5px] leading-snug text-muted-foreground">
          {data.sub}
        </div>
      )}
      <Handle type="source" position={Position.Right} id="r" className="!opacity-0" />
      <Handle type="target" position={Position.Left} id="l" className="!opacity-0" />
      <Handle type="source" position={Position.Bottom} id="b" className="!opacity-0" />
      <Handle type="target" position={Position.Top} id="t" className="!opacity-0" />
    </div>
  );
});

// eslint-disable-next-line react-refresh/only-export-components
export const nodeTypes = {
  pallet: PalletNode,
  state: StateNode,
  step: StepNode,
};
