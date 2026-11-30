"use client";

import dynamic from "next/dynamic";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Skeleton,
} from "@/components/ui";
import { AttendanceStats } from "@/components/attendance/attendance-stats";
import type { AttendanceDay, AttendanceSummary } from "@/lib/attendance";
import { formatDuration } from "@/lib/attendance";

const DailyHoursChart = dynamic(
  () => import("./charts").then((mod) => mod.DailyHoursChart),
  { ssr: false, loading: () => <Skeleton className="h-[230px] w-full" /> },
);

const StatusBreakdownChart = dynamic(
  () => import("./charts").then((mod) => mod.StatusBreakdownChart),
  { ssr: false, loading: () => <Skeleton className="h-[160px] w-full" /> },
);

type MonthSummaryProps = {
  period: string;
  onPeriodChange: (period: string) => void;
  summary: AttendanceSummary | undefined;
  days: AttendanceDay[];
  loading: boolean;
  error: string;
  closed: boolean;
  totalWorked: number;
};

export function MonthSummary({
  period,
  onPeriodChange,
  summary,
  days,
  loading,
  error,
  closed,
  totalWorked,
}: MonthSummaryProps) {
  const hasDays = days.length > 0;

  return (
    <section aria-labelledby="month-summary-heading" className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="month-summary-heading"
            className="text-base font-semibold tracking-tight"
          >
            Monthly summary
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Your recorded hours, attendance mix and period status.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="rounded-xl bg-muted/50 px-3.5 py-2 ring-1 ring-foreground/5">
            <p className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Total worked
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums">
              {loading ? "—" : formatDuration(totalWorked)}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="attendance-period" className="text-xs">
              Month
            </Label>
            <Input
              id="attendance-period"
              type="month"
              value={period}
              className="w-44 bg-card"
              onChange={(event) => {
                if (event.target.value) onPeriodChange(event.target.value);
              }}
            />
          </div>
        </div>
      </div>

      {closed && (
        <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
          This period is closed. Corrections require an approved attendance
          adjustment.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <AttendanceStats summary={summary} loading={loading} />

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Daily hours</CardTitle>
            <CardDescription>
              Recorded working time per day in the selected month.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[230px] w-full" />
            ) : hasDays ? (
              <DailyHoursChart days={days} />
            ) : (
              <EmptyChart message="No attendance to chart for this month." />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Status breakdown</CardTitle>
            <CardDescription>How your days are classified.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[160px] w-full" />
            ) : hasDays ? (
              <StatusBreakdownChart days={days} />
            ) : (
              <EmptyChart message="No attendance to chart for this month." />
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <p className="flex h-[160px] items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
      {message}
    </p>
  );
}
