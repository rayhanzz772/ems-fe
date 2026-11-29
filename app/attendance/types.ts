import type { AttendanceDay, AttendanceSummary } from "@/lib/attendance";

export type PersonSummary = {
  id?: string | number;
  employee_code?: string;
  first_name?: string;
  last_name?: string;
};

export type AdjustmentStatus = "PENDING" | "APPROVED" | "REJECTED";

export type Adjustment = {
  id: string;
  attendance_date: string;
  type: string;
  reason: string;
  status: AdjustmentStatus;
  requested_by: string;
  requested_from: string | null;
  requested_to: string | null;
  decision_note?: string | null;
  employee?: PersonSummary | null;
  requester?: { id?: string; email?: string } | null;
};

export type AttendanceLog = {
  id: string;
  attendance_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  source: string;
  employee?: PersonSummary | null;
  shift?: { name?: string } | null;
};

export type AttendanceSummaryRow = {
  id: string;
  period: string;
  employee_id: string;
  work_days: number;
  present_days: number;
  late_count: number;
  late_minutes: number;
  absent_days: number;
  leave_days: number;
  overtime_hours: number | string;
  holiday_worked_hours: number | string;
  status: "OPEN" | "CLOSED";
  employee?: PersonSummary | null;
};

export type SummaryDetail = {
  summary: AttendanceSummaryRow;
  calculated: AttendanceSummary;
  days: AttendanceDay[];
};

export type EmployeeOption = {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  status: boolean;
  employment_status: string;
};

export const adjustmentTypes = [
  { value: "MISSING_PUNCH", label: "Missing punch" },
  { value: "LATE_CLEAR", label: "Clear late arrival" },
  { value: "EARLY_LEAVE_CLEAR", label: "Clear early leave" },
  { value: "OVERTIME", label: "Overtime" },
  { value: "WORK_FROM_ANYWHERE", label: "Work from anywhere" },
];

export const adjustmentTypeLabels: Record<string, string> = Object.fromEntries(
  adjustmentTypes.map((type) => [type.value, type.label]),
);
