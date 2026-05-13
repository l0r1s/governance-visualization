import type { ReactNode } from "react";

export function Panel({
  title,
  hint,
  children,
  className = "",
}: {
  title?: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-lg border border-[var(--color-border)] bg-[var(--color-panel)] ${className}`}
    >
      {(title || hint) && (
        <header className="flex items-baseline justify-between border-b border-[var(--color-border)] px-4 py-3">
          {title && (
            <h3 className="m-0 text-[13px] font-medium uppercase tracking-[0.08em] text-[var(--color-text)]">
              {title}
            </h3>
          )}
          {hint && (
            <span className="text-[12px] text-[var(--color-text-dim)]">{hint}</span>
          )}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Pill({
  children,
  tone = "default",
  className = "",
}: {
  children: ReactNode;
  tone?: "default" | "accent" | "warn" | "danger" | "info" | "success";
  className?: string;
}) {
  const tones: Record<string, string> = {
    default: "border-[var(--color-border-2)] text-[var(--color-text-muted)]",
    accent: "border-[var(--color-accent)]/40 text-[var(--color-accent)] bg-[var(--color-accent)]/10",
    warn: "border-[var(--color-warn)]/40 text-[var(--color-warn)] bg-[var(--color-warn)]/10",
    danger: "border-[var(--color-danger)]/40 text-[var(--color-danger)] bg-[var(--color-danger)]/10",
    info: "border-[var(--color-info)]/40 text-[var(--color-info)] bg-[var(--color-info)]/10",
    success:
      "border-[var(--color-accent-2)]/40 text-[var(--color-accent-2)] bg-[var(--color-accent-2)]/10",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function KV({
  k,
  v,
  mono = true,
}: {
  k: ReactNode;
  v: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-[12px] uppercase tracking-wide text-[var(--color-text-dim)]">
        {k}
      </span>
      <span
        className={`text-right text-[13px] ${
          mono ? "font-[family-name:var(--font-mono)]" : ""
        } text-[var(--color-text)]`}
      >
        {v}
      </span>
    </div>
  );
}
