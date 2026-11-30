import { ApiError, type ApiResponse } from "@/lib/api";

export const PAYROLL_QUERY_KEY = "payroll" as const;

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Rupiah value from the API's DECIMAL string, e.g. "12345.67". */
export function formatIDR(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  return Number.isFinite(amount) ? rupiah.format(amount) : "—";
}

/** Preview endpoints return integer cents, unlike committed decimal strings. */
export function formatCents(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return formatIDR(value / 100);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateTimeFormat.format(date);
}

export function formatPeriod(period?: PayPeriod | null) {
  if (!period) return "—";
  return `${formatDate(period.start_date)} – ${formatDate(period.end_date)}`;
}

export function employeeName(
  employee?: PayrollEmployee | null,
  fallback = "Unknown employee",
) {
  if (!employee) return fallback;
  return (
    [employee.first_name, employee.last_name].filter(Boolean).join(" ") ||
    fallback
  );
}

export function statusLabel(value: string | null | undefined) {
  if (!value) return "—";
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export type BankAccount = {
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  complete: boolean;
};

/** Bank fields live on the salary structure and are frozen into the item snapshot. */
export function getBankAccount(
  snapshot: Record<string, unknown> | null | undefined,
): BankAccount {
  const read = (key: string) => {
    const value = snapshot?.[key];
    return typeof value === "string" && value.trim() ? value.trim() : "-";
  };
  const account = {
    bank_name: read("bank_name"),
    bank_account_number: read("bank_account_number"),
    bank_account_holder: read("bank_account_holder"),
  };
  return {
    ...account,
    complete: Object.values(account).every((value) => value !== "-"),
  };
}

export const MISSING_BANK_HINT =
  "Isi rekening di Salary Structure lalu recalculate run (status DRAFT/CALCULATED/REJECTED/REOPENED).";

/** Backend 409 text: "Bank account missing for: EMP22, EMP23. Update ..." */
export function parseMissingBankCodes(message: string) {
  const match = /Bank account missing for:\s*([^.]*)/i.exec(message);
  if (!match) return [];
  return match[1]
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean);
}

export function listParams(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "" || value === "ALL") continue;
    search.set(key, String(value));
  }
  return search.toString();
}

export async function downloadPayrollFile(path: string, fallbackName: string) {
  const response = await fetch(`/api/backend${path}`, {
    credentials: "include",
    headers: { Accept: "*/*" },
  });

  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") {
      window.location.replace("/login");
    }
    let message = `Download failed with status ${response.status}.`;
    try {
      const body = await response.json();
      if (typeof body?.message === "string") message = body.message;
    } catch {
      // Binary error response: keep the generic message.
    }
    throw new ApiError(message, response.status);
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export type PayrollEmployee = {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_id?: string | null;
  position_id?: string | null;
  branch_id?: string | null;
  department?: string | null;
  position?: string | null;
  status?: boolean;
  employment_status?: string | null;
};

export type PayrollConfiguration = {
  id: string;
  name: string;
  pay_frequency: "MONTHLY" | "WEEKLY" | "DAILY";
  cutoff_day: number;
  currency: string;
  standard_working_hours: string | number;
  working_days: number[];
  overtime_enabled: boolean;
  overtime_component_code: string | null;
  holiday_overtime_component_code: string | null;
  unpaid_leave_component_code: string | null;
  unpaid_leave_type_codes: string[] | null;
  enable_late_deduction: boolean;
  late_deduction_per_minute: string;
  rounding_mode: "HALF_UP" | "HALF_EVEN";
  status: boolean;
  created_at?: string;
  updated_at?: string;
};

export type PayrollRegulation = {
  id: string;
  kind: "PPH21" | "BPJS";
  effective_from: string;
  config: Record<string, unknown>;
  source_label: string;
  source_url: string | null;
  note: string | null;
  status: boolean;
  created_at?: string;
  updated_at?: string;
};

export type SalaryComponent = {
  id: string;
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  calculation_type:
    | "FIXED"
    | "PERCENTAGE_OF_BASE"
    | "PER_HOUR"
    | "PER_DAY"
    | "VARIABLE"
    | "REGULATED";
  value: string | null;
  basis: "BASE" | "GROSS" | null;
  is_taxable: boolean;
  bpjs_scheme: string | null;
  bpjs_borne_by: "EMPLOYEE" | "COMPANY" | "BOTH" | null;
  bpjs_percentage: string | null;
  display_order: number;
  status: boolean;
  created_at?: string;
  updated_at?: string;
};

export type SalaryStructure = {
  id: string;
  employee_id: string;
  effective_from: string;
  effective_to: string | null;
  base_salary: string;
  currency: string;
  pay_frequency: string;
  has_npwp: boolean;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
  employee?: PayrollEmployee | null;
  components?: Array<{
    id: string;
    structure_id: string;
    component_id: string;
    value_override: string | null;
    component?: SalaryComponent | null;
  }>;
  created_at?: string;
  updated_at?: string;
};

export type PayPeriod = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  pay_date: string;
  status: "OPEN" | "CLOSED";
  note: string | null;
  created_at?: string;
  updated_at?: string;
};

export type VariablePay = {
  id: string;
  employee_id: string;
  period_id: string;
  component_id: string | null;
  type:
    | "BONUS"
    | "COMMISSION"
    | "REIMBURSEMENT"
    | "ALLOWANCE_ADHOC"
    | "PENALTY"
    | "OTHER_DEDUCTION"
    | "OTHER_EARNING";
  amount: string;
  quantity: string | null;
  note: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "INCLUDED";
  approved_at: string | null;
  included_run_id: string | null;
  employee?: PayrollEmployee | null;
  period?: PayPeriod | null;
  created_at?: string;
};

export type PayrollRunStatus =
  | "DRAFT"
  | "CALCULATED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "FINALIZED"
  | "PAID"
  | "VOIDED"
  | "REOPENED";

export type PayrollRun = {
  id: string;
  period_id: string;
  scope_type: "ALL" | "BRANCH" | "DEPARTMENT" | "EMPLOYEE_LIST";
  scope_value: string | null;
  status: PayrollRunStatus;
  item_count: number;
  total_earning: string;
  total_deduction: string;
  total_gross: string;
  total_tax: string;
  total_bpjs: string;
  total_net: string;
  notes: string | null;
  calculated_at: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  finalized_at: string | null;
  paid_at: string | null;
  voided_at: string | null;
  reopened_at: string | null;
  voided_reason: string | null;
  reopened_reason: string | null;
  created_by: string;
  approved_by: string | null;
  period?: PayPeriod | null;
  creator?: { id: string; email: string } | null;
  approver?: { id: string; email: string } | null;
  approvals?: PayrollApproval[];
  payments?: PayrollPayment[];
  created_at?: string;
};

export type PayrollApproval = {
  id: string;
  run_id: string;
  action:
    | "CALCULATE"
    | "RECALCULATE"
    | "SUBMIT"
    | "APPROVE"
    | "REJECT"
    | "FINALIZE"
    | "PAY"
    | "VOID"
    | "REOPEN";
  from_status: string | null;
  to_status: string | null;
  actor_user_id: string;
  note: string | null;
  actor?: { id: string; email: string } | null;
  created_at: string;
};

export type PayrollPayment = {
  id: string;
  run_id: string;
  payment_date: string;
  payment_method: string;
  bank_reference: string | null;
  status: "PAID";
  amount: string;
  note: string | null;
  recorded_by: string;
  run?: PayrollRun | null;
  recorder?: { id: string; email: string } | null;
  created_at: string;
};

export type PayrollLine = {
  id?: string;
  item_id?: string;
  component_id: string | null;
  component_code_snapshot?: string;
  label_snapshot?: string;
  component_code?: string;
  label?: string;
  side: "EARNING" | "DEDUCTION" | "COMPANY";
  amount: string;
  amount_cents?: number;
  quantity: string | number | null;
  rate: string | number | null;
  source: "STRUCTURE" | "ATTENDANCE" | "LEAVE" | "VARIABLE" | "REGULATION";
  display_order: number;
  is_taxable?: boolean;
};

export type PayrollItem = {
  id: string;
  run_id: string;
  period_id: string;
  employee_id: string;
  structure_id: string;
  base_salary_snapshot: string;
  structure_snapshot: Record<string, unknown> | null;
  attendance_snapshot: Record<string, unknown> | null;
  regulations_snapshot: {
    sources?: Array<{
      kind: string;
      effective_from: string;
      source_label: string;
      source_url: string | null;
    }>;
  } | null;
  total_earning: string;
  total_deduction: string;
  total_tax: string;
  total_bpjs: string;
  gross: string;
  net_pay: string;
  notes: string | null;
  employee?: PayrollEmployee | null;
  period?: PayPeriod | null;
  run?: Pick<PayrollRun, "id" | "status" | "approved_at" | "paid_at"> | null;
  structure?: SalaryStructure | null;
  lines?: PayrollLine[];
  created_at?: string;
};

export type PayrollTotals = {
  item_count: number;
  total_earning: number | string;
  total_deduction: number | string;
  total_gross: number | string;
  total_tax: number | string;
  total_bpjs: number | string;
  total_net: number | string;
};

export type PreviewPayload = {
  period_id: string;
  scope_type?: "ALL" | "BRANCH" | "DEPARTMENT" | "EMPLOYEE_LIST";
  scope_value?: string | null;
  employee_ids?: string[];
  notes?: string | null;
};

export type PreviewRow = {
  employee: PayrollEmployee;
  structure_id: string;
  attendance: Record<string, unknown> | null;
  lines: PayrollLine[];
  gross: string;
  total_deduction: string;
  net_pay: string;
  warnings: string[];
  proration: Record<string, unknown> | null;
};

export type PreviewResult = {
  period: PayPeriod;
  employee_count: number;
  calculated_count: number;
  errors: Array<{ employee_id: string; reason: string; employee_code?: string }>;
  totals: PayrollTotals;
  rows: PreviewRow[];
};

export type PayrollListResponse<T> = ApiResponse<T[]>;
