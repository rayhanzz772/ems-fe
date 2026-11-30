"use client";

import { Skeleton } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { AttendanceSummary } from "@/lib/attendance";
import { formatDecimal, formatMinutes, toNumber } from "@/lib/attendance";

type AttendanceStatsProps = {
  summary: AttendanceSummary | undefined;
  loading: boolean;
  className?: string;
};

export function AttendanceStats({
  summary,
  loading,
  className,
}: AttendanceStatsProps) {
  const items = summary
    ? [
        {
          label: "Present",
          value: String(toNumber(summary.present_days)),
          hint: `${toNumber(summary.work_days)} work days`,
        },
        {
          label: "Late",
          value: String(toNumber(summary.late_count)),
          hint: `${formatMinutes(toNumber(summary.late_minutes))} total`,
        },
        {
          label: "Absent",
          value: String(toNumber(summary.absent_days)),
          hint: "this month",
        },
        {
          label: "On leave",
          value: String(toNumber(summary.leave_days)),
          hint: "approved days",
        },
        {
          label: "Early leave",
          value: String(toNumber(summary.early_leave_count)),
          hint: `${formatMinutes(toNumber(summary.early_leave_minutes))} total`,
        },
        {
          label: "Overtime",
          value: `${formatDecimal(summary.overtime_hours)}h`,
          hint: "this month",
        },
      ]
    : [];

  return (
    <section
      aria-label="Attendance summary this month"
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border/70 shadow-xs ring-1 ring-foreground/10 sm:grid-cols-3 xl:grid-cols-6",
        className,
      )}
    >
      {loading ? (
        Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="bg-card px-4 py-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-2 h-7 w-10" />
            <Skeleton className="mt-1 h-3 w-20" />
          </div>
        ))
      ) : summary ? (
        items.map((item) => (
          <div
            key={item.label}
            className="bg-card px-4 py-4 transition-colors hover:bg-muted/40"
          >
            <p className="text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
              {item.label}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {item.value}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {item.hint}
            </p>
          </div>
        ))
      ) : (
        <p className="col-span-full bg-card px-4 py-5 text-sm text-muted-foreground">
          No attendance data for this month yet.
        </p>
      )}
    </section>
  );
}
