"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { DownloadIcon, FileSpreadsheetIcon } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  SelectMenu,
} from "@/components/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
  Kpi,
  Money,
  PageHeader,
  StatusBadge,
  TableStateRow,
  Tabs,
} from "@/components/payroll/ui";
import { useAuth } from "@/hooks/use-auth";
import { showError, showSuccess } from "@/lib/toast";
import { ApiError, api, type ApiResponse } from "@/lib/api";
import {
  downloadPayrollFile,
  employeeName,
  formatPeriod,
  listParams,
  statusLabel,
  type PayPeriod,
  type PayrollEmployee,
  type PayrollItem,
  type PayrollRun,
  type PayrollTotals,
} from "@/lib/payroll";

type SummaryData = {
  rows: PayrollRun[];
  totals: PayrollTotals;
  count: number;
};

type EmployeeListData =
  | PayrollEmployee[]
  | { items?: PayrollEmployee[]; employees?: PayrollEmployee[] };

type Department = { id: string; name: string };
type DepartmentListData = Department[] | { items?: Department[]; departments?: Department[] };

const exportTypes = [
  { value: "gross", label: "Gross salary" },
  { value: "net", label: "Net salary" },
  { value: "tax", label: "PPh 21 tax" },
  { value: "bpjs", label: "BPJS contributions" },
  { value: "overtime", label: "Overtime" },
  { value: "payment", label: "Payments" },
] as const;

export default function PayrollReportsPage() {
  const { loading: authLoading, can } = useAuth();
  const canExport = can("payroll.export");
  const canReadEmployees = can("employee.read");
  const canReadDepartments = can("department.read");

  const [tab, setTab] = useState("summary");
  const [period, setPeriod] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [employeeInput, setEmployeeInput] = useState("");
  const [exporting, setExporting] = useState<string | null>(null);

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

  const summaryQuery = useQuery({
    queryKey: ["payroll", "reports", "summary", period, periodId],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<SummaryData>>(
        `/payroll/reports/summary?${listParams({
          period: period || undefined,
          period_id: periodId || undefined,
        })}`,
      );
      return response.data;
    },
  });

  const employeesQuery = useQuery({
    queryKey: ["payroll", "employees", "options"],
    enabled: !authLoading && canReadEmployees,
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

  const departmentsQuery = useQuery({
    queryKey: ["payroll", "departments", "options"],
    enabled: !authLoading && canReadDepartments,
    queryFn: async () => {
      const response = await api.get<ApiResponse<DepartmentListData>>(
        "/departments?page=1&per_page=100",
      );
      const data = response.data;
      return Array.isArray(data) ? data : (data.items ?? data.departments ?? []);
    },
  });

  const historyQuery = useQuery({
    queryKey: ["payroll", "reports", "employee-history", employeeId],
    enabled: !authLoading && Boolean(employeeId),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollItem[]>>(
        `/payroll/reports/employee-history?employee_id=${encodeURIComponent(employeeId)}`,
      );
      return response.data;
    },
  });

  const exportMutation = useMutation({
    mutationFn: async (type: string) => {
      setExporting(type);
      return downloadPayrollFile(
        `/payroll/reports/export?${listParams({
          type,
          period: period || undefined,
          period_id: periodId || undefined,
          department_id: departmentId || undefined,
          employee_id: employeeId || undefined,
        })}`,
        `payroll-${type}.csv`,
      );
    },
    onSuccess: () => showSuccess("Export download started"),
    onError: (error) =>
      showError(
        "Export failed",
        error instanceof ApiError ? error.message : "Unable to export report.",
      ),
    onSettled: () => setExporting(null),
  });

  const periods = periodsQuery.data ?? [];
  const employees = useMemo(() => employeesQuery.data ?? [], [employeesQuery.data]);
  const departments = departmentsQuery.data ?? [];
  const summary = summaryQuery.data;
  const rows = summary?.rows ?? [];
  const history = historyQuery.data ?? [];

  const selectedEmployee = useMemo(
    () => employees.find((employee) => employee.id === employeeId) ?? null,
    [employees, employeeId],
  );

  const totals = summary?.totals;
  const gross = Number(totals?.total_gross ?? 0);
  const net = Number(totals?.total_net ?? 0);
  const tax = Number(totals?.total_tax ?? 0);
  const bpjs = Number(totals?.total_bpjs ?? 0);

  if (authLoading) return null;
  if (!can("payroll.read")) return <AccessDenied />;

  const displayEmployeeId = (value: string) => {
    setEmployeeId(value);
    setEmployeeInput(value);
  };

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll"
        title="Payroll reports"
        description="Backend-aggregated payroll summaries, employee history and CSV exports. The summary endpoint supports month and period; department filtering applies to exports."
      />

      <Card>
        <CardContent className="grid gap-3 py-4 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="report-month">Month</Label>
            <Input
              id="report-month"
              type="month"
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value);
                setPeriodId("");
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Payroll period</Label>
            <SelectMenu
              value={periodId || "ALL"}
              onChange={(value) => {
                setPeriodId(value === "ALL" ? "" : value);
                setPeriod("");
              }}
              options={[
                { value: "ALL", label: "All periods" },
                ...periods.map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              ]}
              ariaLabel="Payroll period"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Department (exports)</Label>
            <SelectMenu
              value={departmentId || "ALL"}
              onChange={(value) => setDepartmentId(value === "ALL" ? "" : value)}
              options={[
                { value: "ALL", label: "All departments" },
                ...departments.map((department) => ({
                  value: department.id,
                  label: department.name,
                })),
              ]}
              disabled={!canReadDepartments}
              ariaLabel="Department"
            />
          </div>
          <div className="flex items-end">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setPeriod("");
                setPeriodId("");
                setDepartmentId("");
                setEmployeeId("");
                setEmployeeInput("");
              }}
            >
              Clear filters
            </Button>
          </div>
        </CardContent>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "summary", label: "Payroll summary" },
          { value: "employee", label: "Employee history" },
          { value: "exports", label: "Exports" },
        ]}
      />

      {tab === "summary" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi
              label="Runs in scope"
              value={summary?.count ?? 0}
              hint={`${totals?.item_count ?? 0} payroll records`}
            />
            <Kpi label="Gross" value={<Money value={gross} />} />
            <Kpi label="Tax + BPJS" value={<Money value={tax + bpjs} />} tone="warning" />
            <Kpi label="Net" value={<Money value={net} />} tone="positive" />
          </div>

          <Card>
            <CardHeader className="border-b">
              <CardTitle>Run summary</CardTitle>
              <CardDescription>
                Totals are summed by the backend from payroll runs in the selected scope.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Period</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Employees</TableHead>
                    <TableHead className="text-right">Earnings</TableHead>
                    <TableHead className="text-right">Deductions</TableHead>
                    <TableHead className="text-right">Tax</TableHead>
                    <TableHead className="text-right">BPJS</TableHead>
                    <TableHead className="text-right">Net</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableStateRow
                    colSpan={8}
                    loading={summaryQuery.isLoading}
                    error={summaryQuery.error?.message}
                    empty={!rows.length}
                    emptyDescription="No payroll runs match the selected report filters."
                  />
                  {rows.map((run) => (
                    <TableRow key={run.id}>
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
                        <Money value={run.total_earning} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={run.total_deduction} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={run.total_tax} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Money value={run.total_bpjs} />
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money value={run.total_net} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                {rows.length > 0 && totals && (
                  <TableFooter>
                    <TableRow>
                      <TableCell className="pl-4 font-medium" colSpan={2}>
                        Total
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {totals.item_count}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money value={totals.total_earning} />
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money value={totals.total_deduction} />
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money value={totals.total_tax} />
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money value={totals.total_bpjs} />
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money value={totals.total_net} />
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </CardContent>
          </Card>
        </>
      )}

      {tab === "employee" && (
        <Card>
          <CardHeader className="gap-3 border-b">
            <div>
              <CardTitle>Employee payroll history</CardTitle>
              <CardDescription>
                Pick an employee to see every payroll record returned by the backend.
              </CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              {canReadEmployees && employees.length ? (
                <div className="min-w-0 flex-1 sm:max-w-sm">
                  <Label>Employee</Label>
                  <SelectMenu
                    value={employeeId}
                    onChange={displayEmployeeId}
                    options={[
                      { value: "", label: "Select employee" },
                      ...employees.map((employee) => ({
                        value: employee.id,
                        label: `${employeeName(employee)} · ${employee.employee_code}`,
                      })),
                    ]}
                    ariaLabel="Employee"
                  />
                </div>
              ) : (
                <div className="min-w-0 flex-1 sm:max-w-sm">
                  <Label htmlFor="report-employee-id">Employee ID</Label>
                  <Input
                    id="report-employee-id"
                    value={employeeInput}
                    onChange={(event) => setEmployeeInput(event.target.value)}
                    placeholder="Employee ID"
                    className="font-mono"
                  />
                </div>
              )}
              <Button
                variant="outline"
                onClick={() => setEmployeeId(employeeInput)}
                disabled={!employeeInput}
              >
                Load history
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            {selectedEmployee && (
              <p className="px-4 text-sm text-muted-foreground">
                {employeeName(selectedEmployee)} · {selectedEmployee.employee_code}
              </p>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Period</TableHead>
                  <TableHead>Run status</TableHead>
                  <TableHead className="text-right">Gross</TableHead>
                  <TableHead className="text-right">Deductions</TableHead>
                  <TableHead className="text-right">Tax</TableHead>
                  <TableHead className="text-right">BPJS</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRow
                  colSpan={7}
                  loading={historyQuery.isLoading}
                  error={historyQuery.error?.message}
                  empty={!history.length}
                  emptyDescription={
                    employeeId
                      ? "No payroll history for this employee."
                      : "Select an employee to load payroll history."
                  }
                />
                {history.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-4">
                      <div className="font-medium">{item.period?.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatPeriod(item.period)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={item.run?.status} />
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
          </CardContent>
        </Card>
      )}

      {tab === "exports" && (
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Export reports</CardTitle>
            <CardDescription>
              CSV files are generated by the backend with the current filters. Empty
              filters export all authorized records.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!canExport && (
              <p className="text-sm text-muted-foreground">
                Your account does not include the payroll export permission.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {exportTypes.map((type) => (
                <div
                  key={type.value}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileSpreadsheetIcon className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{type.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {statusLabel(type.value)} report
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!canExport || exporting === type.value}
                    onClick={() => exportMutation.mutate(type.value)}
                  >
                    <DownloadIcon />
                    {exporting === type.value ? "Exporting…" : "CSV"}
                  </Button>
                </div>
              ))}
            </div>
            {!rows.length && !summaryQuery.isLoading && (
              <EmptyState
                compact
                title="No data in scope"
                description="Adjust the month, period or department filters before exporting."
              />
            )}
          </CardContent>
        </Card>
      )}
    </main>
  );
}
