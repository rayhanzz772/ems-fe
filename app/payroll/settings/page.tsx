"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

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
  PageHeader,
  StatusBadge,
  TableStateRow,
  Tabs,
} from "@/components/payroll/ui";
import { useAuth } from "@/hooks/use-auth";
import { showError, showSuccess } from "@/lib/toast";
import { ApiError, api, type ApiResponse } from "@/lib/api";
import {
  formatDate,
  type PayrollConfiguration,
  type PayrollRegulation,
} from "@/lib/payroll";

const dayLabels: Array<{ value: number; label: string }> = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
];

type ConfigForm = {
  name: string;
  pay_frequency: "MONTHLY" | "WEEKLY" | "DAILY";
  cutoff_day: string;
  currency: string;
  standard_working_hours: string;
  working_days: number[];
  overtime_enabled: boolean;
  overtime_component_code: string;
  holiday_overtime_component_code: string;
  unpaid_leave_component_code: string;
  unpaid_leave_type_codes: string;
  enable_late_deduction: boolean;
  late_deduction_per_minute: string;
  rounding_mode: "HALF_UP" | "HALF_EVEN";
  status: boolean;
};

type RegulationForm = {
  kind: "PPH21" | "BPJS";
  effective_from: string;
  source_label: string;
  source_url: string;
  note: string;
  status: boolean;
  config: string;
};

const regulationSample: Record<"PPH21" | "BPJS", string> = {
  PPH21: JSON.stringify(
    {
      method: "TER",
      tables: [
        {
          npwp: true,
          brackets: [
            { up_to: 5000000, rate: 0 },
            { up_to: null, rate: 5 },
          ],
        },
      ],
    },
    null,
    2,
  ),
  BPJS: JSON.stringify(
    {
      schemes: [
        {
          code: "KESEHATAN",
          employee_percentage: 1,
          company_percentage: 2,
          salary_basis: "BASE",
          cap: "12000000",
        },
      ],
    },
    null,
    2,
  ),
};

const emptyRegulation: RegulationForm = {
  kind: "PPH21",
  effective_from: "",
  source_label: "",
  source_url: "",
  note: "",
  status: true,
  config: regulationSample.PPH21,
};

function toConfigForm(config: PayrollConfiguration): ConfigForm {
  return {
    name: config.name,
    pay_frequency: config.pay_frequency,
    cutoff_day: String(config.cutoff_day),
    currency: config.currency,
    standard_working_hours: String(config.standard_working_hours),
    working_days: config.working_days ?? [],
    overtime_enabled: config.overtime_enabled,
    overtime_component_code: config.overtime_component_code ?? "",
    holiday_overtime_component_code:
      config.holiday_overtime_component_code ?? "",
    unpaid_leave_component_code: config.unpaid_leave_component_code ?? "",
    unpaid_leave_type_codes: (config.unpaid_leave_type_codes ?? []).join(", "),
    enable_late_deduction: config.enable_late_deduction,
    late_deduction_per_minute: config.late_deduction_per_minute,
    rounding_mode: config.rounding_mode,
    status: config.status,
  };
}

export default function PayrollSettingsPage() {
  const { loading: authLoading, can } = useAuth();
  const queryClient = useQueryClient();
  const canManage = can("payroll.config.manage");

  const [tab, setTab] = useState("config");
  const [configDraft, setConfigDraft] = useState<ConfigForm | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const [regulationOpen, setRegulationOpen] = useState(false);
  const [editingRegulation, setEditingRegulation] =
    useState<PayrollRegulation | null>(null);
  const [regulationForm, setRegulationForm] =
    useState<RegulationForm>(emptyRegulation);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingRegulation, setDeletingRegulation] =
    useState<PayrollRegulation | null>(null);

  const configQuery = useQuery({
    queryKey: ["payroll", "configurations"],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollConfiguration[]>>(
        "/payroll/configurations",
      );
      return response.data;
    },
  });

  const regulationsQuery = useQuery({
    queryKey: ["payroll", "regulations"],
    enabled: !authLoading && can("payroll.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<PayrollRegulation[]>>(
        "/payroll/regulations",
      );
      return response.data;
    },
  });

  const config = configQuery.data?.[0] ?? null;
  const form = configDraft ?? (config ? toConfigForm(config) : null);

  const saveConfigMutation = useMutation({
    mutationFn: async () => {
      if (!config || !form) throw new Error("Payroll configuration is not loaded.");
      return api.put<ApiResponse<PayrollConfiguration>>(
        `/payroll/configurations/${config.id}/update`,
        {
          name: form.name.trim(),
          pay_frequency: form.pay_frequency,
          cutoff_day: Number(form.cutoff_day),
          currency: form.currency,
          standard_working_hours: Number(form.standard_working_hours),
          working_days: form.working_days,
          overtime_enabled: form.overtime_enabled,
          overtime_component_code: form.overtime_component_code.trim() || null,
          holiday_overtime_component_code:
            form.holiday_overtime_component_code.trim() || null,
          unpaid_leave_component_code:
            form.unpaid_leave_component_code.trim() || null,
          unpaid_leave_type_codes: form.unpaid_leave_type_codes
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          enable_late_deduction: form.enable_late_deduction,
          late_deduction_per_minute: Number(form.late_deduction_per_minute),
          rounding_mode: form.rounding_mode,
          status: form.status,
        },
      );
    },
    onSuccess: () => {
      showSuccess("Payroll configuration updated");
      setConfirmSave(false);
      setConfigDraft(null);
      setActionError(null);
      void queryClient.invalidateQueries({
        queryKey: ["payroll", "configurations"],
      });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "Unable to save configuration.";
      setConfirmSave(false);
      setActionError(message);
      showError("Configuration save failed", message);
    },
  });

  const saveRegulationMutation = useMutation({
    mutationFn: async () => {
      const parsed = JSON.parse(regulationForm.config) as Record<string, unknown>;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Configuration must be a JSON object.");
      }
      const payload = {
        kind: regulationForm.kind,
        effective_from: regulationForm.effective_from,
        source_label: regulationForm.source_label.trim(),
        source_url: regulationForm.source_url.trim() || null,
        note: regulationForm.note.trim() || null,
        status: regulationForm.status,
        config: parsed,
      };
      if (editingRegulation) {
        return api.put<ApiResponse<PayrollRegulation>>(
          `/payroll/regulations/${editingRegulation.id}/update`,
          payload,
        );
      }
      return api.post<ApiResponse<PayrollRegulation>>(
        "/payroll/regulations/create",
        payload,
      );
    },
    onSuccess: () => {
      showSuccess(
        editingRegulation ? "Payroll regulation updated" : "Payroll regulation created",
      );
      setRegulationOpen(false);
      setEditingRegulation(null);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll", "regulations"] });
    },
    onError: (error) => {
      setFormError(
        error instanceof ApiError
          ? error.message
          : error instanceof SyntaxError
            ? "Configuration is not valid JSON."
            : error instanceof Error
              ? error.message
              : "Unable to save regulation.",
      );
    },
  });

  const deleteRegulationMutation = useMutation({
    mutationFn: async (regulation: PayrollRegulation) =>
      api.delete<ApiResponse<{ id: string }>>(
        `/payroll/regulations/${regulation.id}/delete`,
      ),
    onSuccess: () => {
      showSuccess("Payroll regulation deleted");
      setDeletingRegulation(null);
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll", "regulations"] });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "Unable to delete regulation.";
      setDeletingRegulation(null);
      setActionError(message);
      showError("Delete failed", message);
    },
  });

  if (authLoading) return null;
  if (!can("payroll.read")) return <AccessDenied />;

  const openRegulation = (regulation?: PayrollRegulation) => {
    if (regulation) {
      setEditingRegulation(regulation);
      setRegulationForm({
        kind: regulation.kind,
        effective_from: regulation.effective_from,
        source_label: regulation.source_label,
        source_url: regulation.source_url ?? "",
        note: regulation.note ?? "",
        status: regulation.status,
        config: JSON.stringify(regulation.config, null, 2),
      });
    } else {
      setEditingRegulation(null);
      setRegulationForm(emptyRegulation);
    }
    setFormError(null);
    setRegulationOpen(true);
  };

  const submitRegulation = () => {
    if (!regulationForm.effective_from || !regulationForm.source_label.trim()) {
      setFormError("Effective date and source label are required.");
      return;
    }
    try {
      JSON.parse(regulationForm.config);
    } catch {
      setFormError("Configuration is not valid JSON.");
      return;
    }
    setFormError(null);
    saveRegulationMutation.mutate();
  };

  const updateForm = (patch: Partial<ConfigForm>) =>
    setConfigDraft((current) => ({ ...(current ?? form!), ...patch }));

  const regulations = regulationsQuery.data ?? [];

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <PageHeader
        eyebrow="Payroll administration"
        title="Payroll settings"
        description="Global calculation configuration and versioned PPh 21 / BPJS regulations. The backend freezes the selected version into each payslip."
      />

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "config", label: "Configuration" },
          { value: "regulations", label: "Regulations" },
        ]}
      />

      {actionError && <ErrorNote>{actionError}</ErrorNote>}

      {tab === "config" && (
        <Card>
          <CardHeader className="flex-row items-start justify-between border-b">
            <div>
              <CardTitle>Payroll calculation configuration</CardTitle>
              <CardDescription>
                These values affect future payroll calculations. Finalized payslips keep
                their original snapshots.
              </CardDescription>
            </div>
            {canManage && form && (
              <Button
                onClick={() => setConfirmSave(true)}
                disabled={saveConfigMutation.isPending}
              >
                Save changes
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {configQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading configuration…</p>
            ) : configQuery.error ? (
              <ErrorNote>{configQuery.error.message}</ErrorNote>
            ) : !form || !config ? (
              <p className="text-sm text-muted-foreground">
                No payroll configuration is available. The backend must seed a global
                DEFAULT configuration before payroll can run.
              </p>
            ) : (
              <div className="space-y-6">
                {!canManage && (
                  <p className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                    Read-only view. Changing payroll configuration requires the
                    payroll.config.manage permission.
                  </p>
                )}
                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="config-name">Configuration name</Label>
                    <Input
                      id="config-name"
                      value={form.name}
                      disabled={!canManage}
                      onChange={(event) => updateForm({ name: event.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Pay frequency</Label>
                    <SelectMenu
                      value={form.pay_frequency}
                      onChange={(value) =>
                        updateForm({
                          pay_frequency: value as ConfigForm["pay_frequency"],
                        })
                      }
                      options={[
                        { value: "MONTHLY", label: "Monthly" },
                        { value: "WEEKLY", label: "Weekly" },
                        { value: "DAILY", label: "Daily" },
                      ]}
                      disabled={!canManage}
                      ariaLabel="Pay frequency"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Rounding mode</Label>
                    <SelectMenu
                      value={form.rounding_mode}
                      onChange={(value) =>
                        updateForm({
                          rounding_mode: value as ConfigForm["rounding_mode"],
                        })
                      }
                      options={[
                        { value: "HALF_UP", label: "Half up" },
                        { value: "HALF_EVEN", label: "Half even (banker's)" },
                      ]}
                      disabled={!canManage}
                      ariaLabel="Rounding mode"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="config-cutoff">Cutoff day</Label>
                    <Input
                      id="config-cutoff"
                      type="number"
                      min="1"
                      max="31"
                      value={form.cutoff_day}
                      disabled={!canManage}
                      onChange={(event) =>
                        updateForm({ cutoff_day: event.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="config-hours">Standard working hours</Label>
                    <Input
                      id="config-hours"
                      type="number"
                      min="1"
                      step="0.5"
                      value={form.standard_working_hours}
                      disabled={!canManage}
                      onChange={(event) =>
                        updateForm({ standard_working_hours: event.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="config-currency">Currency</Label>
                    <Input
                      id="config-currency"
                      value={form.currency}
                      disabled={!canManage}
                      onChange={(event) =>
                        updateForm({ currency: event.target.value.toUpperCase() })
                      }
                      maxLength={3}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Working days</Label>
                  <div className="flex flex-wrap gap-3">
                    {dayLabels.map((day) => (
                      <label
                        key={day.value}
                        className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                      >
                        <Switch
                          checked={form.working_days.includes(day.value)}
                          disabled={!canManage}
                          onCheckedChange={(checked) =>
                            updateForm({
                              working_days: checked
                                ? [...form.working_days, day.value].sort()
                                : form.working_days.filter(
                                    (value) => value !== day.value,
                                  ),
                            })
                          }
                        />
                        {day.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-3 rounded-lg border p-3">
                    <label className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">Overtime enabled</span>
                      <Switch
                        checked={form.overtime_enabled}
                        disabled={!canManage}
                        onCheckedChange={(checked) =>
                          updateForm({ overtime_enabled: checked })
                        }
                      />
                    </label>
                    <div className="space-y-1.5">
                      <Label htmlFor="config-overtime-code">Overtime component code</Label>
                      <Input
                        id="config-overtime-code"
                        value={form.overtime_component_code}
                        disabled={!canManage}
                        onChange={(event) =>
                          updateForm({ overtime_component_code: event.target.value })
                        }
                        placeholder="OVERTIME"
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="config-holiday-code">
                        Holiday overtime component code
                      </Label>
                      <Input
                        id="config-holiday-code"
                        value={form.holiday_overtime_component_code}
                        disabled={!canManage}
                        onChange={(event) =>
                          updateForm({
                            holiday_overtime_component_code: event.target.value,
                          })
                        }
                        className="font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 rounded-lg border p-3">
                    <label className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">Late deduction enabled</span>
                      <Switch
                        checked={form.enable_late_deduction}
                        disabled={!canManage}
                        onCheckedChange={(checked) =>
                          updateForm({ enable_late_deduction: checked })
                        }
                      />
                    </label>
                    <div className="space-y-1.5">
                      <Label htmlFor="config-late-rate">
                        Late deduction per minute
                      </Label>
                      <Input
                        id="config-late-rate"
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.late_deduction_per_minute}
                        disabled={!canManage}
                        onChange={(event) =>
                          updateForm({
                            late_deduction_per_minute: event.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="config-unpaid-component">
                        Unpaid leave component code
                      </Label>
                      <Input
                        id="config-unpaid-component"
                        value={form.unpaid_leave_component_code}
                        disabled={!canManage}
                        onChange={(event) =>
                          updateForm({
                            unpaid_leave_component_code: event.target.value,
                          })
                        }
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="config-unpaid-types">
                        Unpaid leave type names
                      </Label>
                      <Input
                        id="config-unpaid-types"
                        value={form.unpaid_leave_type_codes}
                        disabled={!canManage}
                        onChange={(event) =>
                          updateForm({
                            unpaid_leave_type_codes: event.target.value,
                          })
                        }
                        placeholder="Unpaid leave, Leave without pay"
                      />
                      <p className="text-xs text-muted-foreground">
                        Comma-separated leave type names, matched by the backend.
                      </p>
                    </div>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <span className="text-sm font-medium">Configuration active</span>
                  <Switch
                    checked={form.status}
                    disabled={!canManage}
                    onCheckedChange={(checked) => updateForm({ status: checked })}
                  />
                </label>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "regulations" && (
        <Card>
          <CardHeader className="gap-3 border-b">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle>Tax and BPJS regulations</CardTitle>
                <CardDescription>
                  Versioned rules selected by effective date. Payroll cannot calculate
                  regulated components without a PPh 21 regulation.
                </CardDescription>
              </div>
              {canManage && (
                <Button onClick={() => openRegulation()}>
                  <PlusIcon /> New regulation
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Kind</TableHead>
                  <TableHead>Effective from</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableStateRow
                  colSpan={6}
                  loading={regulationsQuery.isLoading}
                  error={regulationsQuery.error?.message}
                  empty={!regulations.length}
                  emptyDescription="Create the PPh 21 regulation before running payroll."
                  action={
                    canManage ? (
                      <Button size="sm" onClick={() => openRegulation()}>
                        <PlusIcon /> New regulation
                      </Button>
                    ) : undefined
                  }
                />
                {regulations.map((regulation) => (
                  <TableRow key={regulation.id}>
                    <TableCell className="pl-4">
                      <span className="font-mono text-xs font-medium">
                        {regulation.kind}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatDate(regulation.effective_from)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {regulation.source_label}
                      {regulation.source_url && (
                        <a
                          href={regulation.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-1 text-primary underline-offset-4 hover:underline"
                        >
                          source
                        </a>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={regulation.status ? "ACTIVE" : "ARCHIVED"}
                        label={regulation.status ? "Active" : "Inactive"}
                      />
                    </TableCell>
                    <TableCell className="max-w-[260px] truncate text-xs text-muted-foreground">
                      {regulation.note ?? "—"}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      {canManage && (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${regulation.kind} regulation`}
                            onClick={() => openRegulation(regulation)}
                          >
                            <PencilIcon />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${regulation.kind} regulation`}
                            onClick={() => setDeletingRegulation(regulation)}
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
            <div className="px-4 text-xs text-muted-foreground">
              Values must come from the authoritative regulation. The backend uses the
              latest version effective on or before the period end date.
            </div>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmSave}
        onOpenChange={setConfirmSave}
        title="Save payroll configuration?"
        description="These settings affect future payroll calculations. Finalized payslips keep the configuration snapshot taken at calculation time."
        confirmLabel="Save configuration"
        pending={saveConfigMutation.isPending}
        onConfirm={() => saveConfigMutation.mutate()}
      >
        {form && (
          <p className="text-xs text-muted-foreground">
            {form.pay_frequency} · cutoff day {form.cutoff_day} · {form.working_days.length}{" "}
            working days · rounding {form.rounding_mode}
          </p>
        )}
      </ConfirmDialog>

      <Dialog
        open={regulationOpen}
        onOpenChange={(open) => {
          setRegulationOpen(open);
          if (!open) {
            setEditingRegulation(null);
            setFormError(null);
          }
        }}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {editingRegulation ? "Edit payroll regulation" : "New payroll regulation"}
            </DialogTitle>
            <DialogDescription>
              JSON is validated in the browser and again by the backend. Do not invent
              rates, thresholds or BPJS percentages.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Kind</Label>
              <SelectMenu
                value={regulationForm.kind}
                onChange={(value) => {
                  const kind = value as RegulationForm["kind"];
                  setRegulationForm((current) => ({
                    ...current,
                    kind,
                    config:
                      current.config === regulationSample.PPH21 ||
                      current.config === regulationSample.BPJS
                        ? regulationSample[kind]
                        : current.config,
                  }));
                }}
                options={[
                  { value: "PPH21", label: "PPh 21" },
                  { value: "BPJS", label: "BPJS" },
                ]}
                ariaLabel="Regulation kind"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="regulation-effective">Effective from</Label>
              <Input
                id="regulation-effective"
                type="date"
                value={regulationForm.effective_from}
                onChange={(event) =>
                  setRegulationForm((current) => ({
                    ...current,
                    effective_from: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="regulation-source">Source label</Label>
              <Input
                id="regulation-source"
                value={regulationForm.source_label}
                onChange={(event) =>
                  setRegulationForm((current) => ({
                    ...current,
                    source_label: event.target.value,
                  }))
                }
                placeholder="Official regulation name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="regulation-url">Source URL</Label>
              <Input
                id="regulation-url"
                value={regulationForm.source_url}
                onChange={(event) =>
                  setRegulationForm((current) => ({
                    ...current,
                    source_url: event.target.value,
                  }))
                }
                placeholder="https://"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="regulation-note">Note</Label>
              <Input
                id="regulation-note"
                value={regulationForm.note}
                onChange={(event) =>
                  setRegulationForm((current) => ({
                    ...current,
                    note: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="regulation-config">Configuration JSON</Label>
              <Textarea
                id="regulation-config"
                value={regulationForm.config}
                onChange={(event) =>
                  setRegulationForm((current) => ({
                    ...current,
                    config: event.target.value,
                  }))
                }
                rows={14}
                className="font-mono text-xs"
                spellCheck={false}
              />
              <p className="text-xs text-muted-foreground">
                {regulationForm.kind === "PPH21"
                  ? "PPh 21 supports the TER and GROSS methods. Rates are percentages, amounts are strings in rupiah."
                  : "BPJS schemes define employee/company percentages, salary basis and optional monthly cap."}
              </p>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 sm:col-span-2">
              <span className="text-sm font-medium">Regulation active</span>
              <Switch
                checked={regulationForm.status}
                onCheckedChange={(checked) =>
                  setRegulationForm((current) => ({ ...current, status: checked }))
                }
              />
            </label>
          </div>
          {formError && <ErrorNote>{formError}</ErrorNote>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button
              onClick={submitRegulation}
              disabled={saveRegulationMutation.isPending}
            >
              {saveRegulationMutation.isPending
                ? "Saving…"
                : editingRegulation
                  ? "Save changes"
                  : "Create regulation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingRegulation)}
        onOpenChange={(open) => !open && setDeletingRegulation(null)}
        title="Delete payroll regulation?"
        description={
          deletingRegulation
            ? `${deletingRegulation.kind} effective ${formatDate(deletingRegulation.effective_from)} will be removed. Existing payslips keep their snapshot.`
            : undefined
        }
        confirmLabel="Delete regulation"
        variant="destructive"
        pending={deleteRegulationMutation.isPending}
        onConfirm={() =>
          deletingRegulation && deleteRegulationMutation.mutate(deletingRegulation)
        }
      />
    </main>
  );
}
