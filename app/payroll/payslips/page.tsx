"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  DownloadIcon,
  FileTextIcon,
  PrinterIcon,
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
  SelectMenu,
} from "@/components/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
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
  downloadPayrollFile,
  employeeName,
  formatDate,
  formatDateTime,
  listParams,
  statusLabel,
  type PayPeriod,
  type PayrollItem,
  type PayrollLine,
} from "@/lib/payroll";

type DetailTarget = { id: string; mode: "mine" | "all" } | null;

export default function PayslipsPage() {
  const { loading: authLoading, can } = useAuth();
  const canRead = can("payroll.read");
  const canSelf = can("payroll.payslip.read_self");

  const [tab, setTab] = useState(canSelf ? "mine" : "all");
  const [periodId, setPeriodId] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<DetailTarget>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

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

  const mineQuery = useQuery({
    queryKey: ["payroll", "payslips", "mine"],
    enabled: !authLoading && canSelf,
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollItem[]>>(
        "/payroll/my-payslips",
      );
      return response.data;
    },
  });

  const allQuery = useQuery({
    queryKey: ["payroll", "records", page, periodId, statusFilter],
    enabled: !authLoading && canRead && tab === "all",
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollItem[]>>(
        `/payroll/records?${listParams({
          page,
          per_page: 10,
          period_id: periodId || undefined,
          status: statusFilter === "ALL" ? undefined : statusFilter,
        })}`,
      );
      return {
        rows: response.data,
        total: getPaginationTotal(response.metadata, response.data.length),
      };
    },
  });

  const detailQuery = useQuery({
    queryKey: ["payroll", "payslip", "detail", detail?.id, detail?.mode],
    enabled: Boolean(detail?.id),
    queryFn: async () => {
      const path =
        detail!.mode === "mine"
          ? `/payroll/payslips/${detail!.id}/detail`
          : `/payroll/records/${detail!.id}/detail`;
      const response = await api.get<ApiResponse<PayrollItem>>(path);
      return response.data;
    },
  });

  const periods = periodsQuery.data ?? [];
  const mine = useMemo(() => mineQuery.data ?? [], [mineQuery.data]);
  const allRows = useMemo(() => allQuery.data?.rows ?? [], [allQuery.data]);
  const allTotal = allQuery.data?.total ?? 0;

  const filteredMine = useMemo(
    () => (periodId ? mine.filter((item) => item.period_id === periodId) : mine),
    [mine, periodId],
  );
  const filteredAll = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return allRows;
    return allRows.filter((item) =>
      [employeeName(item.employee), item.employee?.employee_code]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [allRows, search]);

  const downloadMutation = useMutation({
    mutationFn: async ({
      item,
      format,
    }: {
      item: PayrollItem;
      format: "pdf" | "csv";
    }) => {
      setDownloading(`${item.id}-${format}`);
      return downloadPayrollFile(
        `/payroll/payslips/${item.id}/export?format=${format}`,
        `payslip-${item.employee?.employee_code ?? item.id}.${format}`,
      );
    },
    onSuccess: () => showSuccess("Payslip download started"),
    onError: (error) =>
      showError(
        "Download failed",
        error instanceof ApiError ? error.message : "Unable to download payslip.",
      ),
    onSettled: () => setDownloading(null),
  });

  if (authLoading) return null;
  if (!canRead && !canSelf) return <AccessDenied />;

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll"
        title="Payslips"
        description={
          canRead
            ? "Employee payslips become available after payroll is finalized. Downloads are generated by the backend."
            : "Your finalized payslips and payroll history. Only your own records are accessible."
        }
        actions={
          <SelectMenu
            value={periodId || "ALL"}
            onChange={(value) => setPeriodId(value === "ALL" ? "" : value)}
            options={[
              { value: "ALL", label: "All periods" },
              ...periods.map((period) => ({
                value: period.id,
                label: period.name,
              })),
            ]}
            className="w-[220px]"
            ariaLabel="Filter by payroll period"
          />
        }
      />

      {canRead && canSelf && (
        <Tabs
          value={tab}
          onChange={(value) => {
            setTab(value);
            setPage(1);
          }}
          options={[
            { value: "mine", label: "My payslips" },
            { value: "all", label: "All payroll records" },
          ]}
        />
      )}

      {tab === "mine" && canSelf ? (
        <Card>
          <CardHeader className="border-b">
            <CardTitle>My payslips</CardTitle>
            <CardDescription>
              Finalized and paid payroll only. Download a PDF or CSV statement.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            {mineQuery.error && (
              <div className="px-4">
                <ErrorNote>{mineQuery.error.message}</ErrorNote>
              </div>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Period</TableHead>
                  <TableHead>Pay date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Gross</TableHead>
                  <TableHead className="text-right">Deductions</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRow
                  colSpan={7}
                  loading={mineQuery.isLoading}
                  error={mineQuery.error?.message}
                  empty={!filteredMine.length}
                  emptyDescription="Payslips appear after your payroll is finalized."
                />
                {filteredMine.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-4">
                      <div className="font-medium">{item.period?.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {item.run?.status ? statusLabel(item.run.status) : ""}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(item.period?.pay_date)}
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
                    <TableCell className="text-right font-medium">
                      <Money value={item.net_pay} />
                    </TableCell>
                    <TableCell className="pr-4">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetail({ id: item.id, mode: "mine" })}
                        >
                          View
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Download PDF payslip"
                          disabled={downloading === `${item.id}-pdf`}
                          onClick={() =>
                            downloadMutation.mutate({ item, format: "pdf" })
                          }
                        >
                          <DownloadIcon />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : canRead ? (
        <Card>
          <CardHeader className="gap-4 border-b">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle>All payroll records</CardTitle>
                <CardDescription>
                  Read-only employee payroll results. Payslip PDFs are restricted to the
                  owning employee.
                </CardDescription>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search this page"
                    className="pl-8 sm:w-52"
                    aria-label="Search payroll records"
                  />
                </div>
                <SelectMenu
                  value={statusFilter}
                  onChange={(value) => {
                    setStatusFilter(value);
                    setPage(1);
                  }}
                  options={[
                    { value: "ALL", label: "All run statuses" },
                    { value: "DRAFT", label: "Draft" },
                    { value: "CALCULATED", label: "Calculated" },
                    { value: "PENDING_APPROVAL", label: "Pending approval" },
                    { value: "APPROVED", label: "Approved" },
                    { value: "FINALIZED", label: "Finalized" },
                    { value: "PAID", label: "Paid" },
                    { value: "REJECTED", label: "Rejected" },
                    { value: "VOIDED", label: "Voided" },
                  ]}
                  className="sm:w-44"
                  ariaLabel="Filter by run status"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Employee</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Run status</TableHead>
                  <TableHead className="text-right">Gross</TableHead>
                  <TableHead className="text-right">Tax</TableHead>
                  <TableHead className="text-right">BPJS</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRow
                  colSpan={8}
                  loading={allQuery.isLoading}
                  error={allQuery.error?.message}
                  empty={!filteredAll.length}
                  emptyDescription="No payroll records match the current filters."
                />
                {filteredAll.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-4">
                      <div className="font-medium">
                        {employeeName(item.employee)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.employee?.employee_code}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.period?.name ?? "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={item.run?.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={item.gross} />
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
                    <TableCell className="pr-4 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDetail({ id: item.id, mode: "all" })}
                      >
                        Breakdown
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="px-4">
              <Paginator
                page={page}
                perPage={10}
                total={allTotal}
                onPageChange={setPage}
              />
            </div>
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          title="No payslip access"
          description="Your account does not have permission to view payroll records."
        />
      )}

      <Dialog open={Boolean(detail)} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Payslip</DialogTitle>
            <DialogDescription>
              {detailQuery.data?.period?.name ?? "Loading payroll statement…"}
            </DialogDescription>
          </DialogHeader>
          {detailQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading payslip…</p>
          ) : detailQuery.error ? (
            <ErrorNote>{detailQuery.error.message}</ErrorNote>
          ) : detailQuery.data ? (
            <PayslipDocument item={detailQuery.data} />
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
            {detail?.mode === "mine" && detailQuery.data && (
              <>
                <Button
                  variant="outline"
                  onClick={() => window.print()}
                  className="print:hidden"
                >
                  <PrinterIcon /> Print
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    downloadMutation.mutate({
                      item: detailQuery.data!,
                      format: "csv",
                    })
                  }
                  disabled={downloading === `${detailQuery.data.id}-csv`}
                >
                  <FileTextIcon /> CSV
                </Button>
                <Button
                  onClick={() =>
                    downloadMutation.mutate({
                      item: detailQuery.data!,
                      format: "pdf",
                    })
                  }
                  disabled={downloading === `${detailQuery.data.id}-pdf`}
                >
                  <DownloadIcon /> PDF
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function PayslipDocument({ item }: { item: PayrollItem }) {
  const lines = item.lines ?? [];
  const earnings = lines.filter((line) => line.side === "EARNING");
  const deductions = lines.filter((line) => line.side === "DEDUCTION");
  const company = lines.filter((line) => line.side === "COMPANY");

  return (
    <div className="payslip-print space-y-5 rounded-lg border bg-background p-5">
      <div className="flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            HRIS Payroll
          </p>
          <h2 className="font-heading text-xl font-semibold">Employee payslip</h2>
          <p className="text-sm text-muted-foreground">
            {item.period?.name ?? item.period_id}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <StatusBadge status={item.run?.status} />
          <p className="mt-1 text-xs text-muted-foreground">
            Pay date {formatDate(item.period?.pay_date)}
          </p>
        </div>
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-lg border p-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">
            Employee
          </p>
          <p className="font-medium">{employeeName(item.employee)}</p>
          <p className="text-xs text-muted-foreground">
            {item.employee?.employee_code ?? item.employee_id}
          </p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">
            Payroll period
          </p>
          <p className="font-medium">
            {formatDate(item.period?.start_date)} –{" "}
            {formatDate(item.period?.end_date)}
          </p>
          <p className="text-xs text-muted-foreground">
            {item.run?.paid_at
              ? `Paid ${formatDateTime(item.run.paid_at)}`
              : item.run?.approved_at
                ? `Approved ${formatDateTime(item.run.approved_at)}`
                : "Payment pending"}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <PayslipSection
          title="Earnings"
          lines={earnings}
          total={item.total_earning}
        />
        <PayslipSection
          title="Deductions"
          lines={deductions}
          total={item.total_deduction}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-muted/30 p-3">
          <p className="text-xs text-muted-foreground uppercase">Gross salary</p>
          <Money value={item.gross} className="text-lg font-medium" />
        </div>
        <div className="rounded-lg border bg-muted/30 p-3">
          <p className="text-xs text-muted-foreground uppercase">Total deductions</p>
          <Money value={item.total_deduction} className="text-lg font-medium" />
        </div>
        <div className="rounded-lg border border-emerald-600/30 bg-emerald-500/10 p-3">
          <p className="text-xs text-muted-foreground uppercase">Net salary</p>
          <Money value={item.net_pay} className="text-lg font-semibold" />
        </div>
      </div>

      {company.length > 0 && (
        <div className="rounded-lg border p-3 text-xs">
          <p className="mb-1 font-medium">Company contributions</p>
          {company.map((line, index) => (
            <div
              key={line.id ?? `${line.component_code_snapshot}-${index}`}
              className="flex justify-between gap-3 text-muted-foreground"
            >
              <span>{line.label_snapshot ?? line.component_code_snapshot}</span>
              <Money value={line.amount} />
            </div>
          ))}
          <p className="mt-1 text-muted-foreground">
            Company contributions are excluded from net pay.
          </p>
        </div>
      )}

      <p className="border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
        This statement is generated from the payroll record frozen by the backend at
        calculation time. Regulation changes after that date do not alter this payslip.
      </p>
    </div>
  );
}

function PayslipSection({
  title,
  lines,
  total,
}: {
  title: string;
  lines: PayrollLine[];
  total: string;
}) {
  return (
    <div className="rounded-lg border">
      <div className="border-b bg-muted/30 px-3 py-2 text-xs font-medium tracking-wide uppercase">
        {title}
      </div>
      <div className="divide-y">
        {lines.length ? (
          lines.map((line, index) => (
            <div
              key={line.id ?? `${line.component_code_snapshot}-${index}`}
              className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm"
            >
              <span className="min-w-0 truncate">
                {line.label_snapshot ?? line.component_code_snapshot}
              </span>
              <Money value={line.amount} />
            </div>
          ))
        ) : (
          <p className="px-3 py-2 text-sm text-muted-foreground">No lines.</p>
        )}
        <div className="flex items-center justify-between gap-3 border-t px-3 py-2 text-sm font-medium">
          <span>Total</span>
          <Money value={total} />
        </div>
      </div>
    </div>
  );
}
