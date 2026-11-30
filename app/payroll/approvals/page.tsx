"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { AccessDenied } from "@/components/access-denied";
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
} from "@/components/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/payroll/confirm-dialog";
import {
  ErrorNote,
  Money,
  PageHeader,
  Paginator,
  StatusBadge,
  TableStateRow,
  Tabs,
} from "@/components/payroll/ui";
import { useAuth } from "@/hooks/use-auth";
import { showError, showSuccess } from "@/lib/toast";
import {
  ApiError,
  api,
  getPaginationTotal,
  type ApiResponse,
} from "@/lib/api";
import {
  employeeName,
  formatDateTime,
  formatPeriod,
  type PayrollItem,
  type PayrollRun,
} from "@/lib/payroll";

type ApprovalAction = "approve" | "reject" | "finalize";

const tabs = [
  { value: "PENDING_APPROVAL", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "FINALIZED", label: "Finalized" },
  { value: "PAID", label: "Paid" },
  { value: "REJECTED", label: "Rejected" },
];

const actionCopy: Record<
  ApprovalAction,
  { title: string; description: string; confirm: string; destructive?: boolean }
> = {
  approve: {
    title: "Approve this payroll run?",
    description:
      "Approval confirms the financial figures for this period. You cannot approve a run you created.",
    confirm: "Approve payroll",
  },
  reject: {
    title: "Reject this payroll run?",
    description:
      "The run returns for correction. A reason is required and stored in the approval history.",
    confirm: "Reject payroll",
    destructive: true,
  },
  finalize: {
    title: "Finalize this payroll run?",
    description:
      "Finalized payroll is immutable, payslips become available, and payment can be recorded. You cannot finalize a run you created.",
    confirm: "Finalize payroll",
  },
};

export default function PayrollApprovalsPage() {
  const { user, loading: authLoading, can } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("PENDING_APPROVAL");
  const [page, setPage] = useState(1);
  const [detailRunId, setDetailRunId] = useState("");
  const [pendingAction, setPendingAction] = useState<{
    run: PayrollRun;
    action: ApprovalAction;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const runsQuery = useQuery({
    queryKey: ["payroll", "approvals", tab, page],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollRun[]>>(
        `/payroll/runs?page=${page}&per_page=10&status=${tab}`,
      );
      return {
        rows: response.data,
        total: getPaginationTotal(response.metadata, response.data.length),
      };
    },
  });

  const detailQuery = useQuery({
    queryKey: ["payroll", "runs", "detail", detailRunId],
    enabled: Boolean(detailRunId),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollRun>>(
        `/payroll/runs/${detailRunId}/detail`,
      );
      return response.data;
    },
  });

  const itemsQuery = useQuery({
    queryKey: ["payroll", "runs", "items", detailRunId, 1],
    enabled: Boolean(detailRunId),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollItem[]>>(
        `/payroll/runs/${detailRunId}/items?page=1&per_page=10`,
      );
      return {
        rows: response.data,
        total: getPaginationTotal(response.metadata, response.data.length),
      };
    },
  });

  const actionMutation = useMutation({
    mutationFn: async ({
      run,
      action,
      reason,
    }: {
      run: PayrollRun;
      action: ApprovalAction;
      reason: string;
    }) => {
      if (action === "reject") {
        return api.patch<ApiResponse<{ run: PayrollRun }>>(
          `/payroll/runs/${run.id}/reject`,
          { reason },
        );
      }
      return api.patch<ApiResponse<{ run: PayrollRun }>>(
        `/payroll/runs/${run.id}/${action}`,
        {},
      );
    },
    onSuccess: () => {
      showSuccess("Approval decision recorded");
      setPendingAction(null);
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "Unable to record decision.";
      setPendingAction(null);
      setActionError(message);
      showError("Approval action failed", message);
    },
  });

  const rows = runsQuery.data?.rows ?? [];
  const total = runsQuery.data?.total ?? 0;
  const detailRun = detailQuery.data;
  const items = itemsQuery.data?.rows ?? [];

  if (authLoading) return null;
  if (!can("payroll.read")) return <AccessDenied />;

  const canApprove = can("payroll.run.approve");
  const canFinalize = can("payroll.run.finalize");

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll controls"
        title="Payroll approvals"
        description="Review submitted payroll before it becomes payable. Segregation of duties is enforced by the backend: creators cannot approve or finalize their own run."
      />

      <Tabs
        value={tab}
        onChange={(value) => {
          setTab(value);
          setPage(1);
        }}
        options={tabs}
      />

      {actionError && <ErrorNote>{actionError}</ErrorNote>}

      <Card>
        <CardHeader className="border-b">
          <CardTitle>{tabs.find((item) => item.value === tab)?.label} runs</CardTitle>
          <CardDescription>
            Open a run to inspect employee-level figures and the approval trail before
            deciding.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Period</TableHead>
                <TableHead>Submitted by</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="text-right">Employees</TableHead>
                <TableHead className="text-right">Gross</TableHead>
                <TableHead className="text-right">Deductions</TableHead>
                <TableHead className="text-right">Net</TableHead>
                <TableHead className="pr-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableStateRow
                colSpan={8}
                loading={runsQuery.isLoading}
                error={runsQuery.error?.message}
                empty={!rows.length}
                emptyDescription={
                  tab === "PENDING_APPROVAL"
                    ? "No payroll is waiting for approval."
                    : "No runs in this approval stage."
                }
              />
              {rows.map((run) => {
                const ownRun = run.created_by === user?.id;
                return (
                  <TableRow key={run.id}>
                    <TableCell className="pl-4">
                      <div className="font-medium">{run.period?.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatPeriod(run.period)}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {run.creator?.email ?? "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(run.submitted_at)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {run.item_count}
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={run.total_gross} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={run.total_deduction} />
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      <Money value={run.total_net} />
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailRunId(run.id)}
                        >
                          Review
                        </Button>
                        {run.status === "PENDING_APPROVAL" && canApprove && !ownRun && (
                          <>
                            <Button
                              size="sm"
                              onClick={() =>
                                setPendingAction({ run, action: "approve" })
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive"
                              onClick={() =>
                                setPendingAction({ run, action: "reject" })
                              }
                            >
                              Reject
                            </Button>
                          </>
                        )}
                        {run.status === "PENDING_APPROVAL" && ownRun && (
                          <span className="self-center text-xs text-muted-foreground">
                            Awaiting another approver
                          </span>
                        )}
                        {run.status === "APPROVED" && canFinalize && !ownRun && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPendingAction({ run, action: "finalize" })
                            }
                          >
                            Finalize
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <div className="px-4">
            <Paginator
              page={page}
              perPage={10}
              total={total}
              onPageChange={setPage}
            />
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(detailRunId)}
        onOpenChange={(open) => !open && setDetailRunId("")}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Payroll approval review</DialogTitle>
            <DialogDescription>
              {detailRun
                ? `${detailRun.period?.name ?? "Payroll"} · ${detailRun.item_count} employees`
                : "Loading run…"}
            </DialogDescription>
          </DialogHeader>
          {detailQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading payroll review…</p>
          ) : detailQuery.error ? (
            <ErrorNote>{detailQuery.error.message}</ErrorNote>
          ) : detailRun ? (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-muted-foreground uppercase">Status</p>
                  <StatusBadge status={detailRun.status} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase">Gross</p>
                  <Money value={detailRun.total_gross} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase">Deductions</p>
                  <Money value={detailRun.total_deduction} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase">Net</p>
                  <Money value={detailRun.total_net} className="font-medium" />
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead className="text-right">Gross</TableHead>
                      <TableHead className="text-right">Deductions</TableHead>
                      <TableHead className="text-right">Tax</TableHead>
                      <TableHead className="text-right">BPJS</TableHead>
                      <TableHead className="text-right">Net</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableStateRow
                      colSpan={6}
                      loading={itemsQuery.isLoading}
                      error={itemsQuery.error?.message}
                      empty={!items.length}
                      emptyDescription="No employee rows in this run."
                    />
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="font-medium">
                            {employeeName(item.employee)}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {item.employee?.employee_code}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Money value={item.gross} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Money value={item.total_deduction} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Money value={item.total_tax} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Money value={item.total_bpjs} />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          <Money value={item.net_pay} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {itemsQuery.data && itemsQuery.data.total > items.length && (
                <p className="text-xs text-muted-foreground">
                  Showing the first {items.length} of {itemsQuery.data.total} employee
                  rows. Review the rest from Payroll Processing.
                </p>
              )}

              <div className="rounded-lg border">
                <div className="border-b bg-muted/30 px-3 py-2 text-xs font-medium tracking-wide uppercase">
                  Approval history
                </div>
                {detailRun.approvals?.length ? (
                  <div className="divide-y">
                    {detailRun.approvals.map((approval) => (
                      <div
                        key={approval.id}
                        className="flex flex-wrap items-start justify-between gap-2 px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium">{approval.action}</p>
                          <p className="text-xs text-muted-foreground">
                            {approval.actor?.email ?? approval.actor_user_id} ·{" "}
                            {formatDateTime(approval.created_at)}
                          </p>
                          {approval.note && (
                            <p className="mt-1 text-xs">{approval.note}</p>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {approval.from_status ?? "—"} → {approval.to_status ?? "—"}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="px-3 py-4 text-sm text-muted-foreground">
                    No approval events recorded yet.
                  </p>
                )}
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
            {detailRun?.status === "PENDING_APPROVAL" &&
              canApprove &&
              detailRun.created_by !== user?.id && (
                <>
                  <Button
                    variant="destructive"
                    onClick={() =>
                      setPendingAction({ run: detailRun, action: "reject" })
                    }
                  >
                    Reject
                  </Button>
                  <Button
                    onClick={() =>
                      setPendingAction({ run: detailRun, action: "approve" })
                    }
                  >
                    Approve
                  </Button>
                </>
              )}
            {detailRun?.status === "APPROVED" &&
              canFinalize &&
              detailRun.created_by !== user?.id && (
                <Button
                  onClick={() =>
                    setPendingAction({ run: detailRun, action: "finalize" })
                  }
                >
                  Finalize
                </Button>
              )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => !open && setPendingAction(null)}
        title={pendingAction ? actionCopy[pendingAction.action].title : ""}
        description={
          pendingAction ? actionCopy[pendingAction.action].description : undefined
        }
        confirmLabel={pendingAction ? actionCopy[pendingAction.action].confirm : "Confirm"}
        variant={
          pendingAction?.action === "reject" ? "destructive" : "default"
        }
        requireReason={pendingAction?.action === "reject"}
        reasonLabel="Rejection reason"
        pending={actionMutation.isPending}
        onConfirm={(reason) => {
          if (!pendingAction) return;
          actionMutation.mutate({ ...pendingAction, reason });
        }}
      >
        {pendingAction && (
          <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-4">
            <div className="col-span-2">
              <p className="text-xs text-muted-foreground uppercase">Period</p>
              <p className="font-medium">{pendingAction.run.period?.name ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase">Employees</p>
              <p className="font-medium">{pendingAction.run.item_count}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase">Net</p>
              <Money value={pendingAction.run.total_net} className="font-medium" />
            </div>
            <div className="col-span-2">
              <p className="text-xs text-muted-foreground uppercase">Created by</p>
              <p className="text-xs">
                {pendingAction.run.creator?.email ?? pendingAction.run.created_by}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-xs text-muted-foreground uppercase">Submitted</p>
              <p className="text-xs">
                {formatDateTime(pendingAction.run.submitted_at)}
              </p>
            </div>
          </div>
        )}
      </ConfirmDialog>
    </main>
  );
}
