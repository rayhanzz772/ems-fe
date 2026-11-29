export type DayStatus =
  | "PRESENT"
  | "LATE"
  | "ABSENT"
  | "LEAVE"
  | "HOLIDAY"
  | "HOLIDAY_WORKED"
  | "OUTSIDE"
  | "REST"
  | "INCOMPLETE";

export type AttendanceDay = {
  date: string;
  status: DayStatus;
  is_work_day?: boolean;
  is_holiday?: boolean;
  shift_id: string | null;
  check_in_at: string | null;
  check_out_at: string | null;
  late_minutes?: number;
  early_leave_minutes?: number;
  overtime_minutes?: number;
  worked_minutes?: number;
  holiday_worked_minutes?: number;
};

export type AttendanceSummary = {
  work_days: number;
  present_days: number;
  late_count: number;
  late_minutes: number;
  early_leave_count: number;
  early_leave_minutes: number;
  absent_days: number;
  leave_days: number;
  outside_days: number;
  overtime_hours: number | string;
  holiday_worked_hours: number | string;
};

export type MyAttendance = {
  period: string;
  summary: AttendanceSummary;
  days: AttendanceDay[];
  stored_summary?: {
    id: string;
    period: string;
    status: "OPEN" | "CLOSED";
  } | null;
};

export type Shift = {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
};

export type AttendancePhase =
  | "NOT_STARTED"
  | "WORKING"
  | "COMPLETED"
  | "OFF";

export const statusMeta: Record<
  DayStatus,
  { label: string; className: string; dot: string; chart: string }
> = {
  PRESENT: {
    label: "Present",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500",
    chart: "#10b981",
  },
  LATE: {
    label: "Late",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500",
    chart: "#f59e0b",
  },
  ABSENT: {
    label: "Absent",
    className: "bg-destructive/10 text-destructive",
    dot: "bg-destructive",
    chart: "#ef4444",
  },
  LEAVE: {
    label: "On leave",
    className: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dot: "bg-sky-500",
    chart: "#0ea5e9",
  },
  HOLIDAY: {
    label: "Holiday",
    className: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
    chart: "#94a3b8",
  },
  HOLIDAY_WORKED: {
    label: "Holiday work",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500",
    chart: "#22c55e",
  },
  OUTSIDE: {
    label: "Outside duty",
    className: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
    chart: "#64748b",
  },
  REST: {
    label: "Rest day",
    className: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
    chart: "#cbd5e1",
  },
  INCOMPLETE: {
    label: "Incomplete",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500",
    chart: "#f97316",
  },
};

export const dayStatusOrder: DayStatus[] = [
  "PRESENT",
  "LATE",
  "INCOMPLETE",
  "ABSENT",
  "LEAVE",
  "HOLIDAY",
  "HOLIDAY_WORKED",
  "OUTSIDE",
  "REST",
];

export function phaseFor(day: AttendanceDay | null): AttendancePhase {
  if (day?.check_in_at && day?.check_out_at) return "COMPLETED";
  if (day?.check_in_at) return "WORKING";
  if (
    day &&
    (day.status === "REST" ||
      day.status === "HOLIDAY" ||
      day.status === "LEAVE")
  ) {
    return "OFF";
  }
  return "NOT_STARTED";
}

export function toNumber(value: number | string | undefined | null) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toDateKey(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

export function dateFromKey(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function dateFormatter(options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options);
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", options);
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export function formatDateKey(
  value: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) {
  const date = dateFromKey(value);
  return Number.isNaN(date.getTime())
    ? value
    : dateFormatter(options).format(date);
}

export function formatLongDate(value: string) {
  return formatDateKey(value, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function formatDateRange(startDate: string, endDate: string) {
  return startDate === endDate
    ? formatDateKey(startDate)
    : `${formatDateKey(startDate)} – ${formatDateKey(endDate)}`;
}

export function formatMonth(period: string) {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1, 1);
  return Number.isNaN(date.getTime())
    ? period
    : dateFormatter({ month: "long", year: "numeric" }).format(date);
}

export function formatTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : dateFormatter({ hour: "2-digit", minute: "2-digit", hour12: false }).format(
        date,
      );
}

export function formatDuration(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest}m`;
  return `${hours}h ${String(rest).padStart(2, "0")}m`;
}

export function formatMinutes(minutes: number) {
  return `${Math.max(0, Math.round(minutes))} min`;
}

export function formatDecimal(value: number | string | undefined) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
  }).format(toNumber(value));
}

export function workedMinutes(day: AttendanceDay | null, now: Date | null) {
  if (!day?.check_in_at) return 0;
  const stored = day.worked_minutes ?? 0;
  if (day.check_out_at || !now) return stored;

  const startedAt = new Date(day.check_in_at).getTime();
  if (Number.isNaN(startedAt)) return stored;

  return Math.max(stored, Math.floor((now.getTime() - startedAt) / 60000));
}

export function shiftTime(shift: {
  start_time: string;
  end_time: string;
} | null) {
  if (!shift) return null;
  return `${shift.start_time.slice(0, 5)} – ${shift.end_time.slice(0, 5)}`;
}

export function totalWorkedMinutes(days: AttendanceDay[]) {
  return days.reduce((sum, day) => sum + (day.worked_minutes ?? 0), 0);
}
