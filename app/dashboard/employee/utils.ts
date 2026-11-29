import type { LeaveStatus, SelfLeave } from "./types";
import { toDateKey } from "@/lib/attendance";

export function number(value: number | string | undefined | null) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function lastDayOfMonth(period: string) {
  const [year, month] = period.split("-").map(Number);
  return toDateKey(new Date(year, month, 0));
}

export type CalendarLeaveRaw = {
  id: string | number;
  employee_id?: string | number | null;
  employee?: { id?: string | number } | null;
  start_date: string;
  end_date: string;
  duration_days?: number | string;
  status?: string;
  leave_type?: { name?: string; color?: string } | null;
};

const leaveStatuses: LeaveStatus[] = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
];

/** Keeps only this employee's rows; the calendar endpoint is org-wide for HR. */
export function toSelfLeave(
  raw: CalendarLeaveRaw,
  employeeId: string,
): SelfLeave | null {
  const owner = String(raw.employee_id ?? raw.employee?.id ?? "");
  if (owner !== employeeId) return null;
  if (!raw.status || !leaveStatuses.includes(raw.status as LeaveStatus)) {
    return null;
  }
  return {
    id: String(raw.id),
    status: raw.status as LeaveStatus,
    type: raw.leave_type?.name ?? "Leave",
    color: raw.leave_type?.color ?? "#2563eb",
    startDate: raw.start_date.slice(0, 10),
    endDate: raw.end_date.slice(0, 10),
    durationDays: number(raw.duration_days),
  };
}

export function relativeTime(value: string) {
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.round((then - Date.now()) / 60000);
  const formatter = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  if (Math.abs(minutes) < 1440)
    return formatter.format(Math.round(minutes / 60), "hour");
  return formatter.format(Math.round(minutes / 1440), "day");
}
