"use client";

import type { ReactNode } from "react";
import { AlertTriangleIcon, InboxIcon } from "lucide-react";
import { cn } from "cn";

import { Card, CardContent } from "@/components/ui";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  getPaginationRange,
} from "@/components/ui/pagination";
import { formatIDR, statusLabel } from "@/lib/payroll";

const statusTones: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  CALCULATED: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  PENDING_APPROVAL: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  APPROVED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REJECTED: "bg-destructive/10 text-destructive",
  FINALIZED: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  PAID: "bg-emerald-600/10 text-emerald-700 dark:text-emerald-300",
  VOIDED: "bg-destructive/10 text-destructive",
  REOPENED: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  OPEN: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  CLOSED: "bg-muted text-muted-foreground",
  ACTIVE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  ARCHIVED: "bg-muted text-muted-foreground",
  PENDING: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  INCLUDED: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  EARNING: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  DEDUCTION: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  COMPANY: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string | null | undefined;
  label?: string;
  className?: string;
}) {
  const value = status ?? "UNKNOWN";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        statusTones[value] ?? "bg-muted text-muted-foreground",
        className,
      )}
    >
      {label ?? statusLabel(value)}
    </span>
  );
}

export function Money({
  value,
  cents = false,
  className,
}: {
  value: string | number | null | undefined;
  cents?: boolean;
  className?: string;
}) {
  const formatted = cents
    ? formatIDR(value === null || value === undefined ? null : Number(value) / 100)
    : formatIDR(value);
  return (
    <span className={cn("tabular-nums whitespace-nowrap", className)}>
      {formatted}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="font-heading text-2xl leading-tight font-semibold tracking-tight">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

export function Kpi({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "positive" | "warning" | "negative";
}) {
  return (
    <Card size="sm" className="min-w-0">
      <CardContent className="gap-1">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </p>
        <p
          className={cn(
            "truncate font-heading text-2xl leading-tight font-semibold tabular-nums",
            tone === "positive" && "text-emerald-700 dark:text-emerald-300",
            tone === "warning" && "text-amber-700 dark:text-amber-300",
            tone === "negative" && "text-destructive",
          )}
        >
          {value}
        </p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export function Tabs({
  value,
  onChange,
  options,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string; count?: number }>;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "flex w-full gap-1 overflow-x-auto rounded-lg border bg-muted/40 p-1",
        className,
      )}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            value === option.value
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
          {option.count !== undefined && (
            <span className="ml-1.5 text-xs text-muted-foreground">
              {option.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  compact = false,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center",
        compact ? "px-4 py-8" : "px-6 py-14",
      )}
    >
      <InboxIcon className="size-7 text-muted-foreground/70" aria-hidden="true" />
      <p className="font-medium">{title}</p>
      {description && (
        <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
    >
      <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Paginator({
  page,
  perPage,
  total,
  onPageChange,
}: {
  page: number;
  perPage: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / Math.max(1, perPage)));
  if (total <= perPage) return null;

  return (
    <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted-foreground">
        {total.toLocaleString("en-US")} records · page {page} of {pageCount}
      </p>
      <Pagination className="mx-0 w-auto justify-end">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page <= 1}
            />
          </PaginationItem>
          {getPaginationRange(page, pageCount).map((item, index) =>
            item === "ellipsis" ? (
              <PaginationItem key={`ellipsis-${index}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={item}>
                <PaginationLink
                  isActive={item === page}
                  onClick={() => onPageChange(item)}
                >
                  {item}
                </PaginationLink>
              </PaginationItem>
            ),
          )}
          <PaginationItem>
            <PaginationNext
              onClick={() => onPageChange(Math.min(pageCount, page + 1))}
              disabled={page >= pageCount}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

export function TableStateRow({
  colSpan,
  loading,
  error,
  empty,
  emptyDescription,
  action,
}: {
  colSpan: number;
  loading: boolean;
  error?: string | null;
  empty: boolean;
  emptyDescription?: string;
  action?: ReactNode;
}) {
  if (loading) {
    return (
      <tr>
        <td colSpan={colSpan} className="px-3 py-10 text-center text-sm text-muted-foreground">
          Loading payroll data…
        </td>
      </tr>
    );
  }
  if (error) {
    return (
      <tr>
        <td colSpan={colSpan} className="px-3 py-4">
          <ErrorNote>{error}</ErrorNote>
        </td>
      </tr>
    );
  }
  if (empty) {
    return (
      <tr>
        <td colSpan={colSpan} className="px-3 py-4">
          <EmptyState
            compact
            title="Nothing here yet"
            description={emptyDescription}
            action={action}
          />
        </td>
      </tr>
    );
  }
  return null;
}
