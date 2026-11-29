"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import {
  ApiError,
  api,
  getPaginationTotal,
  type ApiResponse,
} from "@/lib/api";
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
  Input,
  Label,
  SelectMenu,
  Skeleton,
  Spinner,
  Textarea,
} from "@/components/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateKey, formatTime, toDateKey } from "@/lib/attendance";
import { showError, showSuccess } from "@/lib/toast";
import { Pager } from "./pager";
import type { AttendanceLog, AttendanceSummaryRow, EmployeeOption } from "./types";

const pageSize = 10;

type LogsTabProps = {
  canCorrect: boolean;
  canFilterEmployee: boolean;
  employees: EmployeeOption[];
  employeesLoading: boolean;
};

function fullName(person?: { first_name?: string; last_name?: string } | null) {
  return (
    [person?.first_name, person?.last_name].filter(Boolean).join(" ") || "—"
  );
}

function toLocalInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function LogsTab({
  canCorrect,
  canFilterEmployee,
  employees,
  employeesLoading,
}: LogsTabProps) {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(() => toDateKey(new Date()).slice(0, 7));
  const [employee, setEmployee] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AttendanceLog | null>(null);
  const [form, setForm] = useState({ checkIn: "", checkOut: "", reason: "" });
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");

  const logsQuery = useQuery({
    queryKey: ["attendance", "logs", period, employee, status, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        period,
        page: String(page),
        per_page: String(pageSize),
      });
      if (employee !== "all") params.set("employee_id", employee);
      if (status !== "all") params.set("status", status);
      const response = await api.get<ApiResponse<AttendanceLog[]>>(
        `/attendance/logs?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return {
        logs: rows.map((row) => ({ ...row, id: String(row.id) })),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  // Which employees have a frozen period: their logs cannot be corrected.
  const closedQuery = useQuery({
    queryKey: ["attendance", "closed-employees", period],
    queryFn: async () => {
      const response = await api.get<ApiResponse<AttendanceSummaryRow[]>>(
        `/attendance/summaries?period=${encodeURIComponent(period)}&per_page=100&page=1`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return rows
        .filter((row) => row.status === "CLOSED")
        .map((row) => String(row.employee_id));
    },
  });

  const logs = logsQuery.data?.logs ?? [];
  const total = logsQuery.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pageCount);
  const closedEmployeeIds = new Set(closedQuery.data ?? []);
  const error = logsQuery.error
    ? logsQuery.error instanceof ApiError
      ? logsQuery.error.message
      : "Unable to load attendance logs."
    : "";

  const employeeOptions = [
    { value: "all", label: "All employees" },
    ...employees.map((item) => ({
      value: item.id,
      label: `${item.employee_code} · ${item.first_name} ${item.last_name}`,
    })),
  ];

  function openCorrection(log: AttendanceLog) {
    if (!canCorrect) return;
    setTarget(log);
    setForm({
      checkIn: toLocalInput(log.check_in_at),
      checkOut: toLocalInput(log.check_out_at),
      reason: "",
    });
    setActionError("");
  }

  async function saveCorrection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || saving) return;
    setActionError("");
    if (!form.reason.trim()) {
      setActionError("A reason is required for every correction.");
      return;
    }

    setSaving(true);
    try {
      await api.patch(
        `/attendance/logs/${encodeURIComponent(target.id)}/correct`,
        {
          check_in_at: form.checkIn
            ? new Date(form.checkIn).toISOString()
            : undefined,
          check_out_at: form.checkOut
            ? new Date(form.checkOut).toISOString()
            : null,
          reason: form.reason.trim(),
        },
      );
      setTarget(null);
      showSuccess("Attendance log corrected");
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to correct attendance log.";
      setActionError(message);
      showError("Unable to correct attendance log", message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="gap-4">
        <div>
          <CardTitle>Attendance logs</CardTitle>
          <CardDescription>
            Corrections are rejected once the period is closed; use an
            adjustment instead.
          </CardDescription>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="logs-period">Period</Label>
            <Input
              id="logs-period"
              type="month"
              value={period}
              onChange={(event) => {
                if (event.target.value) {
                  setPeriod(event.target.value);
                  setPage(1);
                }
              }}
            />
          </div>
          {canFilterEmployee && (
            <div className="space-y-2">
              <Label>Employee</Label>
              <SelectMenu
                ariaLabel="Filter logs by employee"
                value={employee}
                options={employeeOptions}
                onChange={(value) => {
                  setEmployee(value);
                  setPage(1);
                }}
                disabled={employeesLoading}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label>Status</Label>
            <SelectMenu
              ariaLabel="Filter logs by status"
              value={status}
              options={[
                { value: "all", label: "All logs" },
                { value: "INCOMPLETE", label: "Open check-in only" },
              ]}
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {error && (
          <p
            role="alert"
            className="mx-4 mb-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {logsQuery.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : logs.length ? (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Date</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Check in</TableHead>
                    <TableHead>Check out</TableHead>
                    <TableHead>Shift</TableHead>
                    <TableHead>Source</TableHead>
                    {canCorrect && (
                      <TableHead className="w-24 text-right">Actions</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => {
                    const closed = closedEmployeeIds.has(
                      String(log.employee?.id ?? ""),
                    );
                    return (
                      <TableRow key={log.id}>
                        <TableCell className="whitespace-nowrap font-medium">
                          {formatDateKey(log.attendance_date, {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                          })}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">{fullName(log.employee)}</p>
                          <p className="text-xs text-muted-foreground">
                            {log.employee?.employee_code}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {formatTime(log.check_in_at)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {formatTime(log.check_out_at)}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {log.shift?.name || "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {log.source}
                        </TableCell>
                        {canCorrect && (
                          <TableCell>
                            <div className="flex justify-end">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title={
                                  closed
                                    ? "Period is closed; use an adjustment"
                                    : "Correct log"
                                }
                                aria-label={`Correct log for ${log.attendance_date}`}
                                disabled={closed}
                                onClick={() => openCorrection(log)}
                              >
                                <CalendarClock aria-hidden="true" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y divide-border/70 md:hidden">
              {logs.map((log) => {
                const closed = closedEmployeeIds.has(
                  String(log.employee?.id ?? ""),
                );
                return (
                  <li key={log.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {fullName(log.employee)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {log.employee?.employee_code}
                        </p>
                      </div>
                      <p className="shrink-0 text-xs text-muted-foreground">
                        {formatDateKey(log.attendance_date, {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                      <div>
                        <p className="text-muted-foreground">In</p>
                        <p className="mt-0.5 font-medium tabular-nums">
                          {formatTime(log.check_in_at)}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Out</p>
                        <p className="mt-0.5 font-medium tabular-nums">
                          {formatTime(log.check_out_at)}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Source</p>
                        <p className="mt-0.5 truncate font-medium">
                          {log.source}
                        </p>
                      </div>
                    </div>
                    {canCorrect && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={closed}
                        onClick={() => openCorrection(log)}
                      >
                        <CalendarClock aria-hidden="true" />
                        {closed ? "Period closed" : "Correct log"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>

            <Pager
              page={currentPage}
              pageCount={pageCount}
              total={total}
              shown={logs.length}
              noun="logs"
              pageSize={pageSize}
              onPage={setPage}
            />
          </>
        ) : (
          <p className="flex h-32 items-center justify-center px-4 text-center text-sm text-muted-foreground">
            No attendance logs found for these filters.
          </p>
        )}
      </CardContent>

      <Dialog
        open={Boolean(target)}
        onOpenChange={(open) => !saving && !open && setTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Correct attendance log</DialogTitle>
            <DialogDescription>
              {target
                ? `${fullName(target.employee)} · ${formatDateKey(target.attendance_date, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveCorrection} className="space-y-4">
            {actionError && (
              <p
                role="alert"
                className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {actionError}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="correct-in">Check in</Label>
                <Input
                  id="correct-in"
                  type="datetime-local"
                  value={form.checkIn}
                  onChange={(event) =>
                    setForm({ ...form, checkIn: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="correct-out">Check out</Label>
                <Input
                  id="correct-out"
                  type="datetime-local"
                  value={form.checkOut}
                  onChange={(event) =>
                    setForm({ ...form, checkOut: event.target.value })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Clear this field to remove the check-out.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="correct-reason">Reason</Label>
              <Textarea
                id="correct-reason"
                required
                maxLength={1000}
                value={form.reason}
                onChange={(event) =>
                  setForm({ ...form, reason: event.target.value })
                }
                placeholder="Why is this log being corrected?"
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
                {saving ? "Saving..." : "Save correction"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
