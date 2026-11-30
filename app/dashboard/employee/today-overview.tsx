"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import type { AttendanceDay, Shift } from "@/lib/attendance";
import {
  formatDuration,
  formatMinutes,
  formatTime,
  shiftTime,
  statusMeta,
  workedMinutes,
} from "@/lib/attendance";

type TodayOverviewProps = {
  day: AttendanceDay | null;
  shift: Shift | null;
  loading: boolean;
  className?: string;
};

function Row({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "mt-1 text-sm font-medium tabular-nums",
          muted && "text-muted-foreground",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

export function TodayOverview({
  day,
  shift,
  loading,
  className,
}: TodayOverviewProps) {
  const status = day ? statusMeta[day.status] : null;
  const late = day?.late_minutes ?? 0;
  const earlyLeave = day?.early_leave_minutes ?? 0;
  const overtime = day?.overtime_minutes ?? 0;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Today at a glance</CardTitle>
        <CardDescription>
          Schedule, punches and the numbers behind today&apos;s record.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="grid grid-cols-2 gap-5">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index}>
                <Skeleton className="h-3 w-20" />
                <Skeleton className="mt-2 h-5 w-24" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
              <Row
                label="Work schedule"
                value={
                  shift
                    ? `${shift.name} · ${shiftTime(shift)}`
                    : day?.shift_id
                      ? "Assigned shift"
                      : "No shift assigned"
                }
                muted={!shift}
              />
              <div>
                <dt className="text-xs text-muted-foreground">Status</dt>
                <dd className="mt-1">
                  {status ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
                        status.className,
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn("size-1.5 rounded-full", status.dot)}
                      />
                      {status.label}
                    </span>
                  ) : (
                    <span className="text-sm font-medium text-muted-foreground">
                      Not started
                    </span>
                  )}
                </dd>
              </div>
              <Row
                label="Clock in"
                value={formatTime(day?.check_in_at)}
                muted={!day?.check_in_at}
              />
              <Row
                label="Clock out"
                value={formatTime(day?.check_out_at)}
                muted={!day?.check_out_at}
              />
              <Row
                label="Worked"
                value={
                  day?.check_in_at
                    ? formatDuration(workedMinutes(day, null))
                    : "—"
                }
                muted={!day?.check_in_at}
              />
              <Row
                label="Late"
                value={late > 0 ? formatMinutes(late) : "On time"}
                muted={late === 0}
              />
            </dl>

            {(earlyLeave > 0 || overtime > 0) && (
              <div className="flex flex-wrap gap-2 border-t border-border/70 pt-4">
                {earlyLeave > 0 && (
                  <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                    Early leave {formatMinutes(earlyLeave)}
                  </span>
                )}
                {overtime > 0 && (
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Overtime {formatMinutes(overtime)}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
