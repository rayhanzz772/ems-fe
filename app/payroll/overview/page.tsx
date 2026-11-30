"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRightIcon, BadgeCheckIcon, CalendarRangeIcon } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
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
  Kpi,
  Money,
  PageHeader,
  StatusBadge,
  TableStateRow,
} from "@/components/payroll/ui";
import { useAuth } from "@/hooks/use-auth";
import { api, type ApiResponse } from "@/lib/api";
import {
  formatIDR,
  formatPeriod,
  listParams,
  statusLabel,
  type PayPeriod,
  type PayrollPayment,
  type PayrollRun,
  type PayrollTotals,
} from "@/lib/payroll";
import { PayrollStatusChart, PayrollTrendChart } from "./charts";

type SummaryData = {
  rows: PayrollRun[];
  totals: PayrollTotals;
  count: number;
};

const statusColors: Record<string, string> = {
  DRAFT: "rgba(100,116,139,0.8)",
  CALCULATED: "rgba(14,165,233,0.8)",
  PENDING_APPROVAL: "rgba(245,158,11,0.8)",
  APPROVED: "rgba(16,185,129,0.8)",
  REJECTED: "rgba(239,68,68,0.8)",
  FINALIZED: "rgba(99,102,241,0.8)",
  PAID: "rgba(5,150,105,0.8)",
  VOIDED: "rgba(120,113,108,0.8)",
  REOPENED: "rgba(249,115,22,0.8)",
};

export default function PayrollOverviewPage() {
  const { loading: authLoading, can } = useAuth();
  const [periodId, setPeriodId] = useState("");

  const periodsQuery = useQuery({
    queryKey: ["payroll", "periods", "options"],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayPeriod[]>>(
        `/payroll/periods?${listParams({ page: 1, per_page: 100 })}`,
      );
      return response.data;
    },
  });

  const summaryQuery = useQuery({
    queryKey: ["payroll", "reports", "dashboard"],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<SummaryData>>(
        "/payroll/reports/summary",
      );
      return response.data;
    },
  });

  const paymentsQuery = useQuery({
    queryKey: ["payroll", "payments", "dashboard"],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollPayment[]>>(
        "/payroll/payments",
      );
      return response.data;
    },
  });

  const periods = periodsQuery.data ?? [];
  const rows = useMemo(() => summaryQuery.data?.rows ?? [], [summaryQuery.data]);

  const today = new Date().toISOString().slice(0, 10);
  const currentPeriod = periods.find(
    (period) => period.start_date <= today && period.end_date >= today,
  );

  const scopedRows = useMemo(() => {
    if (!periodId) return rows;
    return rows.filter((run) => run.period_id === periodId);
  }, [periodId, rows]);

  const liveRows = scopedRows.filter(
    (run) => run.status !== "VOIDED" && run.status !== "REJECTED",
  );
  const employeeCount = liveRows.reduce(
    (sum, run) => sum + Number(run.item_count || 0),
    0,
  );
  const gross = liveRows.reduce((sum, run) => sum + Number(run.total_gross || 0), 0);
  const deductions = liveRows.reduce(
    (sum, run) => sum + Number(run.total_deduction || 0),
    0,
  );
  const net = liveRows.reduce((sum, run) => sum + Number(run.total_net || 0), 0);
  const pending = scopedRows.filter(
    (run) => run.status === "PENDING_APPROVAL",
  ).length;
  const unpaid = scopedRows
    .filter((run) => run.status === "APPROVED" || run.status === "FINALIZED")
    .reduce((sum, run) => sum + Number(run.total_net || 0), 0);

  const trend = useMemo(() => {
    const buckets = new Map<string, { gross: number; net: number }>();
    for (const run of rows) {
      if (run.status === "VOIDED" || run.status === "REJECTED") continue;
      const month = run.period?.start_date?.slice(0, 7);
      if (!month) continue;
      const bucket = buckets.get(month) ?? { gross: 0, net: 0 };
      bucket.gross += Number(run.total_gross || 0);
      bucket.net += Number(run.total_net || 0);
      buckets.set(month, bucket);
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, value]) => ({
        month: new Date(`${month}-01`).toLocaleDateString("en-US", {
          month: "short",
          year: "2-digit",
        }),
        ...value,
      }));
  }, [rows]);

  const statusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const run of scopedRows) {
      counts.set(run.status, (counts.get(run.status) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({
      name: statusLabel(name),
      value,
      fill: statusColors[name] ?? "rgba(100,116,139,0.8)",
    }));
  }, [scopedRows]);

  const recentRuns = [...scopedRows]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 6);
  const recentPayments = (paymentsQuery.data ?? []).slice(0, 4);

  if (authLoading) return null;
  if (!can("payroll.read")) return <AccessDenied />;

  const error = summaryQuery.error;
  const isLoading = summaryQuery.isLoading;

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll"
        title="Payroll overview"
        description="Current payroll position, approval queue and disbursement status. All figures come from the payroll backend."
        actions={
          <>
            <SelectMenu
              value={periodId || "ALL"}
              onChange={(value) => setPeriodId(value === "ALL" ? "" : value)}
              options={[
                { value: "ALL", label: "All periods" },
                ...periods.map((period) => ({
                  value: period.id,
                  label: `${period.name} · ${formatPeriod(period)}`,
                })),
              ]}
              className="w-[260px]"
              ariaLabel="Filter by payroll period"
            />
            <Button
              nativeButton={false}
              render={<Link href="/payroll/processing" />}
            >
              Open processing
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </>
        }
      />

      {error && <ErrorNote>{error.message}</ErrorNote>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Employees in payroll"
          value={employeeCount.toLocaleString("en-US")}
          hint={currentPeriod ? `Current: ${currentPeriod.name}` : "No period covers today"}
        />
        <Kpi label="Gross payroll" value={formatIDR(gross)} hint="Basic + all earnings" />
        <Kpi
          label="Deductions"
          value={formatIDR(deductions)}
          hint="Tax, BPJS and other deductions"
          tone="warning"
        />
        <Kpi
          label="Net payroll"
          value={formatIDR(net)}
          hint="Amount payable to employees"
          tone="positive"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card size="sm">
          <CardContent className="gap-1">
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <BadgeCheckIcon className="size-4" /> Pending approval
            </div>
            <p className="font-heading text-2xl font-semibold tabular-nums">{pending}</p>
            <Link
              href="/payroll/approvals"
              className="text-xs text-primary underline-offset-4 hover:underline"
            >
              Review approval queue
            </Link>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="gap-1">
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <CalendarRangeIcon className="size-4" /> Awaiting payment
            </div>
            <p className="font-heading text-2xl font-semibold tabular-nums">
              {formatIDR(unpaid)}
            </p>
            <Link
              href="/payroll/payments"
              className="text-xs text-primary underline-offset-4 hover:underline"
            >
              Open payment tracking
            </Link>
          </CardContent>
        </Card>
        <Card size="sm" className="sm:col-span-2">
          <CardContent className="gap-1">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Current period
            </p>
            {currentPeriod ? (
              <>
                <p className="font-medium">{currentPeriod.name}</p>
                <p className="text-sm text-muted-foreground">
                  {formatPeriod(currentPeriod)} · pay date{" "}
                  {new Date(currentPeriod.pay_date).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
                <StatusBadge
                  status={currentPeriod.status}
                  className="mt-1 w-fit self-start"
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No payroll period covers today. Create or open a period before running
                payroll.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Gross vs net</CardTitle>
            <CardDescription>Last six payroll months with activity.</CardDescription>
          </CardHeader>
          <CardContent className="pt-3">
            {trend.length ? (
              <PayrollTrendChart data={trend} />
            ) : (
              <EmptyState
                compact
                title="No payroll history"
                description="Charts appear after the first calculated payroll run."
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Run status</CardTitle>
            <CardDescription>Runs in the selected scope.</CardDescription>
          </CardHeader>
          <CardContent className="pt-3">
            {statusData.length ? (
              <>
                <PayrollStatusChart data={statusData} />
                <div className="grid grid-cols-2 gap-2">
                  {statusData.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: item.fill }}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="tabular-nums">{item.value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <EmptyState compact title="No runs yet" />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-start justify-between border-b">
            <div>
              <CardTitle>Recent payroll runs</CardTitle>
              <CardDescription>Newest runs in the selected scope.</CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/payroll/processing" />}
            >
              View all
            </Button>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Period</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                  <TableHead className="pr-4 text-right">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRow
                  colSpan={4}
                  loading={isLoading}
                  error={error?.message}
                  empty={!recentRuns.length}
                  emptyDescription="Generate a payroll run to see activity here."
                />
                {recentRuns.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell className="pl-4">
                      <div className="font-medium">{run.period?.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatPeriod(run.period)} · {run.item_count} employees
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={run.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={run.total_net} />
                    </TableCell>
                    <TableCell className="pr-4 text-right text-xs text-muted-foreground">
                      {run.created_at
                        ? new Date(run.created_at).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                          })
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Recent payments</CardTitle>
            <CardDescription>Manual payment records from the backend.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentPayments.length ? (
              recentPayments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {payment.run?.period?.name ?? "Payroll payment"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {payment.payment_method} · {payment.payment_date}
                    </p>
                  </div>
                  <Money value={payment.amount} className="font-medium" />
                </div>
              ))
            ) : (
              <EmptyState
                compact
                title="No payments recorded"
                description="Finalized runs appear here after payment confirmation."
              />
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
