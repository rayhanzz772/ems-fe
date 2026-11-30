"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";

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
  ErrorNote,
  Kpi,
  PageHeader,
  StatusBadge,
  TableStateRow,
} from "@/components/payroll/ui";
import { useAuth } from "@/hooks/use-auth";
import { showError, showSuccess } from "@/lib/toast";
import { ApiError, api, type ApiResponse } from "@/lib/api";
import {
  formatIDR,
  statusLabel,
  type SalaryComponent,
} from "@/lib/payroll";

type ComponentForm = {
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  calculation_type: SalaryComponent["calculation_type"];
  value: string;
  basis: "BASE" | "GROSS";
  is_taxable: boolean;
  bpjs_scheme: string;
  bpjs_borne_by: "EMPLOYEE" | "COMPANY" | "BOTH";
  bpjs_percentage: string;
  display_order: string;
  status: boolean;
};

const emptyForm: ComponentForm = {
  code: "",
  name: "",
  type: "EARNING",
  calculation_type: "FIXED",
  value: "",
  basis: "BASE",
  is_taxable: false,
  bpjs_scheme: "",
  bpjs_borne_by: "EMPLOYEE",
  bpjs_percentage: "",
  display_order: "0",
  status: true,
};

const typeOptions = [
  { value: "ALL", label: "All types" },
  { value: "EARNING", label: "Earnings" },
  { value: "DEDUCTION", label: "Deductions" },
];

const statusOptions = [
  { value: "ALL", label: "All statuses" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

const calculationOptions: Array<{
  value: SalaryComponent["calculation_type"];
  label: string;
}> = [
  { value: "FIXED", label: "Fixed amount" },
  { value: "PERCENTAGE_OF_BASE", label: "Percentage of base" },
  { value: "PER_HOUR", label: "Per hour" },
  { value: "PER_DAY", label: "Per day" },
  { value: "VARIABLE", label: "Variable" },
  { value: "REGULATED", label: "Regulated (tax/BPJS)" },
];

export default function SalaryComponentsPage() {
  const { loading: authLoading, can } = useAuth();
  const queryClient = useQueryClient();
  const canManage = can("payroll.component.manage");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SalaryComponent | null>(null);
  const [form, setForm] = useState<ComponentForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SalaryComponent | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const componentsQuery = useQuery({
    queryKey: ["payroll", "components", typeFilter, statusFilter],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (typeFilter !== "ALL") params.set("type", typeFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      const response = await api.get<ApiResponse<SalaryComponent[]>>(
        `/payroll/components${params.size ? `?${params.toString()}` : ""}`,
      );
      return response.data;
    },
  });

  const components = useMemo(
    () => componentsQuery.data ?? [],
    [componentsQuery.data],
  );
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return components;
    return components.filter((component) =>
      [component.code, component.name, component.type]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [components, search]);

  const earnings = components.filter((component) => component.type === "EARNING");
  const deductions = components.filter(
    (component) => component.type === "DEDUCTION",
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        type: form.type,
        calculation_type: form.calculation_type,
        value: form.value.trim() === "" ? null : Number(form.value),
        basis:
          form.calculation_type === "PERCENTAGE_OF_BASE" ? form.basis : null,
        is_taxable: form.is_taxable,
        bpjs_scheme: form.bpjs_scheme.trim() || null,
        bpjs_borne_by: form.bpjs_scheme.trim() ? form.bpjs_borne_by : null,
        bpjs_percentage:
          form.bpjs_percentage.trim() === ""
            ? null
            : Number(form.bpjs_percentage),
        display_order: Number(form.display_order) || 0,
        status: form.status,
      };
      if (editing) {
        return api.put<ApiResponse<SalaryComponent>>(
          `/payroll/components/${editing.id}/update`,
          payload,
        );
      }
      return api.post<ApiResponse<SalaryComponent>>(
        "/payroll/components/create",
        payload,
      );
    },
    onSuccess: () => {
      showSuccess(editing ? "Salary component updated" : "Salary component created");
      setFormOpen(false);
      setEditing(null);
      setForm(emptyForm);
      void queryClient.invalidateQueries({ queryKey: ["payroll", "components"] });
    },
    onError: (error) => {
      setFormError(error instanceof Error ? error.message : "Unable to save component.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (component: SalaryComponent) =>
      api.delete<ApiResponse<{ id: string }>>(
        `/payroll/components/${component.id}/delete`,
      ),
    onSuccess: () => {
      showSuccess("Salary component deleted");
      setDeleting(null);
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll", "components"] });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "Unable to delete component.";
      setDeleting(null);
      setActionError(message);
      showError("Delete failed", message);
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (component: SalaryComponent) => {
    setEditing(component);
    setForm({
      code: component.code,
      name: component.name,
      type: component.type,
      calculation_type: component.calculation_type,
      value: component.value ?? "",
      basis: component.basis ?? "BASE",
      is_taxable: component.is_taxable,
      bpjs_scheme: component.bpjs_scheme ?? "",
      bpjs_borne_by: component.bpjs_borne_by ?? "EMPLOYEE",
      bpjs_percentage: component.bpjs_percentage ?? "",
      display_order: String(component.display_order),
      status: component.status,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const submit = () => {
    if (!form.code.trim() || !form.name.trim()) {
      setFormError("Code and name are required.");
      return;
    }
    if (form.value.trim() && Number.isNaN(Number(form.value))) {
      setFormError("Value must be a number.");
      return;
    }
    if (
      form.bpjs_percentage.trim() &&
      (Number.isNaN(Number(form.bpjs_percentage)) ||
        Number(form.bpjs_percentage) < 0 ||
        Number(form.bpjs_percentage) > 100)
    ) {
      setFormError("BPJS percentage must be between 0 and 100.");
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
        eyebrow="Payroll configuration"
        title="Salary components"
        description="Reusable earnings and deductions. Values, taxability and BPJS flags are applied by the backend when payroll is calculated."
        actions={
          canManage && (
            <Button onClick={openCreate}>
              <PlusIcon /> New component
            </Button>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total components" value={components.length} hint="Matching current filters" />
        <Kpi
          label="Earnings"
          value={earnings.length}
          tone="positive"
          hint="Added to gross salary"
        />
        <Kpi
          label="Deductions"
          value={deductions.length}
          tone="negative"
          hint="Subtracted from net salary"
        />
      </div>

      {actionError && <ErrorNote>{actionError}</ErrorNote>}

      <Card>
        <CardHeader className="gap-4 border-b">
          <div>
            <CardTitle>Component directory</CardTitle>
            <CardDescription>
              Fixed amounts, percentages, hourly/day rates and regulated tax or BPJS
              lines.
            </CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search code or name"
                className="pl-8"
                aria-label="Search salary components"
              />
            </div>
            <SelectMenu
              value={typeFilter}
              onChange={setTypeFilter}
              options={typeOptions}
              className="sm:w-40"
              ariaLabel="Filter by component type"
            />
            <SelectMenu
              value={statusFilter}
              onChange={setStatusFilter}
              options={statusOptions}
              className="sm:w-40"
              ariaLabel="Filter by status"
            />
          </div>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Component</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Calculation</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead>Tax / BPJS</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableStateRow
                colSpan={7}
                loading={componentsQuery.isLoading}
                error={componentsQuery.error?.message}
                empty={!filtered.length}
                emptyDescription={
                  search
                    ? "No component matches this search."
                    : "Create the first salary component to build structures."
                }
                action={
                  canManage && !search ? (
                    <Button size="sm" onClick={openCreate}>
                      <PlusIcon /> New component
                    </Button>
                  ) : undefined
                }
              />
              {filtered.map((component) => (
                <TableRow key={component.id}>
                  <TableCell className="pl-4">
                    <div className="font-medium">{component.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">
                      {component.code}
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={component.type} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {statusLabel(component.calculation_type)}
                    {component.basis ? ` · ${component.basis}` : ""}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {component.calculation_type === "PERCENTAGE_OF_BASE" &&
                    component.value !== null
                      ? `${Number(component.value)}%`
                      : component.value !== null
                        ? formatIDR(component.value)
                        : "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {component.is_taxable ? "Taxable" : "Non-taxable"}
                    {component.bpjs_scheme
                      ? ` · ${component.bpjs_scheme} (${component.bpjs_borne_by ?? "—"})`
                      : ""}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={component.status ? "ACTIVE" : "ARCHIVED"}
                      label={component.status ? "Active" : "Inactive"}
                    />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    {canManage && (
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(component)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${component.name}`}
                          onClick={() => setDeleting(component)}
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit salary component" : "New salary component"}
            </DialogTitle>
            <DialogDescription>
              Component values are inputs to the backend payroll engine. No
              calculation is performed in the browser.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="component-code">Code</Label>
              <Input
                id="component-code"
                value={form.code}
                onChange={(event) =>
                  setForm((current) => ({ ...current, code: event.target.value }))
                }
                placeholder="BASIC_SALARY"
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="component-name">Name</Label>
              <Input
                id="component-name"
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
                placeholder="Basic salary"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <SelectMenu
                value={form.type}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    type: value as ComponentForm["type"],
                  }))
                }
                options={[
                  { value: "EARNING", label: "Earning" },
                  { value: "DEDUCTION", label: "Deduction" },
                ]}
                ariaLabel="Component type"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Calculation</Label>
              <SelectMenu
                value={form.calculation_type}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    calculation_type: value as ComponentForm["calculation_type"],
                  }))
                }
                options={calculationOptions}
                ariaLabel="Calculation type"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="component-value">Value</Label>
              <Input
                id="component-value"
                type="number"
                min="0"
                step="0.01"
                value={form.value}
                onChange={(event) =>
                  setForm((current) => ({ ...current, value: event.target.value }))
                }
                placeholder={form.calculation_type === "PERCENTAGE_OF_BASE" ? "5" : "0"}
              />
              <p className="text-xs text-muted-foreground">
                Percentage values use 5 for 5%. Leave blank for variable components.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>Basis</Label>
              <SelectMenu
                value={form.basis}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    basis: value as ComponentForm["basis"],
                  }))
                }
                options={[
                  { value: "BASE", label: "Base salary" },
                  { value: "GROSS", label: "Gross salary" },
                ]}
                disabled={form.calculation_type !== "PERCENTAGE_OF_BASE"}
                ariaLabel="Calculation basis"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="component-order">Display order</Label>
              <Input
                id="component-order"
                type="number"
                min="0"
                value={form.display_order}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    display_order: event.target.value,
                  }))
                }
              />
            </div>
            <div className="flex flex-col justify-end gap-3 pb-1">
              <label className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Taxable earning</span>
                <Switch
                  checked={form.is_taxable}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({ ...current, is_taxable: checked }))
                  }
                />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Active</span>
                <Switch
                  checked={form.status}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({ ...current, status: checked }))
                  }
                />
              </label>
            </div>
          </div>

          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer text-sm font-medium">
              BPJS configuration (optional)
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="component-bpjs-scheme">Scheme</Label>
                <Input
                  id="component-bpjs-scheme"
                  value={form.bpjs_scheme}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      bpjs_scheme: event.target.value,
                    }))
                  }
                  placeholder="KESEHATAN / JHT"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Borne by</Label>
                <SelectMenu
                  value={form.bpjs_borne_by}
                  onChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      bpjs_borne_by: value as ComponentForm["bpjs_borne_by"],
                    }))
                  }
                  options={[
                    { value: "EMPLOYEE", label: "Employee" },
                    { value: "COMPANY", label: "Company" },
                    { value: "BOTH", label: "Both" },
                  ]}
                  ariaLabel="BPJS borne by"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="component-bpjs-percentage">Percentage</Label>
                <Input
                  id="component-bpjs-percentage"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.bpjs_percentage}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      bpjs_percentage: event.target.value,
                    }))
                  }
                  placeholder="1"
                />
              </div>
            </div>
          </details>

          {formError && <ErrorNote>{formError}</ErrorNote>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button onClick={submit} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving…" : editing ? "Save changes" : "Create component"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete salary component?"
        description={
          deleting
            ? `${deleting.name} will be removed. Components already used by a salary structure cannot be deleted; deactivate them instead.`
            : undefined
        }
        confirmLabel="Delete component"
        variant="destructive"
        pending={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting)}
      />
    </main>
  );
}
