"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";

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
import { ConfirmDialog } from "@/components/payroll/confirm-dialog";
import {
  ErrorNote,
  Money,
  Paginator,
  StatusBadge,
  TableStateRow,
} from "@/components/payroll/ui";
import { showError, showSuccess } from "@/lib/toast";
import {
  ApiError,
  api,
  getPaginationTotal,
  type ApiResponse,
} from "@/lib/api";
import {
  employeeName,
  listParams,
  statusLabel,
  type PayPeriod,
  type PayrollEmployee,
  type VariablePay,
} from "@/lib/payroll";

type EmployeeListData =
  | PayrollEmployee[]
  | { items?: PayrollEmployee[]; employees?: PayrollEmployee[] };

const variableTypes: Array<{ value: VariablePay["type"]; label: string }> = [
  { value: "BONUS", label: "Bonus" },
  { value: "COMMISSION", label: "Commission" },
  { value: "REIMBURSEMENT", label: "Reimbursement" },
  { value: "ALLOWANCE_ADHOC", label: "Ad-hoc allowance" },
  { value: "PENALTY", label: "Penalty" },
  { value: "OTHER_EARNING", label: "Other earning" },
  { value: "OTHER_DEDUCTION", label: "Other deduction" },
];

export function VariablePayPanel({
  periods,
  periodId,
  canManage,
  canApprove,
  canReadEmployees,
}: {
  periods: PayPeriod[];
  periodId: string;
  canManage: boolean;
  canApprove: boolean;
  canReadEmployees: boolean;
}) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    employee_id: "",
    period_id: periodId,
    type: "BONUS" as VariablePay["type"],
    amount: "",
    quantity: "",
    note: "",
    component_id: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [decision, setDecision] = useState<{
    entry: VariablePay;
    status: "APPROVED" | "REJECTED";
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const entriesQuery = useQuery({
    queryKey: ["payroll", "variable-pay", page, statusFilter, periodId],
    queryFn: async () => {
      const response = await api.get<ApiResponse<VariablePay[]>>(
        `/payroll/variable-pay?${listParams({
          page,
          per_page: 10,
          status: statusFilter === "ALL" ? undefined : statusFilter,
          period_id: periodId || undefined,
        })}`,
      );
      return {
        rows: response.data,
        total: getPaginationTotal(response.metadata, response.data.length),
      };
    },
  });

  const employeesQuery = useQuery({
    queryKey: ["payroll", "employees", "options"],
    enabled: canReadEmployees,
    queryFn: async () => {
      const response = await api.get<ApiResponse<EmployeeListData>>(
        `/employees?${listParams({
          page: 1,
          per_page: 100,
          status: true,
          sort_by: "first_name",
          sort_order: "ASC",
        })}`,
      );
      const data = response.data;
      return Array.isArray(data) ? data : (data.items ?? data.employees ?? []);
    },
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post<ApiResponse<VariablePay>>("/payroll/variable-pay/create", {
        employee_id: form.employee_id,
        period_id: form.period_id,
        type: form.type,
        amount: Number(form.amount),
        quantity: form.quantity.trim() === "" ? null : Number(form.quantity),
        note: form.note.trim() || null,
        component_id: form.component_id.trim() || null,
      }),
    onSuccess: () => {
      showSuccess("Variable pay recorded");
      setOpen(false);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll", "variable-pay"] });
    },
    onError: (error) => {
      setFormError(
        error instanceof ApiError ? error.message : "Unable to record variable pay.",
      );
    },
  });

  const decisionMutation = useMutation({
    mutationFn: async (reason: string) => {
      if (!decision) throw new Error("No variable pay selected.");
      return api.patch<ApiResponse<VariablePay>>(
        `/payroll/variable-pay/${decision.entry.id}/decision`,
        { status: decision.status, note: reason || null },
      );
    },
    onSuccess: () => {
      showSuccess("Variable pay decision recorded");
      setDecision(null);
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll", "variable-pay"] });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "Unable to record decision.";
      setDecision(null);
      setActionError(message);
      showError("Decision failed", message);
    },
  });

  const rows = entriesQuery.data?.rows ?? [];
  const total = entriesQuery.data?.total ?? 0;
  const employees = employeesQuery.data ?? [];

  const openCreate = () => {
    setForm({
      employee_id: "",
      period_id: periodId,
      type: "BONUS",
      amount: "",
      quantity: "",
      note: "",
      component_id: "",
    });
    setFormError(null);
    setOpen(true);
  };

  const submit = () => {
    if (!form.employee_id || !form.period_id) {
      setFormError("Employee and payroll period are required.");
      return;
    }
    if (!form.amount.trim() || Number(form.amount) < 0) {
      setFormError("Amount must be zero or greater.");
      return;
    }
    setFormError(null);
    createMutation.mutate();
  };

  return (
    <Card>
      <CardHeader className="gap-4 border-b">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Variable pay</CardTitle>
            <CardDescription>
              One-off bonuses, commissions and deductions. Entries must be approved and
              are each absorbed by at most one payroll run.
            </CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <SelectMenu
              value={statusFilter}
              onChange={(value) => {
                setStatusFilter(value);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "All statuses" },
                { value: "APPROVED", label: "Approved" },
                { value: "PENDING", label: "Pending" },
                { value: "REJECTED", label: "Rejected" },
                { value: "INCLUDED", label: "Included" },
              ]}
              className="sm:w-40"
              ariaLabel="Filter variable pay status"
            />
            {canManage && (
              <Button size="sm" onClick={openCreate}>
                <PlusIcon /> Add entry
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-0">
        {actionError && (
          <div className="px-4">
            <ErrorNote>{actionError}</ErrorNote>
          </div>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Employee</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Note</TableHead>
              <TableHead className="pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableStateRow
              colSpan={6}
              loading={entriesQuery.isLoading}
              error={entriesQuery.error?.message}
              empty={!rows.length}
              emptyDescription="No variable pay matches the current filters."
              action={
                canManage ? (
                  <Button size="sm" onClick={openCreate}>
                    <PlusIcon /> Add entry
                  </Button>
                ) : undefined
              }
            />
            {rows.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="pl-4">
                  <div className="font-medium">{employeeName(entry.employee)}</div>
                  <div className="text-xs text-muted-foreground">
                    {entry.employee?.employee_code ?? entry.employee_id}
                  </div>
                </TableCell>
                <TableCell className="text-xs">{statusLabel(entry.type)}</TableCell>
                <TableCell className="text-right">
                  <Money value={entry.amount} />
                </TableCell>
                <TableCell>
                  <StatusBadge status={entry.status} />
                </TableCell>
                <TableCell className="max-w-[240px] truncate text-xs text-muted-foreground">
                  {entry.note ?? "—"}
                </TableCell>
                <TableCell className="pr-4 text-right">
                  {canApprove && entry.status === "PENDING" && (
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDecision({ entry, status: "APPROVED" })}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        onClick={() => setDecision({ entry, status: "REJECTED" })}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record variable pay</DialogTitle>
            <DialogDescription>
              The backend stores this as approved variable pay. It is not official payroll
              until a run includes it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Employee</Label>
              {canReadEmployees && employees.length ? (
                <SelectMenu
                  value={form.employee_id}
                  onChange={(value) =>
                    setForm((current) => ({ ...current, employee_id: value }))
                  }
                  options={[
                    { value: "", label: "Select employee" },
                    ...employees.map((employee) => ({
                      value: employee.id,
                      label: `${employeeName(employee)} · ${employee.employee_code}`,
                    })),
                  ]}
                  ariaLabel="Employee"
                />
              ) : (
                <Input
                  value={form.employee_id}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      employee_id: event.target.value,
                    }))
                  }
                  placeholder="Employee ID"
                  className="font-mono"
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Period</Label>
              <SelectMenu
                value={form.period_id}
                onChange={(value) =>
                  setForm((current) => ({ ...current, period_id: value }))
                }
                options={periods.map((period) => ({
                  value: period.id,
                  label: period.name,
                }))}
                ariaLabel="Payroll period"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <SelectMenu
                value={form.type}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    type: value as VariablePay["type"],
                  }))
                }
                options={variableTypes}
                ariaLabel="Variable pay type"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="variable-amount">Amount</Label>
              <Input
                id="variable-amount"
                type="number"
                min="0"
                step="0.01"
                value={form.amount}
                onChange={(event) =>
                  setForm((current) => ({ ...current, amount: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="variable-quantity">Quantity</Label>
              <Input
                id="variable-quantity"
                type="number"
                min="0"
                step="0.01"
                value={form.quantity}
                onChange={(event) =>
                  setForm((current) => ({ ...current, quantity: event.target.value }))
                }
                placeholder="Optional"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="variable-note">Note</Label>
              <Textarea
                id="variable-note"
                value={form.note}
                onChange={(event) =>
                  setForm((current) => ({ ...current, note: event.target.value }))
                }
                rows={2}
              />
            </div>
          </div>
          {formError && <ErrorNote>{formError}</ErrorNote>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button onClick={submit} disabled={createMutation.isPending}>
              {createMutation.isPending ? "Saving…" : "Record entry"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(decision)}
        onOpenChange={(next) => {
          if (!next) setDecision(null);
        }}
        title={decision?.status === "APPROVED" ? "Approve variable pay?" : "Reject variable pay?"}
        description={
          decision
            ? `${employeeName(decision.entry.employee)} · ${statusLabel(decision.entry.type)} · ${decision.entry.amount}`
            : undefined
        }
        confirmLabel={decision?.status === "APPROVED" ? "Approve" : "Reject"}
        variant={decision?.status === "REJECTED" ? "destructive" : "default"}
        requireReason={decision?.status === "REJECTED"}
        reasonLabel="Rejection reason"
        pending={decisionMutation.isPending}
        onConfirm={(reason) => {
          if (!decision) return;
          decisionMutation.mutate(reason);
        }}
      >
        {decision?.status === "REJECTED" && (
          <p className="text-xs text-muted-foreground">
            The reason is required by the backend and stored in the audit trail.
          </p>
        )}
      </ConfirmDialog>
    </Card>
  );
}
