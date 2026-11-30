"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  EllipsisVerticalIcon,
  HistoryIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  SearchIcon,
  SlidersHorizontalIcon,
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
import { Paginator } from "@/components/payroll/ui";
import {
  EmptyState,
  ErrorNote,
  Money,
  PageHeader,
  StatusBadge,
  TableStateRow,
} from "@/components/payroll/ui";
import { useAuth } from "@/hooks/use-auth";
import { showError, showSuccess } from "@/lib/toast";
import { ApiError, api, getPaginationTotal, type ApiResponse } from "@/lib/api";
import {
  employeeName,
  formatDate,
  listParams,
  statusLabel,
  type PayrollEmployee,
  type SalaryComponent,
  type SalaryStructure,
} from "@/lib/payroll";

type EmployeeListData =
  | PayrollEmployee[]
  | { items?: PayrollEmployee[]; employees?: PayrollEmployee[] };

type StructureForm = {
  employee_id: string;
  effective_from: string;
  effective_to: string;
  base_salary: string;
  pay_frequency: "MONTHLY" | "WEEKLY" | "DAILY";
  currency: string;
  has_npwp: boolean;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
};

const emptyForm: StructureForm = {
  employee_id: "",
  effective_from: "",
  effective_to: "",
  base_salary: "",
  pay_frequency: "MONTHLY",
  currency: "IDR",
  has_npwp: true,
  status: "ACTIVE",
  bank_name: "",
  bank_account_number: "",
  bank_account_holder: "",
};

const statusOptions = [
  { value: "ALL", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "DRAFT", label: "Draft" },
  { value: "ARCHIVED", label: "Archived" },
];

export default function SalaryStructuresPage() {
  const { loading: authLoading, can } = useAuth();
  const queryClient = useQueryClient();
  const canManage = can("payroll.structure.manage");
  const canReadEmployees = can("employee.read");

  const [page, setPage] = useState(1);
  const [perPage] = useState(10);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SalaryStructure | null>(null);
  const [form, setForm] = useState<StructureForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<SalaryStructure | null>(null);
  const [selectedComponents, setSelectedComponents] = useState<
    Record<string, string>
  >({});
  const [historyFor, setHistoryFor] = useState<SalaryStructure | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const structuresQuery = useQuery({
    queryKey: ["payroll", "structures", page, statusFilter],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<SalaryStructure[]>>(
        `/payroll/structures?${listParams({
          page,
          per_page: perPage,
          status: statusFilter === "ALL" ? undefined : statusFilter,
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

  const componentsQuery = useQuery({
    queryKey: ["payroll", "components", "active"],
    enabled: !authLoading && can("payroll.read") && Boolean(assigning),
    queryFn: async () => {
      const response = await api.get<ApiResponse<SalaryComponent[]>>(
        "/payroll/components?status=true",
      );
      return response.data;
    },
  });

  const historyQuery = useQuery({
    queryKey: ["payroll", "structures", "history", historyFor?.employee_id],
    enabled: Boolean(historyFor),
    queryFn: async () => {
      const response = await api.get<ApiResponse<SalaryStructure[]>>(
        `/payroll/structures/${historyFor!.employee_id}/history`,
      );
      return response.data;
    },
  });

  const rows = useMemo(
    () => structuresQuery.data?.rows ?? [],
    [structuresQuery.data],
  );
  const total = structuresQuery.data?.total ?? 0;
  const employees = employeesQuery.data ?? [];
  const components = componentsQuery.data ?? [];

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((structure) =>
      [employeeName(structure.employee), structure.employee?.employee_code]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [rows, search]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        employee_id: form.employee_id,
        effective_from: form.effective_from,
        effective_to: form.effective_to || null,
        base_salary: Number(form.base_salary),
        currency: form.currency,
        pay_frequency: form.pay_frequency,
        has_npwp: form.has_npwp,
        status: form.status,
        bank_name: form.bank_name.trim() || null,
        bank_account_number: form.bank_account_number.trim() || null,
        bank_account_holder: form.bank_account_holder.trim() || null,
      };
      if (editing) {
        return api.put<ApiResponse<SalaryStructure>>(
          `/payroll/structures/${editing.id}/update`,
          payload,
        );
      }
      return api.post<ApiResponse<SalaryStructure>>(
        "/payroll/structures/create",
        payload,
      );
    },
    onSuccess: () => {
      showSuccess(
        editing ? "Salary structure updated" : "Salary structure created",
      );
      setFormOpen(false);
      setEditing(null);
      setForm(emptyForm);
      void queryClient.invalidateQueries({
        queryKey: ["payroll", "structures"],
      });
    },
    onError: (error) => {
      setFormError(
        error instanceof Error ? error.message : "Unable to save structure.",
      );
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async (structure: SalaryStructure) =>
      api.put<ApiResponse<SalaryStructure>>(
        `/payroll/structures/${structure.id}/update`,
        { status: structure.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE" },
      ),
    onSuccess: () => {
      showSuccess("Structure status updated");
      setActionError(null);
      void queryClient.invalidateQueries({
        queryKey: ["payroll", "structures"],
      });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "Unable to update status.";
      setActionError(message);
      showError("Status update failed", message);
    },
  });

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!assigning) throw new Error("No structure selected.");
      if (!Object.keys(selectedComponents).length) {
        throw new Error("Select at least one salary component.");
      }
      return api.post<ApiResponse<unknown>>(
        `/payroll/structures/${assigning.id}/components`,
        {
          components: Object.entries(selectedComponents).map(
            ([component_id, value_override]) => ({
              component_id,
              value_override:
                value_override.trim() === "" ? null : Number(value_override),
            }),
          ),
        },
      );
    },
    onSuccess: () => {
      showSuccess("Structure components saved");
      setAssigning(null);
      setActionError(null);
      void queryClient.invalidateQueries({
        queryKey: ["payroll", "structures"],
      });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Unable to save components.";
      setActionError(message);
      showError("Component assignment failed", message);
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (structure: SalaryStructure) => {
    setEditing(structure);
    setForm({
      employee_id: structure.employee_id,
      effective_from: structure.effective_from,
      effective_to: structure.effective_to ?? "",
      base_salary: structure.base_salary,
      pay_frequency: structure.pay_frequency as StructureForm["pay_frequency"],
      currency: structure.currency,
      has_npwp: structure.has_npwp,
      status: structure.status,
      bank_name: structure.bank_name ?? "",
      bank_account_number: structure.bank_account_number ?? "",
      bank_account_holder: structure.bank_account_holder ?? "",
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openAssign = (structure: SalaryStructure) => {
    setAssigning(structure);
    setSelectedComponents(
      Object.fromEntries(
        (structure.components ?? []).map((link) => [
          link.component_id,
          link.value_override ?? "",
        ]),
      ),
    );
    setActionError(null);
  };

  const submit = () => {
    if (!form.employee_id || !form.effective_from) {
      setFormError("Employee and effective date are required.");
      return;
    }
    if (!form.base_salary.trim() || Number(form.base_salary) < 0) {
      setFormError("Base salary must be zero or greater.");
      return;
    }
    if (form.effective_to && form.effective_to < form.effective_from) {
      setFormError("End date cannot be before effective date.");
      return;
    }
    setFormError(null);
    saveMutation.mutate();
  };

  if (authLoading) return null;
  if (!can("payroll.read")) return <AccessDenied />;

  const errorMessage = structuresQuery.error?.message ?? actionError;

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll configuration"
        title="Salary structures"
        description="Effective-dated salary and component assignments. Overlapping ranges are rejected by the backend."
        actions={
          canManage && (
            <Button onClick={openCreate}>
              <PlusIcon /> New structure
            </Button>
          )
        }
      />

      {errorMessage && <ErrorNote>{errorMessage}</ErrorNote>}

      <Card>
        <CardHeader className="gap-4 border-b">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>Employee structures</CardTitle>
              <CardDescription>
                Base salary, NPWP status and assigned earnings/deductions.
              </CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search employees"
                  className="pl-8 sm:w-56"
                  aria-label="Search salary structures"
                />
              </div>
              <SelectMenu
                value={statusFilter}
                onChange={(value) => {
                  setStatusFilter(value);
                  setPage(1);
                }}
                options={statusOptions}
                className="sm:w-40"
                ariaLabel="Filter by structure status"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 px-0">
          <Table className="min-w-[960px]">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-14 pl-4 text-center">
                  No.
                </TableHead>
                <TableHead scope="col" className="w-[24%] pl-4">
                  Employee
                </TableHead>
                <TableHead scope="col" className="w-36 text-right">
                  Base salary
                </TableHead>
                <TableHead scope="col" className="w-44">
                  Effective period
                </TableHead>
                <TableHead scope="col" className="w-28">
                  Components
                </TableHead>
                <TableHead scope="col" className="w-32">
                  NPWP
                </TableHead>
                <TableHead scope="col" className="w-28">
                  Status
                </TableHead>
                <TableHead scope="col" className="w-20 pr-4 text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableStateRow
                colSpan={8}
                loading={structuresQuery.isLoading}
                error={structuresQuery.error?.message}
                empty={!filtered.length}
                emptyDescription={
                  search
                    ? "No structure matches this employee search."
                    : "Create an active structure before generating payroll."
                }
                action={
                  canManage && !search ? (
                    <Button size="sm" onClick={openCreate}>
                      <PlusIcon /> New structure
                    </Button>
                  ) : undefined
                }
              />
              {filtered.map((structure, index) => (
                <TableRow key={structure.id}>
                  <TableCell className="pl-4 text-center tabular-nums text-muted-foreground">
                    {(page - 1) * perPage + index + 1}
                  </TableCell>
                  <TableCell className="pl-4">
                    <div className="font-medium">
                      {employeeName(structure.employee)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {structure.employee?.employee_code ??
                        structure.employee_id}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={structure.base_salary} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(structure.effective_from)} –{" "}
                    {structure.effective_to
                      ? formatDate(structure.effective_to)
                      : "open"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {structure.components?.length ?? 0} assigned
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {structure.has_npwp ? "Registered" : "Not registered"}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={structure.status} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label={`Actions for ${employeeName(structure.employee)}`}
                        render={<Button variant="ghost" size="icon-sm" />}
                      >
                        <EllipsisVerticalIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        {canManage && (
                          <>
                            <DropdownMenuItem
                              onClick={() => openEdit(structure)}
                            >
                              <PencilIcon />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openAssign(structure)}
                            >
                              <SlidersHorizontalIcon />
                              Assign components
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={toggleMutation.isPending}
                              onClick={() => toggleMutation.mutate(structure)}
                            >
                              <PowerIcon />
                              {structure.status === "ACTIVE"
                                ? "Deactivate"
                                : "Activate"}
                            </DropdownMenuItem>
                          </>
                        )}
                        <DropdownMenuItem
                          onClick={() => setHistoryFor(structure)}
                        >
                          <HistoryIcon />
                          View history
                        </DropdownMenuItem>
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit salary structure" : "New salary structure"}
            </DialogTitle>
            <DialogDescription>
              Only one active structure may cover a date range for an employee.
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
                  disabled={Boolean(editing)}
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
                  disabled={Boolean(editing)}
                  className="font-mono"
                />
              )}
              {!canReadEmployees && (
                <p className="text-xs text-muted-foreground">
                  Employee directory is not available for this account; enter
                  the employee ID directly.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="structure-from">Effective from</Label>
              <Input
                id="structure-from"
                type="date"
                value={form.effective_from}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    effective_from: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="structure-to">Effective to</Label>
              <Input
                id="structure-to"
                type="date"
                value={form.effective_to}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    effective_to: event.target.value,
                  }))
                }
              />
              <p className="text-xs text-muted-foreground">
                Leave blank for ongoing.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="structure-salary">Base salary</Label>
              <Input
                id="structure-salary"
                type="number"
                min="0"
                step="0.01"
                value={form.base_salary}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    base_salary: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Pay frequency</Label>
              <SelectMenu
                value={form.pay_frequency}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    pay_frequency: value as StructureForm["pay_frequency"],
                  }))
                }
                options={[
                  { value: "MONTHLY", label: "Monthly" },
                  { value: "WEEKLY", label: "Weekly" },
                  { value: "DAILY", label: "Daily" },
                ]}
                ariaLabel="Pay frequency"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <SelectMenu
                value={form.status}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    status: value as StructureForm["status"],
                  }))
                }
                options={[
                  { value: "ACTIVE", label: "Active" },
                  { value: "DRAFT", label: "Draft" },
                  { value: "ARCHIVED", label: "Archived" },
                ]}
                ariaLabel="Structure status"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex w-full items-center justify-between gap-3 rounded-lg border p-2.5">
                <span className="text-sm font-medium">Has NPWP</span>
                <Switch
                  checked={form.has_npwp}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({ ...current, has_npwp: checked }))
                  }
                />
              </label>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3 text-sm sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground uppercase">
                Configuration preview
              </p>
              <p className="mt-1">
                Base salary <Money value={form.base_salary || 0} /> ·{" "}
                {form.pay_frequency.toLowerCase()} ·{" "}
                {form.effective_from
                  ? `from ${form.effective_from}`
                  : "effective date not set"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Assigned earnings and deductions appear after saving. Official
                payroll values are calculated only by the backend.
              </p>
            </div>
          </div>

          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer text-sm font-medium">
              Rekening bank (opsional)
            </summary>
            <p className="mt-2 text-xs text-muted-foreground">
              Disimpan di struktur gaji dan dibekukan ke payroll saat run
              dihitung. Mengubah rekening di sini tidak mengubah run yang sudah
              ada — recalculate run (DRAFT/CALCULATED/REJECTED/REOPENED) agar
              snapshot-nya ikut terbaru.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="structure-bank">Bank Name</Label>
                <Input
                  id="structure-bank"
                  value={form.bank_name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      bank_name: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="structure-account">Bank Account Number</Label>
                <Input
                  id="structure-account"
                  value={form.bank_account_number}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      bank_account_number: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="structure-holder">Account Holder</Label>
                <Input
                  id="structure-holder"
                  value={form.bank_account_holder}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      bank_account_holder: event.target.value,
                    }))
                  }
                />
              </div>
            </div>
          </details>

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
                  : "Create structure"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(assigning)}
        onOpenChange={(open) => !open && setAssigning(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Assign salary components</DialogTitle>
            <DialogDescription>
              {assigning
                ? `${employeeName(assigning.employee)} · saving replaces the full component set for this structure.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {componentsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading components…</p>
          ) : components.length ? (
            <div className="space-y-2">
              {components.map((component) => {
                const selected = component.id in selectedComponents;
                return (
                  <div key={component.id} className="rounded-lg border p-3">
                    <label className="flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {component.name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {statusLabel(component.type)} ·{" "}
                          {statusLabel(component.calculation_type)}
                          {component.value !== null
                            ? ` · ${Number(component.value)}${component.calculation_type === "PERCENTAGE_OF_BASE" ? "%" : ""}`
                            : ""}
                        </span>
                      </span>
                      <Switch
                        checked={selected}
                        onCheckedChange={(checked) => {
                          setSelectedComponents((current) => {
                            if (!checked) {
                              const next = { ...current };
                              delete next[component.id];
                              return next;
                            }
                            return { ...current, [component.id]: "" };
                          });
                        }}
                      />
                    </label>
                    {selected && (
                      <div className="mt-2 flex items-center gap-2">
                        <Label
                          htmlFor={`override-${component.id}`}
                          className="shrink-0 text-xs"
                        >
                          Value override
                        </Label>
                        <Input
                          id={`override-${component.id}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={selectedComponents[component.id]}
                          onChange={(event) =>
                            setSelectedComponents((current) => ({
                              ...current,
                              [component.id]: event.target.value,
                            }))
                          }
                          placeholder="Use component default"
                          className="h-8"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              compact
              title="No active components"
              description="Create and activate salary components first."
            />
          )}
          {actionError && <ErrorNote>{actionError}</ErrorNote>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              onClick={() => assignMutation.mutate()}
              disabled={
                assignMutation.isPending ||
                componentsQuery.isLoading ||
                !Object.keys(selectedComponents).length
              }
            >
              {assignMutation.isPending ? "Saving…" : "Save assignments"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(historyFor)}
        onOpenChange={(open) => !open && setHistoryFor(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Structure history</DialogTitle>
            <DialogDescription>
              {historyFor ? employeeName(historyFor.employee) : ""}
            </DialogDescription>
          </DialogHeader>
          {historyQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading history…</p>
          ) : historyQuery.data?.length ? (
            <div className="space-y-2">
              {historyQuery.data.map((structure) => (
                <div
                  key={structure.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {formatDate(structure.effective_from)} –{" "}
                      {structure.effective_to
                        ? formatDate(structure.effective_to)
                        : "open"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {structure.components?.length ?? 0} components · NPWP{" "}
                      {structure.has_npwp ? "yes" : "no"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Money value={structure.base_salary} className="text-sm" />
                    <StatusBadge status={structure.status} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState compact title="No history" />
          )}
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
