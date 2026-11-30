"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightIcon,
  CalendarPlusIcon,
  EllipsisVerticalIcon,
  LockIcon,
  LockOpenIcon,
  PencilIcon,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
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
  PageHeader,
  Paginator,
  StatusBadge,
  TableStateRow,
} from "@/components/payroll/ui";
import { useAuth } from "@/hooks/use-auth";
import { showError, showSuccess } from "@/lib/toast";
import { ApiError, api, getPaginationTotal, type ApiResponse } from "@/lib/api";
import { formatDate, listParams, type PayPeriod } from "@/lib/payroll";

type PeriodForm = {
  name: string;
  start_date: string;
  end_date: string;
  pay_date: string;
  note: string;
};

const emptyForm: PeriodForm = {
  name: "",
  start_date: "",
  end_date: "",
  pay_date: "",
  note: "",
};

const statusOptions = [
  { value: "ALL", label: "All statuses" },
  { value: "OPEN", label: "Open" },
  { value: "CLOSED", label: "Closed" },
];

export default function PayrollPeriodsPage() {
  const { loading: authLoading, can } = useAuth();
  const queryClient = useQueryClient();
  const canManage = can("payroll.period.manage");

  const [page, setPage] = useState(1);
  const [perPage] = useState(10);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [yearFilter, setYearFilter] = useState("ALL");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PayPeriod | null>(null);
  const [form, setForm] = useState<PeriodForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<PayPeriod | null>(null);

  const periodsQuery = useQuery({
    queryKey: ["payroll", "periods", page, statusFilter, yearFilter],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayPeriod[]>>(
        `/payroll/periods?${listParams({
          page,
          per_page: perPage,
          status: statusFilter === "ALL" ? undefined : statusFilter,
          year: yearFilter === "ALL" ? undefined : yearFilter,
        })}`,
      );
      return {
        rows: response.data,
        total: getPaginationTotal(response.metadata, response.data.length),
      };
    },
  });

  const rows = periodsQuery.data?.rows ?? [];
  const total = periodsQuery.data?.total ?? 0;
  const openCount = rows.filter((period) => period.status === "OPEN").length;
  const closedCount = rows.filter(
    (period) => period.status === "CLOSED",
  ).length;

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, index) => String(current + 1 - index));
  }, []);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        start_date: form.start_date,
        end_date: form.end_date,
        pay_date: form.pay_date,
        note: form.note.trim() || null,
      };
      if (editing) {
        return api.put<ApiResponse<PayPeriod>>(
          `/payroll/periods/${editing.id}/update`,
          payload,
        );
      }
      return api.post<ApiResponse<PayPeriod>>(
        "/payroll/periods/create",
        payload,
      );
    },
    onSuccess: () => {
      showSuccess(
        editing ? "Payroll period updated" : "Payroll period created",
      );
      setFormOpen(false);
      setEditing(null);
      setForm(emptyForm);
      void queryClient.invalidateQueries({ queryKey: ["payroll", "periods"] });
      void queryClient.invalidateQueries({
        queryKey: ["payroll", "reports"],
      });
    },
    onError: (error) => {
      setFormError(
        error instanceof Error ? error.message : "Unable to save period.",
      );
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (period: PayPeriod) =>
      api.patch<ApiResponse<PayPeriod>>(
        `/payroll/periods/${period.id}/status`,
        { status: period.status === "OPEN" ? "CLOSED" : "OPEN" },
      ),
    onSuccess: () => {
      showSuccess("Period status updated");
      setStatusTarget(null);
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll", "periods"] });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "Unable to update status.";
      setStatusTarget(null);
      setActionError(message);
      showError("Status update failed", message);
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (period: PayPeriod) => {
    setEditing(period);
    setForm({
      name: period.name,
      start_date: period.start_date,
      end_date: period.end_date,
      pay_date: period.pay_date,
      note: period.note ?? "",
    });
    setFormError(null);
    setFormOpen(true);
  };

  const submit = () => {
    if (
      !form.name.trim() ||
      !form.start_date ||
      !form.end_date ||
      !form.pay_date
    ) {
      setFormError("Name, start date, end date and pay date are required.");
      return;
    }
    if (form.end_date < form.start_date) {
      setFormError("End date cannot be before start date.");
      return;
    }
    setFormError(null);
    saveMutation.mutate();
  };

  if (authLoading) return null;
  if (!can("payroll.read")) return <AccessDenied />;

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll operations"
        title="Payroll periods"
        description="Periods define the attendance window and payment date. Duplicate or invalid date ranges are rejected by the backend."
        actions={
          canManage && (
            <Button onClick={openCreate}>
              <CalendarPlusIcon /> New period
            </Button>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Periods on this page" value={rows.length} />
        <Kpi label="Open" value={openCount} tone="warning" />
        <Kpi label="Closed" value={closedCount} />
      </div>

      {actionError && <ErrorNote>{actionError}</ErrorNote>}

      <Card>
        <CardHeader className="gap-4 border-b">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>Period directory</CardTitle>
              <CardDescription>
                Close a period only after its attendance summary is complete.
              </CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <SelectMenu
                value={yearFilter}
                onChange={(value) => {
                  setYearFilter(value);
                  setPage(1);
                }}
                options={[
                  { value: "ALL", label: "All years" },
                  ...years.map((year) => ({ value: year, label: year })),
                ]}
                className="sm:w-32"
                ariaLabel="Filter by year"
              />
              <SelectMenu
                value={statusFilter}
                onChange={(value) => {
                  setStatusFilter(value);
                  setPage(1);
                }}
                options={statusOptions}
                className="sm:w-40"
                ariaLabel="Filter by period status"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Period</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>End</TableHead>
                <TableHead>Pay date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Note</TableHead>
                <TableHead className="pr-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableStateRow
                colSpan={7}
                loading={periodsQuery.isLoading}
                error={periodsQuery.error?.message}
                empty={!rows.length}
                emptyDescription="Create a payroll period to start processing."
                action={
                  canManage ? (
                    <Button size="sm" onClick={openCreate}>
                      <CalendarPlusIcon /> New period
                    </Button>
                  ) : undefined
                }
              />
              {rows.map((period) => (
                <TableRow key={period.id}>
                  <TableCell className="pl-4 font-medium">
                    {period.name}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(period.start_date)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(period.end_date)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(period.pay_date)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={period.status} />
                  </TableCell>
                  <TableCell className="max-w-[240px] truncate text-xs text-muted-foreground">
                    {period.note ?? "—"}
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label={`Actions for ${period.name}`}
                        render={<Button variant="ghost" size="icon-sm" />}
                      >
                        <EllipsisVerticalIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuItem
                          render={
                            <Link
                              href={`/payroll/processing?period=${period.id}`}
                            />
                          }
                        >
                          <ArrowRightIcon />
                          Process
                        </DropdownMenuItem>
                        {canManage && (
                          <>
                            <DropdownMenuItem
                              onClick={() => openEdit(period)}
                            >
                              <PencilIcon />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => setStatusTarget(period)}
                            >
                              {period.status === "OPEN" ? (
                                <LockIcon />
                              ) : (
                                <LockOpenIcon />
                              )}
                              {period.status === "OPEN" ? "Close" : "Reopen"}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="px-4">
            <Paginator
              page={page}
              perPage={perPage}
              total={total}
              onPageChange={setPage}
            />
          </div>
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit payroll period" : "New payroll period"}
            </DialogTitle>
            <DialogDescription>
              The backend rejects duplicate date ranges and invalid dates.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="period-name">Name</Label>
              <Input
                id="period-name"
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Payroll November 2026"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="period-start">Start date</Label>
              <Input
                id="period-start"
                type="date"
                value={form.start_date}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    start_date: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="period-end">End date</Label>
              <Input
                id="period-end"
                type="date"
                value={form.end_date}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    end_date: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="period-pay">Pay date</Label>
              <Input
                id="period-pay"
                type="date"
                value={form.pay_date}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    pay_date: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="period-note">Note</Label>
              <Textarea
                id="period-note"
                value={form.note}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    note: event.target.value,
                  }))
                }
                rows={3}
                placeholder="Optional operational note"
              />
            </div>
          </div>
          {formError && <ErrorNote>{formError}</ErrorNote>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button onClick={submit} disabled={saveMutation.isPending}>
              {saveMutation.isPending
                ? "Saving…"
                : editing
                  ? "Save changes"
                  : "Create period"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => !open && setStatusTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {statusTarget?.status === "OPEN"
                ? "Close payroll period?"
                : "Reopen payroll period?"}
            </DialogTitle>
            <DialogDescription>
              {statusTarget?.status === "OPEN"
                ? "Closing prevents new attendance changes for this window. Payroll generation requires a closed attendance summary."
                : "Reopening allows attendance changes again. Existing payroll runs are not recalculated automatically."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              onClick={() =>
                statusTarget && statusMutation.mutate(statusTarget)
              }
              disabled={statusMutation.isPending}
            >
              {statusMutation.isPending
                ? "Updating…"
                : statusTarget?.status === "OPEN"
                  ? "Close period"
                  : "Reopen period"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
