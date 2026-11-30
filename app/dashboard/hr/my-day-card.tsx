"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CalendarDays,
  Clock3,
  LogIn,
  LogOut,
  RotateCw,
} from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
  Spinner,
} from "@/components/ui";
import { useAuth } from "@/hooks/use-auth";
import { useMyAttendance, usePunch, useShifts } from "@/hooks/use-attendance";
import { ApiError, api, type ApiResponse } from "@/lib/api";
import type { Shift } from "@/lib/attendance";
import {
  formatDateKey,
  formatDuration,
  formatLongDate,
  formatTime,
  phaseFor,
  shiftTime,
  statusMeta,
  toDateKey,
  workedMinutes,
} from "@/lib/attendance";
import { useNow } from "@/components/attendance/live-clock";
import { cn } from "@/lib/utils";

type Holiday = { id: string; date: string; name: string };

type MyDayCardProps = {
  className?: string;
};

export function MyDayCard({ className }: MyDayCardProps) {
  const { user, can, loading: authLoading } = useAuth();
  const now = useNow();
  const todayKey = toDateKey(new Date());
  const period = todayKey.slice(0, 7);
  const employeeId = user?.employee_id ?? "";
  const canRead = can("attendance.read_self");
  const canRecord = can("attendance.record_self");

  const myQuery = useMyAttendance(
    period,
    !authLoading && Boolean(employeeId) && canRead,
  );
  const day = myQuery.data?.days.find((item) => item.date === todayKey) ?? null;

  const shiftQuery = useShifts(
    !authLoading && can("shift.read") && Boolean(day?.shift_id),
  );
  const shift: Shift | null = day?.shift_id
    ? (shiftQuery.data?.find((item) => item.id === day.shift_id) ?? null)
    : null;

  const holidayQuery = useQuery<Holiday[]>({
    queryKey: ["holidays", "dashboard"],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Holiday[]>>(
        "/holidays?status=true&per_page=100",
      );
      return response.data;
    },
    enabled: !authLoading && can("holiday.read"),
  });

  const nextHoliday = (holidayQuery.data ?? [])
    .filter((holiday) => holiday.date.slice(0, 10) >= todayKey)
    .sort((left, right) => left.date.localeCompare(right.date))[0];

  const { punch, punching, actionError } = usePunch();
  const [confirmOut, setConfirmOut] = useState(false);
  const phase = phaseFor(day);
  const meta = day ? statusMeta[day.status] : null;
  const loading = myQuery.isLoading;
  const error = myQuery.error
    ? myQuery.error instanceof ApiError
      ? myQuery.error.message
      : "Unable to load your attendance."
    : "";
  const hasEmployee = Boolean(employeeId);
  const canClockIn =
    hasEmployee && canRecord && !loading && !error && !day?.check_in_at && phase !== "OFF";
  const canClockOut =
    hasEmployee &&
    canRecord &&
    !loading &&
    !error &&
    Boolean(day?.check_in_at) &&
    !day?.check_out_at;

  function confirmPunchOut() {
    setConfirmOut(false);
    void punch("out");
  }

  return (
    <>
      <Card className={className}>
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>My day</CardTitle>
            <CardDescription>{formatLongDate(todayKey)}</CardDescription>
          </div>
          {loading ? (
            <Skeleton className="h-5 w-20 rounded-full" />
          ) : (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium",
                meta?.className ?? "bg-muted text-muted-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 rounded-full",
                  phase === "WORKING"
                    ? "animate-pulse bg-emerald-500"
                    : (meta?.dot ?? "bg-muted-foreground/60"),
                )}
              />
              {meta?.label ?? "Not started"}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
          >
            <p>{error}</p>
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => void myQuery.refetch()}
            >
              <RotateCw aria-hidden="true" /> Retry
            </Button>
          </div>
        ) : !hasEmployee ? (
          <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
            Link your account to an employee record to record attendance.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "In", value: formatTime(day?.check_in_at) },
                { label: "Out", value: formatTime(day?.check_out_at) },
                {
                  label: "Worked",
                  value: day?.check_in_at
                    ? formatDuration(workedMinutes(day, now))
                    : "—",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl bg-muted/60 px-3 py-2.5 ring-1 ring-foreground/5"
                >
                  <p className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                    {item.label}
                  </p>
                  <p className="mt-1 text-base font-semibold tabular-nums">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-2 text-muted-foreground">
                <Clock3 aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">
                  {shift
                    ? `${shift.name} · ${shiftTime(shift)}`
                    : day?.shift_id
                      ? "Assigned shift"
                      : "No shift assigned"}
                </span>
              </p>
              {can("holiday.read") && nextHoliday && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">
                    Next holiday ·{" "}
                    {formatDateKey(nextHoliday.date, {
                      day: "numeric",
                      month: "short",
                    })}{" "}
                    · {nextHoliday.name}
                  </span>
                </p>
              )}
            </div>

            {actionError && (
              <p
                role="alert"
                className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {actionError}
              </p>
            )}
          </>
        )}

        <div className="flex flex-col gap-2 border-t border-border/70 pt-3">
          {canClockIn && (
            <Button
              className="w-full"
              disabled={punching !== null}
              onClick={() => void punch("in")}
            >
              {punching === "in" ? (
                <Spinner aria-hidden="true" />
              ) : (
                <LogIn aria-hidden="true" />
              )}
              Clock in
            </Button>
          )}
          {canClockOut && (
            <Button
              className="w-full"
              disabled={punching !== null}
              onClick={() => setConfirmOut(true)}
            >
              {punching === "out" ? (
                <Spinner aria-hidden="true" />
              ) : (
                <LogOut aria-hidden="true" />
              )}
              Clock out
            </Button>
          )}
          {!canRecord && hasEmployee && !loading && !error && (
            <p className="text-xs text-muted-foreground">
              You can view attendance, but not record it.
            </p>
          )}
          {canRead && (
            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<Link href="/attendance" />}
            >
              Open attendance <ArrowUpRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
      <Dialog open={confirmOut} onOpenChange={setConfirmOut}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clock out now?</DialogTitle>
            <DialogDescription>
              Clocked in at {formatTime(day?.check_in_at)} ·{" "}
              {formatDuration(workedMinutes(day, now))} worked so far. Clocking
              out ends your attendance for today.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button onClick={confirmPunchOut} disabled={punching !== null}>
              {punching === "out" ? (
                <Spinner aria-hidden="true" />
              ) : (
                <LogOut aria-hidden="true" />
              )}
              Clock out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
