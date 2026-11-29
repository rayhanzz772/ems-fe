"use client";

import Link from "next/link";
import { ArrowUpRight, Palmtree } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@/components/ui";
import { tintStyle } from "@/lib/color";
import type { LeaveBalance, SelfLeave } from "./types";
import { formatDateRange } from "@/lib/attendance";
import { number } from "./utils";

type LeaveBalanceCardProps = {
  balances: LeaveBalance[];
  loading: boolean;
  error: string;
  leaves: SelfLeave[];
  leavesLoading: boolean;
  year: string;
  todayKey: string;
  canRequest: boolean;
  className?: string;
};

export function LeaveBalanceCard({
  balances,
  loading,
  error,
  leaves,
  leavesLoading,
  year,
  todayKey,
  canRequest,
  className,
}: LeaveBalanceCardProps) {
  const rows = balances
    .filter((balance) => balance.leave_type?.name)
    .map((balance) => {
      const total =
        number(balance.allocated_days) + number(balance.adjustment_days);
      const used = number(balance.used_days);
      return {
        id: balance.id,
        name: balance.leave_type?.name ?? "Leave",
        color: balance.leave_type?.color,
        total,
        used,
        remaining: Math.max(0, total - used),
        percent: total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0,
      };
    });

  const pending = leaves.filter((leave) => leave.status === "PENDING").length;
  const approved = leaves.filter((leave) => leave.status === "APPROVED").length;
  const nextLeave = leaves
    .filter(
      (leave) => leave.status === "APPROVED" && leave.startDate >= todayKey,
    )
    .sort((left, right) => left.startDate.localeCompare(right.startDate))[0];

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Leave balance</CardTitle>
          <CardDescription>Remaining allowance for {year}.</CardDescription>
        </div>
        {canRequest && (
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/leaves" />}
          >
            Request <ArrowUpRight aria-hidden="true" />
          </Button>
        )}
      </CardHeader>
      <CardContent className="gap-4">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 2 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-1.5 w-full" />
              </div>
            ))}
          </div>
        ) : error ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : rows.length ? (
          <div className="space-y-4">
            {rows.map((row) => (
              <div key={row.id} className="space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    <Palmtree
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="truncate">{row.name}</span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums">
                    <strong className="font-semibold">{row.remaining}</strong>
                    <span className="text-muted-foreground">
                      {" "}
                      / {row.total} days
                    </span>
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{
                      width: `${row.percent}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {row.used} used · {row.remaining} left
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No leave balance for this year.
          </p>
        )}

        {!leavesLoading && leaves.length > 0 && (
          <div className="grid grid-cols-2 gap-2 border-t border-border/70 pt-4">
            <div className="rounded-lg bg-muted/50 px-3 py-2.5">
              <p className="text-xs text-muted-foreground">Pending</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {pending}
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 px-3 py-2.5">
              <p className="text-xs text-muted-foreground">Approved</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {approved}
              </p>
            </div>
          </div>
        )}

        {nextLeave && (
          <p className="text-xs text-muted-foreground">
            Next leave{" "}
            <span
              className="tint rounded px-1.5 py-0.5 font-medium"
              style={tintStyle(nextLeave.color)}
            >
              {nextLeave.type}
            </span>{" "}
            · {formatDateRange(nextLeave.startDate, nextLeave.endDate)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
