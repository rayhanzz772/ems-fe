"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, RotateCw } from "lucide-react";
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
  Skeleton,
  Spinner,
} from "@/components/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AttendanceDay } from "@/lib/attendance";
import {
  formatDateKey,
  formatDecimal,
  statusMeta,
  toDateKey,
} from "@/lib/attendance";
import { showError, showSuccess } from "@/lib/toast";
import { Pager } from "./pager";
import type { AttendanceSummaryRow, SummaryDetail } from "./types";

const pageSize = 10;

type SummariesTabProps = {
  canClose: boolean;
  canExport: boolean;
};

function fullName(person?: { first_name?: string; last_name?: string } | null) {
  return (
    [person?.first_name, person?.last_name].filter(Boolean).join(" ") || "—"
  );
}

function StatusBadge({ day }: { day: AttendanceDay }) {
  const meta = statusMeta[day.status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.className}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function SummariesTab({ canClose, canExport }: SummariesTabProps) {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(() => toDateKey(new Date()).slice(0, 7));
  const [page, setPage] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [closeTarget, setCloseTarget] = useState<AttendanceSummaryRow | null>(
    null,
  );
  const [closing, setClosing] = useState(false);
  const [detail, setDetail] = useState<SummaryDetail | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const query = useQuery({
    queryKey: ["attendance", "summaries", period, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        period,
        page: String(page),
        per_page: String(pageSize),
      });
      const response = await api.get<ApiResponse<AttendanceSummaryRow[]>>(
        `/attendance/summaries?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return {
        summaries: rows.map((row) => ({ ...row, id: String(row.id) })),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  const summaries = query.data?.summaries ?? [];
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pageCount);
  const error = query.error
    ? query.error instanceof ApiError
      ? query.error.message
      : "Unable to load summaries."
    : "";

  async function generate() {
    if (generating || !canClose) return;
    setActionError("");
    setGenerating(true);
    try {
      const response = await api.post<
        ApiResponse<{ generated: number; skipped: unknown[] }>
      >("/attendance/summaries/generate", { period });
      const skipped = response.data?.skipped?.length ?? 0;
      showSuccess(
        `Generated ${response.data?.generated ?? 0} summaries` +
          (skipped ? `; ${skipped} closed periods skipped` : ""),
      );
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to generate summaries.";
      setActionError(message);
      showError("Unable to generate summaries", message);
    } finally {
      setGenerating(false);
    }
  }

  async function exportCsv() {
    if (exporting || !canExport) return;
    setActionError("");
    setExporting(true);
    try {
      // CSV is not wrapped in the JSON envelope, so it bypasses `api`.
      const response = await fetch(
        `/api/backend/attendance/reports/summary-export?period=${encodeURIComponent(period)}`,
        { credentials: "include" },
      );
      if (!response.ok) {
        throw new ApiError(
          `Export failed with status ${response.status}.`,
          response.status,
        );
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-${period}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showSuccess("Attendance summary exported");
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to export attendance summary.";
      setActionError(message);
      showError("Unable to export attendance summary", message);
    } finally {
      setExporting(false);
    }
  }

  async function closeSummary(summary: AttendanceSummaryRow) {
    if (!canClose || closing) return;
    setActionError("");
    setClosing(true);
    try {
      await api.patch(
        `/attendance/summaries/${encodeURIComponent(summary.id)}/close`,
        {},
      );
      setCloseTarget(null);
      showSuccess(`Period ${summary.period} closed`);
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to close summary.";
      setActionError(message);
      showError("Unable to close summary", message);
    } finally {
      setClosing(false);
    }
  }

  async function openDetail(summary: AttendanceSummaryRow) {
    if (detailLoadingId) return;
    setDetailLoadingId(summary.id);
    setActionError("");
    try {
      const response = await api.get<ApiResponse<SummaryDetail>>(
        `/attendance/summaries/${encodeURIComponent(summary.id)}/detail`,
      );
      setDetail(response.data);
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to load summary details.";
      setActionError(message);
      showError("Unable to load summary details", message);
    } finally {
      setDetailLoadingId(null);
    }
  }

  const detailRows = detail
    ? ([
        [
          "Work days",
          detail.summary.work_days,
          detail.calculated.work_days,
        ],
        [
          "Present",
          detail.summary.present_days,
          detail.calculated.present_days,
        ],
        ["Late", detail.summary.late_count, detail.calculated.late_count],
        ["Absent", detail.summary.absent_days, detail.calculated.absent_days],
        ["Leave", detail.summary.leave_days, detail.calculated.leave_days],
        [
          "Overtime (h)",
          formatDecimal(detail.summary.overtime_hours),
          formatDecimal(detail.calculated.overtime_hours),
        ],
        [
          "Holiday work (h)",
          formatDecimal(detail.summary.holiday_worked_hours),
          formatDecimal(detail.calculated.holiday_worked_hours),
        ],
      ] satisfies [string, number | string, number | string][])
    : [];

  return (
    <Card>
      <CardHeader className="gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Monthly summaries</CardTitle>
            <CardDescription>
              Closing a period freezes its numbers. Reopening is not possible;
              corrections must go through an adjustment.
            </CardDescription>
          </div>
          {(canExport || canClose) && (
            <div className="flex shrink-0 flex-wrap gap-2">
              {canExport && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exporting}
                  onClick={() => void exportCsv()}
                >
                  {exporting ? (
                    <Spinner aria-hidden="true" />
                  ) : (
                    <Download aria-hidden="true" />
                  )}
                  Export CSV
                </Button>
              )}
              {canClose && (
                <Button
                  size="sm"
                  disabled={generating}
                  onClick={() => void generate()}
                >
                  {generating ? (
                    <Spinner aria-hidden="true" />
                  ) : (
                    <RotateCw aria-hidden="true" />
                  )}
                  Generate
                </Button>
              )}
            </div>
          )}
        </div>
        <div className="space-y-2 sm:w-56">
          <Label htmlFor="summary-period">Period</Label>
          <Input
            id="summary-period"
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
        {actionError && (
          <p
            role="alert"
            className="mx-4 mb-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {actionError}
          </p>
        )}

        {query.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : summaries.length ? (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Employee</TableHead>
                    <TableHead>Work days</TableHead>
                    <TableHead>Present</TableHead>
                    <TableHead>Late</TableHead>
                    <TableHead>Absent</TableHead>
                    <TableHead>Leave</TableHead>
                    <TableHead>Overtime (h)</TableHead>
                    <TableHead>Holiday work (h)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-24 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summaries.map((summary) => (
                    <TableRow key={summary.id}>
                      <TableCell>
                        <p className="font-medium">
                          {fullName(summary.employee)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {summary.employee?.employee_code}
                        </p>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {summary.work_days}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {summary.present_days}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {summary.late_count}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {summary.absent_days}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {summary.leave_days}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatDecimal(summary.overtime_hours)}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatDecimal(summary.holiday_worked_hours)}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            summary.status === "CLOSED"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {summary.status === "CLOSED" ? "Closed" : "Open"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="View summary"
                            aria-label="View summary"
                            disabled={detailLoadingId === summary.id}
                            onClick={() => void openDetail(summary)}
                          >
                            {detailLoadingId === summary.id ? (
                              <Spinner className="size-4" aria-hidden="true" />
                            ) : (
                              <Eye aria-hidden="true" />
                            )}
                          </Button>
                          {canClose && summary.status === "OPEN" && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                setActionError("");
                                setCloseTarget(summary);
                              }}
                            >
                              Close
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y divide-border/70 md:hidden">
              {summaries.map((summary) => (
                <li key={summary.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {fullName(summary.employee)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {summary.employee?.employee_code}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        summary.status === "CLOSED"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {summary.status === "CLOSED" ? "Closed" : "Open"}
                    </span>
                  </div>
                  <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                    {[
                      ["Work", summary.work_days],
                      ["Present", summary.present_days],
                      ["Late", summary.late_count],
                      ["Absent", summary.absent_days],
                      ["Leave", summary.leave_days],
                      ["Overtime", `${formatDecimal(summary.overtime_hours)}h`],
                    ].map(([label, value]) => (
                      <div key={String(label)}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="mt-0.5 font-medium tabular-nums">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      disabled={detailLoadingId === summary.id}
                      onClick={() => void openDetail(summary)}
                    >
                      <Eye aria-hidden="true" /> Details
                    </Button>
                    {canClose && summary.status === "OPEN" && (
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          setActionError("");
                          setCloseTarget(summary);
                        }}
                      >
                        Close period
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <Pager
              page={currentPage}
              pageCount={pageCount}
              total={total}
              shown={summaries.length}
              noun="summaries"
              pageSize={pageSize}
              onPage={setPage}
            />
          </>
        ) : (
          <p className="flex h-32 items-center justify-center px-4 text-center text-sm text-muted-foreground">
            No summaries for this period. Generate them first.
          </p>
        )}
      </CardContent>

      <Dialog
        open={Boolean(closeTarget)}
        onOpenChange={(open) => !closing && !open && setCloseTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close period {closeTarget?.period}?</DialogTitle>
            <DialogDescription>
              The summary for{" "}
              {closeTarget ? fullName(closeTarget.employee) : ""} will be
              recalculated once and frozen. Logs, check-ins and leave
              cancellations touching this period will be rejected afterwards.
              Only an approved adjustment can change it.
            </DialogDescription>
          </DialogHeader>
          {actionError && (
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {actionError}
            </p>
          )}
          <DialogFooter>
            <DialogClose
              render={<Button variant="outline" disabled={closing} />}
            >
              Cancel
            </DialogClose>
            <Button
              variant="destructive"
              disabled={closing}
              onClick={() => closeTarget && void closeSummary(closeTarget)}
            >
              {closing && <Spinner aria-hidden="true" />}
              {closing ? "Closing..." : "Close period"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open) => !open && setDetail(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Summary · {detail ? fullName(detail.summary.employee) : ""}
            </DialogTitle>
            <DialogDescription>
              {detail?.summary.period}. Stored values are frozen; calculated
              values reflect the latest logs and adjustments.
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                {detailRows.map(([label, stored, calculated]) => (
                  <div
                    key={label}
                    className="rounded-xl bg-muted/40 p-2.5 ring-1 ring-foreground/5"
                  >
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="font-medium tabular-nums">{stored}</p>
                    {String(stored) !== String(calculated) && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        now {calculated}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <div className="max-h-80 overflow-auto rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Worked</TableHead>
                      <TableHead>Late</TableHead>
                      <TableHead>Overtime</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.days.map((day) => (
                      <TableRow key={day.date}>
                        <TableCell className="whitespace-nowrap">
                          {formatDateKey(day.date, {
                            day: "numeric",
                            month: "short",
                          })}
                        </TableCell>
                        <TableCell>
                          <StatusBadge day={day} />
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {day.worked_minutes ?? 0} min
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {day.late_minutes || "—"}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {day.overtime_minutes || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
