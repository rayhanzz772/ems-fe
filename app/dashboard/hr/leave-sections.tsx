"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Palmtree, Users } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import type { DashboardLeaveEntry } from "@/lib/api";
import { tintStyle } from "@/lib/color";
import { formatDateRange } from "@/lib/attendance";
import { initialsFor } from "./utils";

type LeaveSectionProps = {
  leaves: DashboardLeaveEntry[];
  canViewLeaves: boolean;
  className?: string;
};

function LeaveRow({ leave }: { leave: DashboardLeaveEntry }) {
  return (
    <div className="flex items-start gap-3">
      <span
        className="tint flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
        style={tintStyle(leave.leave_type_color)}
      >
        {initialsFor(leave.employee_name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{leave.employee_name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {leave.leave_type} · {leave.duration_days} day
          {leave.duration_days === 1 ? "" : "s"}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatDateRange(leave.start_date, leave.end_date)}
        </p>
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <p className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
      {message}
    </p>
  );
}

function ViewAllLink({ href }: { href: string }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      nativeButton={false}
      render={<Link href={href} />}
    >
      View all <ArrowUpRight aria-hidden="true" />
    </Button>
  );
}

export function PendingApprovals({
  leaves,
  total,
  canViewLeaves,
  className,
}: LeaveSectionProps & { total: number }) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Awaiting your approval</CardTitle>
          <CardDescription>
            {total
              ? `${total} leave request${total === 1 ? "" : "s"} in the queue.`
              : "The approval queue is clear."}
          </CardDescription>
        </div>
        {canViewLeaves && <ViewAllLink href="/leaves" />}
      </CardHeader>
      <CardContent className="space-y-4">
        {leaves.length ? (
          leaves.slice(0, 5).map((leave) => (
            <LeaveRow key={leave.id} leave={leave} />
          ))
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-8 text-center">
            <CheckCircle2
              aria-hidden="true"
              className="size-5 text-emerald-600 dark:text-emerald-300"
            />
            <p className="text-sm text-muted-foreground">
              No pending leave requests.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type OnLeaveTodayProps = {
  total: number;
  employees: DashboardLeaveEntry[];
  canViewLeaves: boolean;
  className?: string;
};

export function OnLeaveToday({
  total,
  employees,
  canViewLeaves,
  className,
}: OnLeaveTodayProps) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>On leave today</CardTitle>
          <CardDescription>
            {total
              ? `${total} employee${total === 1 ? "" : "s"} away today.`
              : "Everyone is available today."}
          </CardDescription>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
          <Palmtree aria-hidden="true" className="size-4" />
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        {employees.length ? (
          employees.slice(0, 5).map((leave) => (
            <LeaveRow key={leave.id} leave={leave} />
          ))
        ) : (
          <EmptyState message="No one is on leave today." />
        )}
        {canViewLeaves && employees.length > 5 && (
          <ViewAllLink href="/leaves" />
        )}
      </CardContent>
    </Card>
  );
}

export function UpcomingLeave({
  leaves,
  canViewLeaves,
  className,
}: LeaveSectionProps) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Upcoming leave</CardTitle>
          <CardDescription>Scheduled time off ahead.</CardDescription>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-700 dark:text-violet-300">
          <Users aria-hidden="true" className="size-4" />
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        {leaves.length ? (
          leaves.slice(0, 4).map((leave) => (
            <LeaveRow key={leave.id} leave={leave} />
          ))
        ) : (
          <EmptyState message="No upcoming leave scheduled." />
        )}
        {canViewLeaves && leaves.length > 4 && (
          <ViewAllLink href="/leaves" />
        )}
      </CardContent>
    </Card>
  );
}
