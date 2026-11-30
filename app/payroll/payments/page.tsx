"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BanknoteIcon, InfoIcon } from "lucide-react";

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
import {
  ErrorNote,
  Kpi,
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
  formatDate,
  formatDateTime,
  formatPeriod,
  type PayrollPayment,
  type PayrollRun,
} from "@/lib/payroll";

const methods = [
  { value: "BANK_TRANSFER_MANUAL", label: "Manual bank transfer" },
  { value: "CASH", label: "Cash" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];

export default function PayrollPaymentsPage() {
  const { user, loading: authLoading, can } = useAuth();
  const queryClient = useQueryClient();
  const canPay = can("payroll.run.pay");

  const [tab, setTab] = useState("pending");
  const [runsPage, setRunsPage] = useState(1);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [payingRun, setPayingRun] = useState<PayrollRun | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form, setForm] = useState({
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: "BANK_TRANSFER_MANUAL",
    bank_reference: "",
    note: "",
  });

  const pendingQuery = useQuery({
    queryKey: ["payroll", "runs", "payments", "pending", runsPage],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollRun[]>>(
        `/payroll/runs?page=${runsPage}&per_page=10&status=FINALIZED`,
      );
      return {
        rows: response.data,
        total: getPaginationTotal(response.metadata, response.data.length),
      };
    },
  });

  const paymentsQuery = useQuery({
    queryKey: ["payroll", "payments", "history"],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollPayment[]>>(
        "/payroll/payments",
      );
      return response.data;
    },
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      if (!payingRun) throw new Error("No payroll run selected.");
      return api.patch<ApiResponse<{ run: PayrollRun; payment: PayrollPayment }>>(
        `/payroll/runs/${payingRun.id}/pay`,
        {
          payment_date: form.payment_date,
          payment_method: form.payment_method,
          bank_reference: form.bank_reference.trim() || null,
          note: form.note.trim() || null,
        },
      );
    },
    onSuccess: () => {
      showSuccess("Manual payment recorded");
      setPayingRun(null);
      setFormError(null);
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "Unable to record payment.";
      setFormError(message);
      showError("Payment recording failed", message);
    },
  });

  const pending = pendingQuery.data?.rows ?? [];
  const pendingTotal = pendingQuery.data?.total ?? 0;
  const payments = useMemo(() => paymentsQuery.data ?? [], [paymentsQuery.data]);
  const visiblePayments = useMemo(
    () => payments.slice((paymentsPage - 1) * 10, paymentsPage * 10),
    [payments, paymentsPage],
  );
  const paidTotal = payments.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0,
  );

  if (authLoading) return null;
  if (!can("payroll.read")) return <AccessDenied />;

  const openPayment = (run: PayrollRun) => {
    setPayingRun(run);
    setForm({
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: "BANK_TRANSFER_MANUAL",
      bank_reference: "",
      note: "",
    });
    setFormError(null);
    setActionError(null);
  };

  const submit = () => {
    if (!form.payment_date) {
      setFormError("Payment date is required.");
      return;
    }
    if (!form.payment_method.trim()) {
      setFormError("Payment method is required.");
      return;
    }
    setFormError(null);
    payMutation.mutate();
  };

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll disbursement"
        title="Payroll payments"
        description="Track finalized payroll that is waiting to be paid and confirm manual payments. This module does not initiate bank transfers."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Awaiting payment" value={pendingTotal} tone="warning" />
        <Kpi label="Payments recorded" value={payments.length} />
        <Kpi label="Total paid" value={<Money value={paidTotal} />} tone="positive" />
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-900 dark:text-sky-200">
        <InfoIcon className="mt-0.5 size-4 shrink-0" />
        <p>
          Payment confirmation is manual. Recording a payment here does not move money;
          it records that your organization has completed the transfer outside this
          system.
        </p>
      </div>

      {actionError && <ErrorNote>{actionError}</ErrorNote>}

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "pending", label: "Finalized", count: pendingTotal },
          { value: "history", label: "Payment history", count: payments.length },
        ]}
      />

      {tab === "pending" ? (
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Finalized payroll</CardTitle>
            <CardDescription>
              Only finalized runs can be paid. The approver who approved a run cannot
              record its payment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Period</TableHead>
                  <TableHead>Finalized</TableHead>
                  <TableHead>Approved by</TableHead>
                  <TableHead className="text-right">Employees</TableHead>
                  <TableHead className="text-right">Net payable</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRow
                  colSpan={6}
                  loading={pendingQuery.isLoading}
                  error={pendingQuery.error?.message}
                  empty={!pending.length}
                  emptyDescription="No finalized payroll is waiting for payment."
                />
                {pending.map((run) => {
                  const ownApproval = run.approved_by === user?.id;
                  return (
                    <TableRow key={run.id}>
                      <TableCell className="pl-4">
                        <div className="font-medium">{run.period?.name ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatPeriod(run.period)}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(run.finalized_at)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {run.approver?.email ?? run.approved_by ?? "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {run.item_count}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        <Money value={run.total_net} />
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        {canPay && !ownApproval ? (
                          <Button size="sm" onClick={() => openPayment(run)}>
                            <BanknoteIcon /> Record payment
                          </Button>
                        ) : ownApproval ? (
                          <span className="text-xs text-muted-foreground">
                            Another user must record payment
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="px-4">
              <Paginator
                page={runsPage}
                perPage={10}
                total={pendingTotal}
                onPageChange={setRunsPage}
              />
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Payment history</CardTitle>
            <CardDescription>
              Manual payment confirmations stored by the backend.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Period</TableHead>
                  <TableHead>Payment date</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Recorded by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRow
                  colSpan={7}
                  loading={paymentsQuery.isLoading}
                  error={paymentsQuery.error?.message}
                  empty={!visiblePayments.length}
                  emptyDescription="No payments have been recorded."
                />
                {visiblePayments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="pl-4">
                      <div className="font-medium">
                        {payment.run?.period?.name ?? "Payroll"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatDate(payment.run?.period?.pay_date)}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(payment.payment_date)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {payment.payment_method}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {payment.bank_reference ?? "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={payment.status} label="Paid" />
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      <Money value={payment.amount} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {payment.recorder?.email ?? payment.recorded_by}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="px-4">
              <Paginator
                page={paymentsPage}
                perPage={10}
                total={payments.length}
                onPageChange={setPaymentsPage}
              />
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(payingRun)} onOpenChange={(open) => !open && setPayingRun(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record manual payroll payment</DialogTitle>
            <DialogDescription>
              Confirm that payment for {payingRun?.period?.name ?? "this run"} has already
              been made outside the system. No bank transfer is initiated here.
            </DialogDescription>
          </DialogHeader>
          {payingRun && (
            <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground uppercase">Employees</p>
                <p className="font-medium">{payingRun.item_count}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase">Net payable</p>
                <Money value={payingRun.total_net} className="font-medium" />
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="payment-date">Payment date</Label>
              <Input
                id="payment-date"
                type="date"
                value={form.payment_date}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    payment_date: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment method</Label>
              <SelectMenu
                value={form.payment_method}
                onChange={(value) =>
                  setForm((current) => ({ ...current, payment_method: value }))
                }
                options={methods}
                ariaLabel="Payment method"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="payment-reference">Bank reference</Label>
              <Input
                id="payment-reference"
                value={form.bank_reference}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    bank_reference: event.target.value,
                  }))
                }
                placeholder="Transfer batch or transaction reference"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="payment-note">Note</Label>
              <Textarea
                id="payment-note"
                value={form.note}
                onChange={(event) =>
                  setForm((current) => ({ ...current, note: event.target.value }))
                }
                rows={2}
                placeholder="Optional operational note"
              />
            </div>
          </div>
          {formError && <ErrorNote>{formError}</ErrorNote>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button onClick={submit} disabled={payMutation.isPending}>
              {payMutation.isPending ? "Recording…" : "Record manual payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
