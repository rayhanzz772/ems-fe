"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CircleAlert,
  ClipboardCheck,
  LogOut,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

type ActionCenterProps = {
  pendingLeave: number;
  openCheckIns: number | null;
  pendingAdjustments: number | null;
  canReviewLeave: boolean;
  canViewAttendance: boolean;
  className?: string;
};

type Metric = {
  label: string;
  value: number;
  hint: string;
  icon: typeof UserCheck;
  className: string;
  href: string | null;
};

export function ActionCenter({
  pendingLeave,
  openCheckIns,
  pendingAdjustments,
  canReviewLeave,
  canViewAttendance,
  className,
}: ActionCenterProps) {
  const metrics: Metric[] = [
    {
      label: "Pending leave",
      value: pendingLeave,
      hint: "Awaiting your decision",
      icon: UserCheck,
      className: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
      href: canReviewLeave ? "/leaves" : null,
    },
  ];

  if (openCheckIns !== null) {
    metrics.push({
      label: "Open check-ins",
      value: openCheckIns,
      hint: "This month, not clocked out",
      icon: LogOut,
      className: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
      href: canViewAttendance ? "/attendance" : null,
    });
  }

  if (pendingAdjustments !== null) {
    metrics.push({
      label: "Adjustments",
      value: pendingAdjustments,
      hint: "Attendance corrections",
      icon: ClipboardCheck,
      className: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
      href: canViewAttendance ? "/attendance" : null,
    });
  }

  return (
    <section
      aria-labelledby="action-center-heading"
      className={cn(
        "relative flex flex-col overflow-hidden rounded-2xl bg-card shadow-xs ring-1 ring-foreground/10",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-0.5 bg-button-primary"
      />
      <div className="flex h-full flex-col gap-5 p-5 sm:p-6 lg:p-7">
        <div>
          <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            People operations
          </p>
          <h2
            id="action-center-heading"
            className="mt-1.5 text-xl font-semibold tracking-tight sm:text-2xl"
          >
            Today at your organization
          </h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Approvals and attendance exceptions that need someone to act.
          </p>
        </div>

        <div
          className={cn(
            "grid flex-1 content-start gap-3",
            metrics.length >= 3
              ? "sm:grid-cols-3"
              : metrics.length === 2
                ? "sm:grid-cols-2"
                : "",
          )}
        >
          {metrics.map((metric) => {
            const Icon = metric.icon;
            const body = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "flex size-9 items-center justify-center rounded-xl",
                      metric.className,
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  {metric.href && (
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-4 text-muted-foreground"
                    />
                  )}
                </div>
                <p className="mt-3 text-3xl font-semibold tabular-nums">
                  {metric.value}
                </p>
                <p className="text-sm font-medium">{metric.label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {metric.hint}
                </p>
              </>
            );

            return metric.href ? (
              <Link
                key={metric.label}
                href={metric.href}
                className="rounded-xl bg-muted/50 p-4 ring-1 ring-foreground/5 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {body}
              </Link>
            ) : (
              <div
                key={metric.label}
                className="rounded-xl bg-muted/50 p-4 ring-1 ring-foreground/5"
              >
                {body}
              </div>
            );
          })}
        </div>

        {pendingLeave > 0 && (
          <div className="flex items-start gap-3 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-800 ring-1 ring-amber-500/20 dark:text-amber-200">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p className="flex-1">
              {pendingLeave} leave request{pendingLeave === 1 ? "" : "s"} waiting
              for approval. Clear the queue to keep teams moving.
            </p>
          </div>
        )}

        <div className="mt-auto flex flex-col gap-2 border-t border-border/70 pt-4 sm:flex-row sm:items-center">
          {canReviewLeave && (
            <Button
              size="lg"
              className="h-11 px-5"
              nativeButton={false}
              render={<Link href="/leaves" />}
            >
              Review leave requests
            </Button>
          )}
          {canViewAttendance && (
            <Button
              variant="outline"
              nativeButton={false}
              className="sm:ml-auto"
              render={<Link href="/attendance" />}
            >
              Open attendance <ArrowUpRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
