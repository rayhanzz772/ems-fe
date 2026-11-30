"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  PlayIcon,
  RefreshCwIcon,
  SearchIcon,
} from "lucide-react";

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
  Input,
  Label,
  SelectMenu,
  Switch,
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
  EmptyState,
  ErrorNote,
  Kpi,
  Money,
  PageHeader,
  Paginator,
  StatusBadge,
  TableStateRow,
  Tabs,
} from "@/components/payroll/ui";
import {
  BankAccountBlock,
  BankAccountCell,
} from "@/components/payroll/bank-account";
import { useAuth } from "@/hooks/use-auth";
import { showError, showSuccess } from "@/lib/toast";
import { ApiError, api, getPaginationTotal, type ApiResponse } from "@/lib/api";
import {
  employeeName,
  formatCents,
  formatDate,
  formatPeriod,
  listParams,
  statusLabel,
  type PayPeriod,
  type PayrollEmployee,
  type PayrollItem,
  type PayrollRun,
  type PayrollRunStatus,
  type PreviewPayload,
  type PreviewResult,
} from "@/lib/payroll";
import { VariablePayPanel } from "./variable-pay";

type EmployeeListData =
  | PayrollEmployee[]
  | { items?: PayrollEmployee[]; employees?: PayrollEmployee[] };

type RunAction = "recalculate" | "submit" | "finalize" | "void" | "reopen";

type PendingAction = {
  run: PayrollRun;
  action: RunAction;
};

const runStatusOptions = [
  { value: "ALL", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "CALCULATED", label: "Calculated" },
  { value: "PENDING_APPROVAL", label: "Pending approval" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "FINALIZED", label: "Finalized" },
  { value: "PAID", label: "Paid" },
  { value: "VOIDED", label: "Voided" },
  { value: "REOPENED", label: "Reopened" },
];

const actionCopy: Record<
  RunAction,
  { title: string; description: string; confirm: string; destructive?: boolean }
> = {
  recalculate: {
    title: "Recalculate this run?",
    description:
      "Existing payroll rows are replaced with a fresh backend calculation. Only draft, calculated, rejected or reopened runs can be recalculated.",
    confirm: "Recalculate",
  },
  submit: {
    title: "Submit for approval?",
    description:
      "The run becomes read-only while an approver reviews it. The creator cannot approve their own submission.",
    confirm: "Submit for approval",
  },
  finalize: {
    title: "Finalize this payroll?",
    description:
      "Finalized payroll is immutable and payslips become visible. This cannot be undone without reopening the run.",
    confirm: "Finalize payroll",
  },
  void: {
    title: "Void this payroll run?",
    description:
      "The run is kept for audit but excluded from active payroll. A reason is required and variable pay entries are released.",
    confirm: "Void run",
    destructive: true,
  },
  reopen: {
    title: "Reopen this payroll run?",
    description:
      "Reopening moves an approved or finalized run back for correction. A reason is required and recalculation follows.",
    confirm: "Reopen run",
    destructive: true,
  },
};

const editableStatuses: PayrollRunStatus[] = [
  "DRAFT",
  "CALCULATED",
  "REJECTED",
  "REOPENED",
];

export default function PayrollProcessingPage() {
  const { user, loading: authLoading, can } = useAuth();
  const queryClient = useQueryClient();

  const [periodId, setPeriodId] = useState("");
  const [scopeType, setScopeType] = useState<"ALL" | "EMPLOYEE_LIST">("ALL");
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [tab, setTab] = useState("runs");
  const [runsPage, setRunsPage] = useState(1);
  const [runStatus, setRunStatus] = useState("ALL");
  const [selectedRunId, setSelectedRunId] = useState("");
  const [itemsPage, setItemsPage] = useState(1);
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [confirmGenerate, setConfirmGenerate] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );
  const [detailItemId, setDetailItemId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const canCreate = can("payroll.run.create");
  const canReadEmployees = can("employee.read");

  const periodsQuery = useQuery({
    queryKey: ["payroll", "periods", "options"],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayPeriod[]>>(
        "/payroll/periods?page=1&per_page=100",
      );
      return response.data;
    },
  });

  const periods = periodsQuery.data ?? [];
  const defaultPeriodId = useMemo(() => {
    const list = periodsQuery.data ?? [];
    const today = new Date().toISOString().slice(0, 10);
    const current = list.find(
      (period) => period.start_date <= today && period.end_date >= today,
    );
    return current?.id ?? list[0]?.id ?? "";
  }, [periodsQuery.data]);
  const activePeriodId = periodId || defaultPeriodId;

  const employeesQuery = useQuery({
    queryKey: ["payroll", "employees", "options"],
    enabled: !authLoading && canReadEmployees && canCreate,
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

  const runsQuery = useQuery({
    queryKey: ["payroll", "runs", runsPage, activePeriodId, runStatus],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollRun[]>>(
        `/payroll/runs?${listParams({
          page: runsPage,
          per_page: 10,
          period_id: activePeriodId || undefined,
          status: runStatus === "ALL" ? undefined : runStatus,
        })}`,
      );
      return {
        rows: response.data,
        total: getPaginationTotal(response.metadata, response.data.length),
      };
    },
  });

  const selectedRunQuery = useQuery({
    queryKey: ["payroll", "runs", "detail", selectedRunId],
    enabled: Boolean(selectedRunId),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollRun>>(
        `/payroll/runs/${selectedRunId}/detail`,
      );
      return response.data;
    },
  });

  const itemsQuery = useQuery({
    queryKey: ["payroll", "runs", "items", selectedRunId, itemsPage],
    enabled: Boolean(selectedRunId),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollItem[]>>(
        `/payroll/runs/${selectedRunId}/items?${listParams({
          page: itemsPage,
          per_page: 10,
        })}`,
      );
      return {
        rows: response.data,
        total: getPaginationTotal(response.metadata, response.data.length),
      };
    },
  });

  const detailQuery = useQuery({
    queryKey: ["payroll", "records", "detail", detailItemId],
    enabled: Boolean(detailItemId),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollItem>>(
        `/payroll/records/${detailItemId}/detail`,
      );
      return response.data;
    },
  });

  const selectedPeriod = periods.find((period) => period.id === activePeriodId);
  const runs = runsQuery.data?.rows ?? [];
  const runTotal = runsQuery.data?.total ?? 0;
  const selectedRun = selectedRunQuery.data;
  const items = useMemo(() => itemsQuery.data?.rows ?? [], [itemsQuery.data]);
  const itemTotal = itemsQuery.data?.total ?? 0;

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) =>
      [employeeName(item.employee), item.employee?.employee_code]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [items, search]);

  const buildPayload = (): PreviewPayload => ({
    period_id: activePeriodId,
    scope_type: scopeType,
    scope_value: null,
    employee_ids: scopeType === "EMPLOYEE_LIST" ? selectedEmployees : undefined,
    notes: null,
  });

  const previewMutation = useMutation({
    mutationFn: async () =>
      api.post<ApiResponse<PreviewResult>>(
        "/payroll/runs/preview",
        buildPayload(),
      ),
    onSuccess: (response) => {
      setPreview(response.data);
      setPreviewError(null);
    },
    onError: (error) => {
      setPreviewError(
        error instanceof ApiError
          ? error.message
          : "Unable to preview payroll.",
      );
    },
  });

  const calculateMutation = useMutation({
    mutationFn: async () =>
      api.post<ApiResponse<{ run: PayrollRun; errors: unknown[] }>>(
        "/payroll/runs/calculate",
        buildPayload(),
      ),
    onSuccess: (response) => {
      showSuccess("Payroll generated");
      setPreview(null);
      setConfirmGenerate(false);
      setPreviewError(null);
      setSelectedRunId(response.data.run.id);
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError
          ? error.message
          : "Unable to generate payroll.";
      setConfirmGenerate(false);
      setPreviewError(message);
      showError("Payroll generation failed", message);
    },
  });

  const actionMutation = useMutation({
    mutationFn: async ({
      run,
      action,
      reason,
    }: {
      run: PayrollRun;
      action: RunAction;
      reason: string;
    }) => {
      const path = `/payroll/runs/${run.id}/${action}`;
      if (action === "recalculate") {
        return api.post<ApiResponse<{ run: PayrollRun }>>(path, {
          note: reason || null,
        });
      }
      if (action === "void" || action === "reopen") {
        return api.patch<ApiResponse<{ run: PayrollRun }>>(path, {
          reason,
        });
      }
      return api.patch<ApiResponse<{ run: PayrollRun }>>(path, {});
    },
    onSuccess: () => {
      showSuccess("Payroll run updated");
      setPendingAction(null);
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError
          ? error.message
          : "Unable to update payroll run.";
      setPendingAction(null);
      setActionError(message);
      showError("Payroll action failed", message);
    },
  });

  const canAct = (run: PayrollRun, action: RunAction) => {
    if (action === "recalculate") {
      return canCreate && editableStatuses.includes(run.status);
    }
    if (action === "submit") return canCreate && run.status === "CALCULATED";
    if (action === "finalize") {
      return (
        can("payroll.run.finalize") &&
        run.status === "APPROVED" &&
        run.created_by !== user?.id
      );
    }
    if (action === "void") {
      return (
        can("payroll.run.void") &&
        [
          "DRAFT",
          "CALCULATED",
          "PENDING_APPROVAL",
          "APPROVED",
          "FINALIZED",
        ].includes(run.status)
      );
    }
    return (
      can("payroll.run.reopen") &&
      ["APPROVED", "FINALIZED"].includes(run.status)
    );
  };

  if (authLoading) return null;
  if (!can("payroll.read")) return <AccessDenied />;

  const employees = employeesQuery.data ?? [];
  const selectedEmployeeObjects = employees.filter((employee) =>
    selectedEmployees.includes(employee.id),
  );

  const toggleEmployee = (id: string) => {
    setSelectedEmployees((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const startPreview = () => {
    if (!activePeriodId) {
      setPreviewError("Select a payroll period first.");
      return;
    }
    if (scopeType === "EMPLOYEE_LIST" && !selectedEmployees.length) {
      setPreviewError(
        "Select at least one employee, or use the full payroll scope.",
      );
      return;
    }
    setPreviewError(null);
    previewMutation.mutate();
  };

  const generate = () => {
    if (!preview) return;
    setConfirmGenerate(true);
  };

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll operations"
        title="Payroll processing"
        description="Select a period, preview the backend calculation, review every employee and submit for approval. The browser never recalculates official payroll."
        actions={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/payroll/periods" />}
          >
            Manage periods
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "runs", label: "Payroll runs" },
          { value: "variable", label: "Variable pay" },
        ]}
      />

      {tab === "variable" ? (
        <VariablePayPanel
          periods={periods}
          periodId={activePeriodId}
          canManage={can("payroll.variable.manage")}
          canApprove={can("payroll.variable.approve")}
          canReadEmployees={canReadEmployees}
        />
      ) : (
        <>
          <Card>
            <CardHeader className="border-b">
              <CardTitle>1. Select period and scope</CardTitle>
              <CardDescription>
                Payroll requires closed attendance for the attendance month and
                an active salary structure per employee.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr_auto]">
                <div className="space-y-1.5">
                  <Label>Payroll period</Label>
                  <SelectMenu
                    value={activePeriodId}
                    onChange={(value) => {
                      setPeriodId(value);
                      setRunsPage(1);
                      setSelectedRunId("");
                      setPreview(null);
                    }}
                    options={periods.map((period) => ({
                      value: period.id,
                      label: `${period.name} · ${formatPeriod(period)}`,
                    }))}
                    ariaLabel="Payroll period"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Scope</Label>
                  <SelectMenu
                    value={scopeType}
                    onChange={(value) =>
                      setScopeType(value as typeof scopeType)
                    }
                    options={[
                      { value: "ALL", label: "All eligible employees" },
                      ...(canReadEmployees
                        ? [
                            {
                              value: "EMPLOYEE_LIST",
                              label: "Selected employees",
                            },
                          ]
                        : []),
                    ]}
                    ariaLabel="Payroll scope"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <Button
                    variant="outline"
                    onClick={startPreview}
                    disabled={
                      !canCreate || previewMutation.isPending || !activePeriodId
                    }
                  >
                    <PlayIcon />
                    {previewMutation.isPending ? "Previewing…" : "Preview"}
                  </Button>
                  <Button
                    onClick={generate}
                    disabled={
                      !canCreate || !preview || calculateMutation.isPending
                    }
                  >
                    Generate payroll
                  </Button>
                </div>
              </div>

              {selectedPeriod && (
                <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase">
                      Window
                    </p>
                    <p className="text-sm font-medium">
                      {formatPeriod(selectedPeriod)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase">
                      Pay date
                    </p>
                    <p className="text-sm font-medium">
                      {formatDate(selectedPeriod.pay_date)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase">
                      Period status
                    </p>
                    <StatusBadge status={selectedPeriod.status} />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase">
                      Eligible scope
                    </p>
                    <p className="text-sm font-medium">
                      {scopeType === "ALL"
                        ? "All employees"
                        : `${selectedEmployeeObjects.length} selected`}
                    </p>
                  </div>
                </div>
              )}

              {scopeType === "EMPLOYEE_LIST" && (
                <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border p-2">
                  {employeesQuery.isLoading ? (
                    <p className="p-2 text-sm text-muted-foreground">
                      Loading employees…
                    </p>
                  ) : employees.length ? (
                    employees.map((employee) => (
                      <label
                        key={employee.id}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm">
                            {employeeName(employee)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {employee.employee_code}
                          </span>
                        </span>
                        <Switch
                          checked={selectedEmployees.includes(employee.id)}
                          onCheckedChange={() => toggleEmployee(employee.id)}
                        />
                      </label>
                    ))
                  ) : (
                    <EmptyState
                      compact
                      title="Employee directory unavailable"
                      description="Use the full payroll scope or ask an administrator for employee access."
                    />
                  )}
                </div>
              )}

              {previewError && <ErrorNote>{previewError}</ErrorNote>}
              {!canCreate && (
                <p className="text-sm text-muted-foreground">
                  Your account can review payroll but cannot generate or submit
                  it.
                </p>
              )}
            </CardContent>
          </Card>

          {preview && (
            <Card>
              <CardHeader className="border-b">
                <CardTitle>2. Preview result</CardTitle>
                <CardDescription>
                  {preview.calculated_count} of {preview.employee_count}{" "}
                  employees could be calculated for {preview.period.name}. This
                  preview wrote nothing.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <Kpi label="Employees" value={preview.employee_count} />
                  <Kpi
                    label="Gross"
                    value={<Money value={preview.totals.total_gross} />}
                  />
                  <Kpi
                    label="Deductions"
                    value={<Money value={preview.totals.total_deduction} />}
                    tone="warning"
                  />
                  <Kpi
                    label="Net"
                    value={<Money value={preview.totals.total_net} />}
                    tone="positive"
                  />
                </div>
                {preview.errors.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                    <p className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-300">
                      <AlertTriangleIcon className="size-4" />
                      {preview.errors.length} employee(s) could not be
                      calculated
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {preview.errors.map((error) => (
                        <li key={error.employee_id}>
                          {error.employee_code ?? error.employee_id}:{" "}
                          {error.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead className="text-right">Gross</TableHead>
                        <TableHead className="text-right">Deductions</TableHead>
                        <TableHead className="text-right">Net</TableHead>
                        <TableHead>Warnings</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.rows.map((row) => (
                        <TableRow key={row.employee.id}>
                          <TableCell>
                            <div className="font-medium">
                              {employeeName(row.employee)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.employee.employee_code}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Money value={row.gross} />
                          </TableCell>
                          <TableCell className="text-right">
                            <Money value={row.total_deduction} />
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            <Money value={row.net_pay} />
                          </TableCell>
                          <TableCell className="max-w-[320px] text-xs text-muted-foreground">
                            {row.warnings.length
                              ? row.warnings.join(" · ")
                              : "None"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {preview.rows[0]?.lines?.length ? (
                  <p className="text-xs text-muted-foreground">
                    Preview line amounts are returned in cents by the backend
                    and are shown only in the generated run. Example line:{" "}
                    {preview.rows[0].lines[0].label} ={" "}
                    {formatCents(preview.rows[0].lines[0].amount_cents)}
                  </p>
                ) : null}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" onClick={() => setPreview(null)}>
                    Discard preview
                  </Button>
                  <Button
                    onClick={generate}
                    disabled={calculateMutation.isPending}
                  >
                    <CheckCircle2Icon />
                    Generate payroll
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="gap-4 border-b">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle>3. Run history and review</CardTitle>
                  <CardDescription>
                    Select a run to review employee-level results and advance
                    the workflow.
                  </CardDescription>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <SelectMenu
                    value={runStatus}
                    onChange={(value) => {
                      setRunStatus(value);
                      setRunsPage(1);
                    }}
                    options={runStatusOptions}
                    className="sm:w-44"
                    ariaLabel="Filter runs by status"
                  />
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
                    <TableHead className="pl-4">Period</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Employees</TableHead>
                    <TableHead className="text-right">Gross</TableHead>
                    <TableHead className="text-right">Net</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableStateRow
                    colSpan={7}
                    loading={runsQuery.isLoading}
                    error={runsQuery.error?.message}
                    empty={!runs.length}
                    emptyDescription="Generate a payroll run to start the workflow."
                  />
                  {runs.map((run) => (
                    <TableRow
                      key={run.id}
                      data-state={
                        selectedRunId === run.id ? "selected" : undefined
                      }
                    >
                      <TableCell className="pl-4">
                        <div className="font-medium">
                          {run.period?.name ?? "—"}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatPeriod(run.period)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={run.status} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {run.item_count}
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={run.total_gross} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={run.total_net} />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(run.created_at)}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedRunId(run.id);
                              setItemsPage(1);
                              setSearch("");
                            }}
                          >
                            Review
                          </Button>
                          {run.status === "PENDING_APPROVAL" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              nativeButton={false}
                              render={<Link href="/payroll/approvals" />}
                            >
                              Approvals
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="px-4">
                <Paginator
                  page={runsPage}
                  perPage={10}
                  total={runTotal}
                  onPageChange={setRunsPage}
                />
              </div>
            </CardContent>
          </Card>

          {selectedRun && (
            <Card>
              <CardHeader className="gap-3 border-b">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle>
                      4. Review {selectedRun.period?.name ?? "payroll run"}
                    </CardTitle>
                    <CardDescription>
                      {selectedRun.item_count} employees · gross{" "}
                      <Money value={selectedRun.total_gross} /> · deductions{" "}
                      <Money value={selectedRun.total_deduction} /> · net{" "}
                      <Money value={selectedRun.total_net} />
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selectedRun.status} />
                    {canAct(selectedRun, "recalculate") && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPendingAction({
                            run: selectedRun,
                            action: "recalculate",
                          })
                        }
                      >
                        <RefreshCwIcon /> Recalculate
                      </Button>
                    )}
                    {canAct(selectedRun, "submit") && (
                      <Button
                        size="sm"
                        onClick={() =>
                          setPendingAction({
                            run: selectedRun,
                            action: "submit",
                          })
                        }
                      >
                        Submit for approval
                      </Button>
                    )}
                    {canAct(selectedRun, "finalize") && (
                      <Button
                        size="sm"
                        onClick={() =>
                          setPendingAction({
                            run: selectedRun,
                            action: "finalize",
                          })
                        }
                      >
                        Finalize
                      </Button>
                    )}
                    {canAct(selectedRun, "void") && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() =>
                          setPendingAction({ run: selectedRun, action: "void" })
                        }
                      >
                        Void
                      </Button>
                    )}
                    {canAct(selectedRun, "reopen") && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPendingAction({
                            run: selectedRun,
                            action: "reopen",
                          })
                        }
                      >
                        Reopen
                      </Button>
                    )}
                  </div>
                </div>
                {selectedRun.status === "PENDING_APPROVAL" && (
                  <p className="text-xs text-muted-foreground">
                    Submitted for approval. Only an authorised approver can
                    decide; the creator cannot approve their own run.
                  </p>
                )}
                {selectedRun.status === "APPROVED" &&
                  selectedRun.created_by === user?.id && (
                    <p className="text-xs text-muted-foreground">
                      You created this run, so another authorised user must
                      finalize it.
                    </p>
                  )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative max-w-sm flex-1">
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search this page by employee"
                      className="pl-8"
                      aria-label="Search payroll items"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Showing {filteredItems.length} of {itemTotal} employee
                    records
                  </p>
                </div>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead className="text-right">Basic</TableHead>
                        <TableHead className="text-right">Gross</TableHead>
                        <TableHead className="text-right">Deductions</TableHead>
                        <TableHead className="text-right">Tax</TableHead>
                        <TableHead className="text-right">BPJS</TableHead>
                        <TableHead className="text-right">Net</TableHead>
                        <TableHead>Rekening tujuan</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableStateRow
                        colSpan={10}
                        loading={itemsQuery.isLoading}
                        error={itemsQuery.error?.message}
                        empty={!filteredItems.length}
                        emptyDescription="No payroll items match this search on the current page."
                      />
                      {filteredItems.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            <div className="font-medium">
                              {employeeName(item.employee)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {item.employee?.employee_code}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {item.employee?.department_id ?? "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <Money value={item.base_salary_snapshot} />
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
                          <TableCell>
                            <BankAccountCell
                              snapshot={item.structure_snapshot}
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDetailItemId(item.id)}
                            >
                              Breakdown
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <Paginator
                  page={itemsPage}
                  perPage={10}
                  total={itemTotal}
                  onPageChange={setItemsPage}
                />
              </CardContent>
            </Card>
          )}
        </>
      )}

      <Dialog
        open={Boolean(preview) && confirmGenerate}
        onOpenChange={(open) => !open && setConfirmGenerate(false)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Generate payroll for this period?</DialogTitle>
            <DialogDescription>
              The backend will create a payroll run with frozen rows. Existing
              active runs for the same period cause a conflict; recalculate or
              void them first.
            </DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="space-y-1 rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="font-medium">{preview.period.name}</p>
              <p className="text-muted-foreground">
                {preview.calculated_count} employees · net{" "}
                <Money value={preview.totals.total_net} />
              </p>
              {preview.errors.length > 0 && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {preview.errors.length} employee(s) will be skipped because
                  the backend reported errors.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              onClick={() => calculateMutation.mutate()}
              disabled={calculateMutation.isPending}
            >
              {calculateMutation.isPending ? "Generating…" : "Generate payroll"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => !open && setPendingAction(null)}
        title={pendingAction ? actionCopy[pendingAction.action].title : ""}
        description={
          pendingAction
            ? actionCopy[pendingAction.action].description
            : undefined
        }
        confirmLabel={
          pendingAction ? actionCopy[pendingAction.action].confirm : "Confirm"
        }
        variant={
          pendingAction?.action === "void" || pendingAction?.action === "reopen"
            ? "destructive"
            : "default"
        }
        requireReason={
          pendingAction?.action === "void" || pendingAction?.action === "reopen"
        }
        reasonLabel={
          pendingAction?.action === "void" ? "Void reason" : "Reopen reason"
        }
        pending={actionMutation.isPending}
        onConfirm={(reason) => {
          if (!pendingAction) return;
          actionMutation.mutate({ ...pendingAction, reason });
        }}
      >
        {pendingAction && (
          <p className="text-xs text-muted-foreground">
            {pendingAction.run.period?.name} · {pendingAction.run.item_count}{" "}
            employees · net <Money value={pendingAction.run.total_net} />
          </p>
        )}
      </ConfirmDialog>

      <Dialog
        open={Boolean(detailItemId)}
        onOpenChange={(open) => !open && setDetailItemId("")}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Payroll breakdown</DialogTitle>
            <DialogDescription>
              {detailQuery.data
                ? `${employeeName(detailQuery.data.employee)} · ${detailQuery.data.period?.name ?? ""}`
                : "Loading payroll record…"}
            </DialogDescription>
          </DialogHeader>
          {detailQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading breakdown…</p>
          ) : detailQuery.error ? (
            <ErrorNote>{detailQuery.error.message}</ErrorNote>
          ) : detailQuery.data ? (
            <PayrollBreakdown item={detailQuery.data} />
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Close
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function PayrollBreakdown({ item }: { item: PayrollItem }) {
  const lines = item.lines ?? [];
  const earnings = lines.filter((line) => line.side === "EARNING");
  const deductions = lines.filter((line) => line.side === "DEDUCTION");
  const company = lines.filter((line) => line.side === "COMPANY");
  const sources = item.regulations_snapshot?.sources ?? [];

  const section = (
    title: string,
    rows: typeof lines,
    total?: string | number | null,
  ) => (
    <div className="rounded-lg border">
      <div className="border-b bg-muted/30 px-3 py-2 text-xs font-medium tracking-wide uppercase">
        {title}
      </div>
      <div className="divide-y">
        {rows.length ? (
          rows.map((line, index) => (
            <div
              key={line.id ?? `${line.component_code ?? line.label}-${index}`}
              className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm"
            >
              <span className="min-w-0 truncate">
                {line.label_snapshot ??
                  line.label ??
                  line.component_code_snapshot}
              </span>
              <Money value={line.amount} />
            </div>
          ))
        ) : (
          <p className="px-3 py-2 text-sm text-muted-foreground">No lines.</p>
        )}
        {total !== undefined && (
          <div className="flex items-center justify-between gap-3 border-t bg-muted/20 px-3 py-2 text-sm font-medium">
            <span>Total</span>
            <Money value={total} />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-2">
        <div>
          <span className="text-muted-foreground">Employee ID: </span>
          {item.employee?.employee_code ?? item.employee_id}
        </div>
        <div>
          <span className="text-muted-foreground">Period: </span>
          {item.period?.name ?? item.period_id}
        </div>
        <div>
          <span className="text-muted-foreground">Run status: </span>
          {statusLabel(item.run?.status)}
        </div>
        <div>
          <span className="text-muted-foreground">Base salary: </span>
          <Money value={item.base_salary_snapshot} />
        </div>
      </div>

      <BankAccountBlock
        snapshot={item.structure_snapshot}
        runLocked={
          item.run?.status === "FINALIZED" || item.run?.status === "PAID"
        }
      />

      {section("Earnings", earnings, item.total_earning)}
      {section("Deductions", deductions, item.total_deduction)}
      {company.length > 0 && section("Company contributions", company)}
      <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3 font-medium">
        <span>Net salary</span>
        <Money value={item.net_pay} className="text-lg" />
      </div>

      {sources.length > 0 && (
        <div className="rounded-lg border p-3 text-xs text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">
            Regulation snapshots
          </p>
          {sources.map((source) => (
            <p key={`${source.kind}-${source.effective_from}`}>
              {source.kind} · effective {formatDate(source.effective_from)} ·{" "}
              {source.source_label}
            </p>
          ))}
        </div>
      )}
      {item.notes && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
          {item.notes}
        </p>
      )}
    </div>
  );
}
