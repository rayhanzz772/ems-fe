"use client";

import { CalendarClock } from "lucide-react";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";
import type { AttendanceDay, Shift } from "@/lib/attendance";
import {
  formatDateKey,
  formatDuration,
  formatMinutes,
  formatTime,
  shiftTime,
  statusMeta,
} from "@/lib/attendance";

type RecordDetailDialogProps = {
  day: AttendanceDay | null;
  shift: Shift | null;
  canRequestAdjustment: boolean;
  onClose: () => void;
  onRequestAdjustment: (day: AttendanceDay) => void;
};

export function RecordDetailDialog({
  day,
  shift,
  canRequestAdjustment,
  onClose,
  onRequestAdjustment,
}: RecordDetailDialogProps) {
  if (!day) return null;

  const meta = statusMeta[day.status];
  const rows = [
    {
      label: "Worked",
      value: day.check_in_at
        ? formatDuration(day.worked_minutes ?? 0)
        : "—",
    },
    {
      label: "Late",
      value: day.late_minutes ? formatMinutes(day.late_minutes) : "—",
    },
    {
      label: "Early leave",
      value: day.early_leave_minutes
        ? formatMinutes(day.early_leave_minutes)
        : "—",
    },
    {
      label: "Overtime",
      value: day.overtime_minutes
        ? formatMinutes(day.overtime_minutes)
        : "—",
    },
    {
      label: "Holiday work",
      value: day.holiday_worked_minutes
        ? formatMinutes(day.holiday_worked_minutes)
        : "—",
    },
    {
      label: "Schedule",
      value: shift
        ? `${shift.name} · ${shiftTime(shift)}`
        : day.shift_id
          ? "Assigned shift"
          : "No shift assigned",
    },
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {formatDateKey(day.date, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </DialogTitle>
          <DialogDescription>
            Attendance record for this day. Closed periods can only be changed
            through an approved adjustment.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${meta.className}`}
          >
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${meta.dot}`}
            />
            {meta.label}
          </span>

          <dl className="divide-y divide-border/70 rounded-xl bg-muted/40 px-4 ring-1 ring-foreground/5">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-4 py-2.5 text-sm"
              >
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="text-right font-medium tabular-nums">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-muted/40 p-3 ring-1 ring-foreground/5">
              <p className="text-xs text-muted-foreground">Clock in</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {formatTime(day.check_in_at)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 p-3 ring-1 ring-foreground/5">
              <p className="text-xs text-muted-foreground">Clock out</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {formatTime(day.check_out_at)}
              </p>
            </div>
          </div>
        </div>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Close
          </DialogClose>
          {canRequestAdjustment && (
            <Button
              onClick={() => {
                onClose();
                onRequestAdjustment(day);
              }}
            >
              <CalendarClock aria-hidden="true" />
              Request adjustment
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
