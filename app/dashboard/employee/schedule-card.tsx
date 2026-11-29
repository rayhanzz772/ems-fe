"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@/components/ui";
import type { Shift } from "@/lib/attendance";
import { formatDateKey, shiftTime } from "@/lib/attendance";
import type { Holiday } from "./types";

type ScheduleCardProps = {
  shift: Shift | null;
  loading: boolean;
  holidays: Holiday[];
  holidaysLoading: boolean;
  canViewHolidays: boolean;
  className?: string;
};

export function ScheduleCard({
  shift,
  loading,
  holidays,
  holidaysLoading,
  canViewHolidays,
  className,
}: ScheduleCardProps) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Schedule</CardTitle>
          <CardDescription>Today&apos;s shift and upcoming holidays.</CardDescription>
        </div>
        {canViewHolidays && (
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/holidays" />}
          >
            Holidays <ArrowUpRight aria-hidden="true" />
          </Button>
        )}
      </CardHeader>
      <CardContent className="gap-4">
        <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-4 ring-1 ring-foreground/5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
            <CalendarClock aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Today&apos;s shift
            </p>
            {loading ? (
              <Skeleton className="mt-1 h-5 w-40" />
            ) : shift ? (
              <>
                <p className="truncate text-sm font-medium">{shift.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {shiftTime(shift)}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No shift assigned</p>
            )}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
            Upcoming holidays
          </p>
          {holidaysLoading ? (
            <div className="mt-3 space-y-3">
              {Array.from({ length: 2 }, (_, index) => (
                <div key={index} className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-lg" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </div>
          ) : holidays.length ? (
            <ul className="mt-3 space-y-3">
              {holidays.map((holiday) => (
                <li key={holiday.id} className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-muted/60 ring-1 ring-foreground/5">
                    <span className="text-sm leading-none font-semibold tabular-nums">
                      {formatDateKey(holiday.date, { day: "2-digit" })}
                    </span>
                    <span className="mt-0.5 text-[10px] leading-none tracking-wide text-muted-foreground uppercase">
                      {formatDateKey(holiday.date, { month: "short" })}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{holiday.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {holiday.branch?.name
                        ? `${holiday.branch.name} only`
                        : "Company-wide"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              No upcoming holidays.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
