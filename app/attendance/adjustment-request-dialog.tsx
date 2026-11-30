"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  SelectMenu,
  Spinner,
  Textarea,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import type { AttendanceDay } from "@/lib/attendance";
import {
  formatDuration,
  formatTime,
  toDateKey,
} from "@/lib/attendance";
import { showError, showSuccess } from "@/lib/toast";
import type { EmployeeOption } from "./types";
import { adjustmentTypes } from "./types";

type AdjustmentRequestDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialDate?: string;
  days: AttendanceDay[];
  canPickEmployee: boolean;
  employees: EmployeeOption[];
  employeesLoading: boolean;
  selfEmployeeId: string;
};

const emptyForm = {
  employeeId: "",
  attendanceDate: "",
  type: "MISSING_PUNCH",
  reason: "",
  requestedFrom: "",
  requestedTo: "",
};

export function AdjustmentRequestDialog({
  open,
  onOpenChange,
  initialDate,
  days,
  canPickEmployee,
  employees,
  employeesLoading,
  selfEmployeeId,
}: AdjustmentRequestDialogProps) {
  const queryClient = useQueryClient();
  const todayKey = toDateKey(new Date());
  const [form, setForm] = useState(() => ({
    ...emptyForm,
    attendanceDate: initialDate ?? todayKey,
  }));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const original = days.find((day) => day.date === form.attendanceDate);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");

    if (!form.attendanceDate) {
      setError("Attendance date is required.");
      return;
    }
    if (!form.reason.trim()) {
      setError("A reason is required.");
      return;
    }
    if (!form.employeeId && !selfEmployeeId) {
      setError(
        "Select an employee; your account is not linked to an employee record.",
      );
      return;
    }
    if (
      form.type === "OVERTIME" &&
      (!form.requestedFrom || !form.requestedTo)
    ) {
      setError("Overtime requires a start and end time.");
      return;
    }

    setSaving(true);
    try {
      await api.post("/attendance/adjustments", {
        employee_id: form.employeeId || undefined,
        attendance_date: form.attendanceDate,
        type: form.type,
        reason: form.reason.trim(),
        requested_from:
          form.type === "OVERTIME" && form.requestedFrom
            ? new Date(form.requestedFrom).toISOString()
            : undefined,
        requested_to:
          form.type === "OVERTIME" && form.requestedTo
            ? new Date(form.requestedTo).toISOString()
            : undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
      showSuccess("Adjustment requested");
      onOpenChange(false);
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to request adjustment.";
      setError(message);
      showError("Unable to request adjustment", message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !saving && onOpenChange(next)}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Request adjustment</DialogTitle>
          <DialogDescription>
            Corrections go through approval. Approved adjustments recalculate
            the period even after it is closed.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          {canPickEmployee && (
            <div className="space-y-2">
              <Label>Employee</Label>
              <SelectMenu
                ariaLabel="Adjustment employee"
                value={form.employeeId}
                placeholder="Myself"
                options={employees.map((employee) => ({
                  value: employee.id,
                  label: `${employee.employee_code} · ${employee.first_name} ${employee.last_name}`,
                }))}
                onChange={(value) =>
                  setForm({ ...form, employeeId: value })
                }
                disabled={employeesLoading}
              />
              <p className="text-xs text-muted-foreground">
                Leave empty to request for yourself.
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="adjustment-date">Attendance date</Label>
              <Input
                id="adjustment-date"
                type="date"
                required
                value={form.attendanceDate}
                onChange={(event) =>
                  setForm({ ...form, attendanceDate: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <SelectMenu
                ariaLabel="Adjustment type"
                value={form.type}
                options={adjustmentTypes}
                onChange={(value) => setForm({ ...form, type: value })}
              />
            </div>
          </div>

          <div className="rounded-xl bg-muted/50 px-3.5 py-3 text-sm ring-1 ring-foreground/5">
            <p className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Original record
            </p>
            {original ? (
              <p className="mt-1 tabular-nums">
                {formatTime(original.check_in_at)} –{" "}
                {formatTime(original.check_out_at)}
                {original.check_in_at && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {formatDuration(original.worked_minutes ?? 0)} worked
                  </span>
                )}
              </p>
            ) : (
              <p className="mt-1 text-muted-foreground">
                No attendance record for this date.
              </p>
            )}
          </div>

          {form.type === "OVERTIME" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="adjustment-from">Overtime from</Label>
                <Input
                  id="adjustment-from"
                  type="datetime-local"
                  required
                  value={form.requestedFrom}
                  onChange={(event) =>
                    setForm({ ...form, requestedFrom: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="adjustment-to">Overtime to</Label>
                <Input
                  id="adjustment-to"
                  type="datetime-local"
                  required
                  value={form.requestedTo}
                  onChange={(event) =>
                    setForm({ ...form, requestedTo: event.target.value })
                  }
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="adjustment-reason">Reason</Label>
            <Textarea
              id="adjustment-reason"
              required
              maxLength={2000}
              value={form.reason}
              onChange={(event) =>
                setForm({ ...form, reason: event.target.value })
              }
              placeholder="Explain what needs correcting"
            />
          </div>

          <DialogFooter>
            <DialogClose
              render={<Button variant="outline" disabled={saving} />}
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={saving}>
              {saving && <Spinner aria-hidden="true" />}
              {saving ? "Submitting..." : "Submit request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
