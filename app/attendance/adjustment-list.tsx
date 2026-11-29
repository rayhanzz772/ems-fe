"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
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
  Input,
  SelectMenu,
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
import { formatDateKey, formatTime } from "@/lib/attendance";
import { showError, showSuccess } from "@/lib/toast";
import { Pager } from "./pager";
import type { Adjustment, AdjustmentStatus } from "./types";
import { adjustmentTypeLabels } from "./types";

const pageSize = 10;

type AdjustmentListProps = {
  canDecide: boolean;
  currentUserId: string | undefined;
};

function fullName(person?: { first_name?: string; last_name?: string } | null) {
  return (
    [person?.first_name, person?.last_name].filter(Boolean).join(" ") || "—"
  );
}

function requestedWindow(adjustment: Adjustment) {
  if (adjustment.type !== "OVERTIME") return "—";
  const from = adjustment.requested_from
    ? formatTime(adjustment.requested_from)
    : "—";
  const to = adjustment.requested_to
    ? formatTime(adjustment.requested_to)
    : "—";
  return `${from} – ${to}`;
}

function AdjustmentBadge({ status }: { status: AdjustmentStatus }) {
  const styles: Record<AdjustmentStatus, string> = {
    PENDING: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    APPROVED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    REJECTED: "bg-destructive/10 text-destructive",
  };
  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${styles[status]}`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export function AdjustmentList({
  canDecide,
  currentUserId,
}: AdjustmentListProps) {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const query = useQuery({
    queryKey: ["attendance", "adjustments", period, status, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        per_page: String(pageSize),
      });
      if (period) params.set("period", period);
      if (status !== "all") params.set("status", status);
      const response = await api.get<ApiResponse<Adjustment[]>>(
        `/attendance/adjustments?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return {
        adjustments: rows.map((row) => ({ ...row, id: String(row.id) })),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  const adjustments = query.data?.adjustments ?? [];
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pageCount);
  const error = query.error
    ? query.error instanceof ApiError
      ? query.error.message
      : "Unable to load adjustments."
    : "";

  async function decide(
    adjustment: Adjustment,
    next: "APPROVED" | "REJECTED",
  ) {
    if (!canDecide || decidingId) return;
    setActionError("");
    setDecidingId(adjustment.id);
    try {
      await api.patch(
        `/attendance/adjustments/${encodeURIComponent(adjustment.id)}/decision`,
        { status: next },
      );
      showSuccess(next === "APPROVED" ? "Adjustment approved" : "Adjustment rejected");
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to decide adjustment.";
      setActionError(message);
      showError("Unable to decide adjustment", message);
    } finally {
      setDecidingId(null);
    }
  }

  function canDecideRow(adjustment: Adjustment) {
    return (
      canDecide &&
      adjustment.status === "PENDING" &&
      adjustment.requested_by !== currentUserId
    );
  }

  return (
    <Card>
      <CardHeader className="gap-4">
        <div>
          <CardTitle>Adjustment requests</CardTitle>
          <CardDescription>
            Approved adjustments recalculate the period even after it is closed,
            without reopening it.
          </CardDescription>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectMenu
            ariaLabel="Filter adjustments by status"
            value={status}
            options={[
              { value: "all", label: "All statuses" },
              { value: "PENDING", label: "Pending" },
              { value: "APPROVED", label: "Approved" },
              { value: "REJECTED", label: "Rejected" },
            ]}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          />
          <Input
            aria-label="Filter adjustments by period"
            type="month"
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value);
              setPage(1);
            }}
          />
          <Button
            variant="outline"
            onClick={() => {
              setPeriod("");
              setStatus("all");
              setPage(1);
            }}
          >
            Clear filters
          </Button>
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
        ) : adjustments.length ? (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Date</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Requested window</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-28 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {adjustments.map((adjustment) => (
                    <TableRow key={adjustment.id}>
                      <TableCell className="whitespace-nowrap font-medium">
                        {formatDateKey(adjustment.attendance_date, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">
                          {fullName(adjustment.employee)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {adjustment.employee?.employee_code}
                        </p>
                      </TableCell>
                      <TableCell>
                        {adjustmentTypeLabels[adjustment.type] ??
                          adjustment.type}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                        {requestedWindow(adjustment)}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground">
                        {adjustment.reason}
                      </TableCell>
                      <TableCell>
                        <AdjustmentBadge status={adjustment.status} />
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {canDecideRow(adjustment) && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="Approve adjustment"
                                aria-label="Approve adjustment"
                                disabled={decidingId === adjustment.id}
                                onClick={() => void decide(adjustment, "APPROVED")}
                              >
                                {decidingId === adjustment.id ? (
                                  <Spinner className="size-4" aria-hidden="true" />
                                ) : (
                                  <Check aria-hidden="true" />
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="Reject adjustment"
                                aria-label="Reject adjustment"
                                disabled={decidingId === adjustment.id}
                                onClick={() => void decide(adjustment, "REJECTED")}
                              >
                                <X aria-hidden="true" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y divide-border/70 md:hidden">
              {adjustments.map((adjustment) => (
                <li key={adjustment.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {fullName(adjustment.employee)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateKey(adjustment.attendance_date, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                    <AdjustmentBadge status={adjustment.status} />
                  </div>
                  <div className="space-y-1 text-sm">
                    <p className="font-medium">
                      {adjustmentTypeLabels[adjustment.type] ?? adjustment.type}
                    </p>
                    <p className="text-muted-foreground">{adjustment.reason}</p>
                    {adjustment.type === "OVERTIME" && (
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Window {requestedWindow(adjustment)}
                      </p>
                    )}
                  </div>
                  {canDecideRow(adjustment) && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="flex-1"
                        disabled={decidingId === adjustment.id}
                        onClick={() => void decide(adjustment, "APPROVED")}
                      >
                        <Check aria-hidden="true" /> Approve
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        disabled={decidingId === adjustment.id}
                        onClick={() => void decide(adjustment, "REJECTED")}
                      >
                        <X aria-hidden="true" /> Reject
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            <Pager
              page={currentPage}
              pageCount={pageCount}
              total={total}
              shown={adjustments.length}
              noun="adjustments"
              pageSize={pageSize}
              onPage={setPage}
            />
          </>
        ) : (
          <p className="flex h-32 items-center justify-center px-4 text-center text-sm text-muted-foreground">
            No adjustment requests found.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
