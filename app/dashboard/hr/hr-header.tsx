"use client";

import Link from "next/link";
import { Activity, Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { formatLongDate } from "@/lib/attendance";

type HrHeaderProps = {
  name: string;
  identity: string;
  todayKey: string;
  pendingLeave: number;
  canReviewLeave: boolean;
  canAddEmployee: boolean;
  canViewActivity: boolean;
};

function greetingFor(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function HrHeader({
  name,
  identity,
  todayKey,
  pendingLeave,
  canReviewLeave,
  canAddEmployee,
  canViewActivity,
}: HrHeaderProps) {
  const hour = new Date().getHours();

  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          {formatLongDate(todayKey)}
        </p>
        <h1
          className="mt-1.5 truncate text-2xl font-semibold tracking-tight sm:text-3xl"
          suppressHydrationWarning
        >
          {greetingFor(hour)}, {name}
        </h1>
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {identity || "People operations"}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {canViewActivity && (
          <Button
            variant="ghost"
            nativeButton={false}
            render={<Link href="/audit-logs" />}
          >
            <Activity aria-hidden="true" />
            View activity
          </Button>
        )}
        {canAddEmployee && (
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/employees" />}
          >
            <Plus aria-hidden="true" />
            Add employee
          </Button>
        )}
        {canReviewLeave && (
          <Button nativeButton={false} render={<Link href="/leaves" />}>
            Review leave
            {pendingLeave > 0 && (
              <span className="ml-1 rounded-full bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">
                {pendingLeave}
              </span>
            )}
          </Button>
        )}
      </div>
    </header>
  );
}
