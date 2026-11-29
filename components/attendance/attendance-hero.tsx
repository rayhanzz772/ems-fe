"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  CircleAlert,
  LogIn,
  LogOut,
  RotateCw,
} from "lucide-react";
import {
  Button,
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
import { cn } from "@/lib/utils";
import type {
  AttendanceDay,
  AttendancePhase,
  Shift,
} from "@/lib/attendance";
import {
  formatDuration,
  formatLongDate,
  formatMinutes,
  formatTime,
  phaseFor,
  shiftTime,
  statusMeta,
  workedMinutes,
} from "@/lib/attendance";
import { LiveClock } from "./live-clock";

type AttendanceHeroProps = {
  todayKey: string;
  now: Date | null;
  day: AttendanceDay | null;
  shift: Shift | null;
  loading: boolean;
  error: string;
  actionError: string;
  punching: "in" | "out" | null;
  canRecord: boolean;
  hasEmployee: boolean;
  onPunch: (kind: "in" | "out") => void;
  onRetry: () => void;
  historyHref?: string | null;
  historyLabel?: string;
  className?: string;
};

const phaseMeta: Record<
  AttendancePhase,
  { label: string; hint: string; className: string; dot: string }
> = {
  NOT_STARTED: {
    label: "Not started",
    hint: "Clock in when your workday begins.",
    className: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground/60",
  },
  WORKING: {
    label: "Working",
    hint: "You are on the clock.",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500",
  },
  COMPLETED: {
    label: "Completed",
    hint: "Your attendance is recorded for today.",
    className: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dot: "bg-sky-500",
  },
  OFF: {
    label: "No work today",
    hint: "No attendance is expected today.",
    className: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground/60",
  },
};

function PunchTile({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="rounded-xl bg-muted/60 px-3.5 py-3 ring-1 ring-foreground/5">
      <p className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-lg font-semibold tabular-nums",
          muted && "text-muted-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function AttendanceHero({
  todayKey,
  now,
  day,
  shift,
  loading,
  error,
  actionError,
  punching,
  canRecord,
  hasEmployee,
  onPunch,
  onRetry,
  historyHref = null,
  historyLabel = "Attendance history",
  className,
}: AttendanceHeroProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const phase = phaseFor(day);
  const meta = phaseMeta[phase];
  const dayStatus = day ? statusMeta[day.status] : null;
  const worked = workedMinutes(day, now);
  const late = day?.late_minutes ?? 0;
  const overtime = day?.overtime_minutes ?? 0;
  const earlyLeave = day?.early_leave_minutes ?? 0;

  const canClockIn =
    hasEmployee &&
    canRecord &&
    !loading &&
    !error &&
    !day?.check_in_at &&
    phase !== "OFF";
  const canClockOut =
    hasEmployee &&
    canRecord &&
    !loading &&
    !error &&
    Boolean(day?.check_in_at) &&
    !day?.check_out_at;

  const badgeLabel =
    phase === "COMPLETED" && dayStatus
      ? `${meta.label} · ${dayStatus.label}`
      : phase === "OFF" && dayStatus
        ? dayStatus.label
        : meta.label;

  function confirmClockOut() {
    setConfirmOpen(false);
    onPunch("out");
  }

  return (
    <section
      aria-labelledby="attendance-heading"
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
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="attendance-heading" className="sr-only">
              Today&apos;s attendance
            </h2>
            <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
              Attendance
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatLongDate(todayKey)}
            </p>
          </div>
          {loading ? (
            <Skeleton className="h-6 w-28 rounded-full" />
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                phase === "OFF" && day
                  ? (dayStatus?.className ?? meta.className)
                  : meta.className,
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 rounded-full",
                  phase === "WORKING"
                    ? "animate-pulse bg-emerald-500"
                    : meta.dot,
                )}
              />
              {badgeLabel}
            </span>
          )}
        </div>

        <div>
          <p className="text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl lg:text-6xl">
            <LiveClock now={now} />
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{meta.hint}</p>
        </div>

        {loading ? (
          <div className="grid gap-2 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-[70px] rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl bg-destructive/10 p-4 text-sm text-destructive sm:flex-row sm:items-center"
          >
            <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            <p className="flex-1">{error}</p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCw aria-hidden="true" /> Retry
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm">
              <CalendarClock
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              <span className="font-medium">
                {shift
                  ? shift.name
                  : day?.shift_id
                    ? "Assigned shift"
                    : "No shift assigned"}
              </span>
              {shift && (
                <span className="text-muted-foreground tabular-nums">
                  {shiftTime(shift)}
                </span>
              )}
              {day && !day.is_work_day && day.status !== "LEAVE" && (
                <span className="text-muted-foreground">· Non-working day</span>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <PunchTile
                label="Clock in"
                value={formatTime(day?.check_in_at)}
                muted={!day?.check_in_at}
              />
              <PunchTile
                label="Clock out"
                value={formatTime(day?.check_out_at)}
                muted={!day?.check_out_at}
              />
              <PunchTile
                label="Worked"
                value={day?.check_in_at ? formatDuration(worked) : "—"}
                muted={!day?.check_in_at}
              />
            </div>

            {actionError && (
              <p
                role="alert"
                className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {actionError}
              </p>
            )}

            {(late > 0 || overtime > 0 || earlyLeave > 0) && (
              <div className="flex flex-wrap gap-2 text-xs">
                {late > 0 && (
                  <span className="rounded-full bg-amber-500/10 px-2.5 py-1 font-medium text-amber-700 dark:text-amber-300">
                    Late {formatMinutes(late)}
                  </span>
                )}
                {earlyLeave > 0 && (
                  <span className="rounded-full bg-amber-500/10 px-2.5 py-1 font-medium text-amber-700 dark:text-amber-300">
                    Early leave {formatMinutes(earlyLeave)}
                  </span>
                )}
                {overtime > 0 && (
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-300">
                    Overtime {formatMinutes(overtime)}
                  </span>
                )}
              </div>
            )}
          </>
        )}

        <div className="mt-auto flex flex-col gap-2 border-t border-border/70 pt-4 sm:flex-row sm:items-center">
          {!hasEmployee ? (
            <p className="text-sm text-muted-foreground">
              Link your account to an employee record to record attendance.
            </p>
          ) : (
            <>
              {canClockOut && (
                <Button
                  size="lg"
                  className="h-11 px-5"
                  disabled={punching !== null}
                  onClick={() => setConfirmOpen(true)}
                >
                  {punching === "out" ? (
                    <Spinner aria-hidden="true" />
                  ) : (
                    <LogOut aria-hidden="true" />
                  )}
                  Clock out
                </Button>
              )}
              {canClockIn && (
                <Button
                  size="lg"
                  className="h-11 px-5"
                  disabled={punching !== null}
                  onClick={() => onPunch("in")}
                >
                  {punching === "in" ? (
                    <Spinner aria-hidden="true" />
                  ) : (
                    <LogIn aria-hidden="true" />
                  )}
                  Clock in
                </Button>
              )}
              {!canClockIn && !canClockOut && phase === "COMPLETED" && (
                <p className="flex items-center gap-2 text-sm font-medium text-sky-700 dark:text-sky-300">
                  <LogOut aria-hidden="true" className="size-4" />
                  Attendance complete for today
                </p>
              )}
              {!canClockIn && !canClockOut && phase === "OFF" && (
                <p className="text-sm text-muted-foreground">
                  No attendance needed today. See you next workday.
                </p>
              )}
              {!canRecord && (
                <p className="text-sm text-muted-foreground">
                  You can view attendance, but not record it.
                </p>
              )}
              {historyHref && (
                <Button
                  variant="ghost"
                  className="sm:ml-auto"
                  nativeButton={false}
                  render={<Link href={historyHref} />}
                >
                  {historyLabel} <ArrowUpRight aria-hidden="true" />
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clock out now?</DialogTitle>
            <DialogDescription>
              Clocked in at {formatTime(day?.check_in_at)} ·{" "}
              {formatDuration(worked)} worked so far. Clocking out ends your
              attendance for today.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button onClick={confirmClockOut} disabled={punching !== null}>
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
    </section>
  );
}
