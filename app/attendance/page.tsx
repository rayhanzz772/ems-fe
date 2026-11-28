"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Check,
  Download,
  Eye,
  LogIn,
  LogOut,
  Plus,
  RotateCw,
  X,
} from "lucide-react";
import {
  ApiError,
  api,
  getPaginationTotal,
  type ApiResponse,
} from "@/lib/api";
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
  Skeleton,
  Spinner,
  Textarea,
  SelectMenu,
} from "@/components/ui";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  getPaginationRange,
} from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import { AccessDenied } from "@/components/access-denied";
import { showError, showSuccess } from "@/lib/toast";

type DayStatus =
  | "PRESENT"
  | "LATE"
  | "ABSENT"
  | "LEAVE"
  | "HOLIDAY"
  | "HOLIDAY_WORKED"
  | "OUTSIDE"
  | "REST"
  | "INCOMPLETE";

type AttendanceDay = {
  date: string;
  status: DayStatus;
  is_work_day: boolean;
  is_holiday: boolean;
  shift_id: string | null;
  check_in_at: string | null;
  check_out_at: string | null;
  late_minutes: number;
  early_leave_minutes: number;
  overtime_minutes: number;
  worked_minutes: number;
  holiday_worked_minutes: number;
};

type Summary = {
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

type StoredSummary = {
  id: string;
  period: string;
  status: "OPEN" | "CLOSED";
} & Partial<Summary>;

type MyAttendance = {
  period: string;
  summary: Summary;
  days: AttendanceDay[];
  stored_summary: StoredSummary | null;
};

type PersonSummary = {
  id?: string | number;
  employee_code?: string;
  first_name?: string;
  last_name?: string;
};

type AttendanceLog = {
  id: string;
  attendance_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  source: string;
  employee?: PersonSummary | null;
  shift?: { name?: string } | null;
};

type AdjustmentStatus = "PENDING" | "APPROVED" | "REJECTED";

type Adjustment = {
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

type AttendanceSummaryRow = {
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

type SummaryDetail = {
  summary: AttendanceSummaryRow;
  calculated: Summary;
  days: AttendanceDay[];
};

type EmployeeOption = {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  status: boolean;
  employment_status: string;
};

const pageSize = 10;

const adjustmentTypes = [
  { value: "MISSING_PUNCH", label: "Missing punch" },
  { value: "LATE_CLEAR", label: "Clear late arrival" },
  { value: "EARLY_LEAVE_CLEAR", label: "Clear early leave" },
  { value: "OVERTIME", label: "Overtime" },
  { value: "WORK_FROM_ANYWHERE", label: "Work from anywhere" },
];

const typeLabels: Record<string, string> = Object.fromEntries(
  adjustmentTypes.map((type) => [type.value, type.label]),
);

const statusLabels: Record<DayStatus, string> = {
  PRESENT: "Present",
  LATE: "Late",
  ABSENT: "Absent",
  LEAVE: "Leave",
  HOLIDAY: "Holiday",
  HOLIDAY_WORKED: "Holiday work",
  OUTSIDE: "Outside",
  REST: "Rest day",
  INCOMPLETE: "Incomplete",
};

const statusStyles: Record<DayStatus, string> = {
  PRESENT: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  LATE: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  ABSENT: "bg-destructive/10 text-destructive",
  LEAVE: "bg-primary/10 text-primary",
  HOLIDAY: "bg-muted text-muted-foreground",
  HOLIDAY_WORKED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  OUTSIDE: "bg-secondary text-secondary-foreground",
  REST: "bg-muted text-muted-foreground",
  INCOMPLETE: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
};

function currentPeriod() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function toDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDay(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(date);
}

function buildMonthGrid(days: AttendanceDay[]) {
  if (!days.length) return [];
  const first = new Date(`${days[0].date}T00:00:00`);
  const lead = first.getDay() === 0 ? 6 : first.getDay() - 1;
  const cells: (AttendanceDay | null)[] = [...Array(lead).fill(null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (AttendanceDay | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

function formatTime(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(date);
}

function formatDateTime(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
}

/** Turns an ISO timestamp into the value a datetime-local input expects. */
function toLocalInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function fullName(person?: PersonSummary | null) {
  return (
    [person?.first_name, person?.last_name].filter(Boolean).join(" ") ||
    "Unknown employee"
  );
}

function hours(value: number | string | undefined) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function StatusBadge({ status }: { status: DayStatus }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium ${statusStyles[status]}`}
    >
      {statusLabels[status] ?? status}
    </span>
  );
}

function AdjustmentBadge({ status }: { status: AdjustmentStatus }) {
  const styles: Record<AdjustmentStatus, string> = {
    APPROVED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    PENDING: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    REJECTED: "bg-destructive/10 text-destructive",
  };
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium ${styles[status]}`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

function MetricCard({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  );
}

function Pager({
  page,
  pageCount,
  total,
  shown,
  onPage,
  noun,
}: {
  page: number;
  pageCount: number;
  total: number;
  shown: number;
  onPage: (page: number) => void;
  noun: string;
}) {
  const pages = getPaginationRange(page, pageCount);
  return (
    <div className="flex flex-col gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        Showing {total ? (page - 1) * pageSize + 1 : 0}-
        {Math.min((page - 1) * pageSize + shown, total)} of {total} {noun}
      </p>
      <Pagination className="mx-0 w-auto justify-end">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href="#"
              onClick={(event) => {
                event.preventDefault();
                onPage(Math.max(1, page - 1));
              }}
              disabled={page === 1}
            />
          </PaginationItem>
          {pages.map((item, index) =>
            item === "ellipsis" ? (
              <PaginationItem key={`ellipsis-${index}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={item}>
                <PaginationLink
                  href="#"
                  isActive={item === page}
                  onClick={(event) => {
                    event.preventDefault();
                    onPage(item);
                  }}
                >
                  {item}
                </PaginationLink>
              </PaginationItem>
            ),
          )}
          <PaginationItem>
            <PaginationNext
              href="#"
              onClick={(event) => {
                event.preventDefault();
                onPage(Math.min(pageCount, page + 1));
              }}
              disabled={page === pageCount}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

const emptyAdjustmentForm = {
  employeeId: "",
  attendanceDate: "",
  type: "MISSING_PUNCH",
  reason: "",
  requestedFrom: "",
  requestedTo: "",
};

export default function AttendancePage() {
  const queryClient = useQueryClient();
  const { can, loading: authLoading, user } = useAuth();
  const canRead = can("attendance.read");
  const canReadSelf = can("attendance.read_self");
  const canRecordSelf = can("attendance.record_self");
  const canCorrect = can("attendance.update");
  const canExport = can("attendance.export");
  const canClose = can("attendance.summary.close");
  const canRequestAdjustment = can("attendance.adjust.request");
  const canDecideAdjustment = can("attendance.adjust.decide");
  const selfEmployeeId = user?.employee_id ?? "";
  const [tab, setTab] = useState<string | null>(null);
  const [myPeriod, setMyPeriod] = useState(currentPeriod);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [todayKey] = useState(() => toDateKey(new Date()));
  const [punching, setPunching] = useState<"in" | "out" | null>(null);
  const [logsPeriod, setLogsPeriod] = useState(currentPeriod);
  const [logsEmployee, setLogsEmployee] = useState("all");
  const [logsStatus, setLogsStatus] = useState("all");
  const [logsPage, setLogsPage] = useState(1);
  const [correctTarget, setCorrectTarget] = useState<AttendanceLog | null>(null);
  const [correctForm, setCorrectForm] = useState({
    checkIn: "",
    checkOut: "",
    reason: "",
  });
  const [correcting, setCorrecting] = useState(false);
  const [adjustmentPeriod, setAdjustmentPeriod] = useState("");
  const [adjustmentStatus, setAdjustmentStatus] = useState("all");
  const [adjustmentPage, setAdjustmentPage] = useState(1);
  const [adjustmentForm, setAdjustmentForm] = useState(emptyAdjustmentForm);
  const [adjustmentFormOpen, setAdjustmentFormOpen] = useState(false);
  const [savingAdjustment, setSavingAdjustment] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [summaryPeriod, setSummaryPeriod] = useState(currentPeriod);
  const [summaryPage, setSummaryPage] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [closeTarget, setCloseTarget] = useState<AttendanceSummaryRow | null>(
    null,
  );
  const [closing, setClosing] = useState(false);
  const [detail, setDetail] = useState<SummaryDetail | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const tabs = [
    {
      id: "my",
      label: "My attendance",
      visible: canReadSelf || canRecordSelf,
    },
    { id: "logs", label: "Logs", visible: canRead },
    {
      id: "adjustments",
      label: "Adjustments",
      visible: canRead || canRequestAdjustment || canDecideAdjustment,
    },
    { id: "summaries", label: "Summaries", visible: canRead },
  ].filter((item) => item.visible);
  const activeTab =
    (tab && tabs.some((item) => item.id === tab) ? tab : tabs[0]?.id) ?? "my";

  const myQuery = useQuery({
    queryKey: ["attendance", "my", myPeriod],
    enabled:
      activeTab === "my" && !authLoading && Boolean(selfEmployeeId) && canReadSelf,
    queryFn: async () => {
      const response = await api.get<ApiResponse<MyAttendance>>(
        `/attendance/my?period=${encodeURIComponent(myPeriod)}`,
      );
      return response.data;
    },
  });

  const logsQuery = useQuery({
    queryKey: ["attendance", "logs", logsPeriod, logsEmployee, logsStatus, logsPage],
    enabled: activeTab === "logs" && !authLoading && canRead,
    queryFn: async () => {
      const params = new URLSearchParams({
        period: logsPeriod,
        page: String(logsPage),
        per_page: String(pageSize),
      });
      if (logsEmployee !== "all") params.set("employee_id", logsEmployee);
      if (logsStatus !== "all") params.set("status", logsStatus);
      const response = await api.get<ApiResponse<AttendanceLog[]>>(
        `/attendance/logs?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return {
        logs: rows.map((row) => ({ ...row, id: String(row.id) })),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  // Which employees have a frozen period: their logs cannot be corrected.
  const closedQuery = useQuery({
    queryKey: ["attendance", "closed-employees", logsPeriod],
    enabled: activeTab === "logs" && !authLoading && canRead,
    queryFn: async () => {
      const response = await api.get<ApiResponse<AttendanceSummaryRow[]>>(
        `/attendance/summaries?period=${encodeURIComponent(logsPeriod)}&per_page=100&page=1`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return rows
        .filter((row) => row.status === "CLOSED")
        .map((row) => String(row.employee_id));
    },
  });

  const adjustmentsQuery = useQuery({
    queryKey: [
      "attendance",
      "adjustments",
      adjustmentPeriod,
      adjustmentStatus,
      adjustmentPage,
    ],
    enabled:
      activeTab === "adjustments" &&
      !authLoading &&
      (canRead || canRequestAdjustment || canDecideAdjustment),
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(adjustmentPage),
        per_page: String(pageSize),
      });
      if (adjustmentPeriod) params.set("period", adjustmentPeriod);
      if (adjustmentStatus !== "all") params.set("status", adjustmentStatus);
      const response = await api.get<ApiResponse<Adjustment[]>>(
        `/attendance/adjustments?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return {
        adjustments: rows.map((row) => ({ ...row, id: String(row.id) })),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  const summariesQuery = useQuery({
    queryKey: ["attendance", "summaries", summaryPeriod, summaryPage],
    enabled: activeTab === "summaries" && !authLoading && canRead,
    queryFn: async () => {
      const params = new URLSearchParams({
        period: summaryPeriod,
        page: String(summaryPage),
        per_page: String(pageSize),
      });
      const response = await api.get<ApiResponse<AttendanceSummaryRow[]>>(
        `/attendance/summaries?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return {
        summaries: rows.map((row) => ({ ...row, id: String(row.id) })),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  const employeesQuery = useQuery({
    queryKey: ["employees", "attendance-options"],
    enabled:
      !authLoading &&
      can("employee.read") &&
      (activeTab === "logs" ||
        (activeTab === "adjustments" && canDecideAdjustment)),
    queryFn: async () => {
      const params = new URLSearchParams({
        page: "1",
        per_page: "100",
        sort_by: "first_name",
        sort_order: "ASC",
        status: "true",
      });
      const response = await api.get<ApiResponse<EmployeeOption[]>>(
        `/employees?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return rows.filter(
        (employee) =>
          employee.status && employee.employment_status === "ACTIVE",
      );
    },
  });

  const employees = employeesQuery.data ?? [];
  const employeeOptions = [
    { value: "all", label: "All employees" },
    ...employees.map((employee) => ({
      value: employee.id,
      label: `${employee.employee_code} · ${employee.first_name} ${employee.last_name}`,
    })),
  ];

  const my = myQuery.data;
  const days = my?.days ?? [];
  const monthWeeks = buildMonthGrid(days);
  // Bertahan pada pilihan terakhir; jatuh ke hari ini, lalu ke hari pertama.
  const selectedDay =
    days.find((day) => day.date === selectedDate) ??
    days.find((day) => day.date === todayKey) ??
    days[0] ??
    null;
  // Check-out is intentionally never disabled from local data: the self endpoint
  // does not expose the open log, and an overnight shift can belong to last
  // month. The server answers 400 `No open check-in to close` when there is none.
  const checkOutDisabled = punching !== null;
  const hasEmployeeLink = Boolean(selfEmployeeId);

  const logs = logsQuery.data?.logs ?? [];
  const logsTotal = logsQuery.data?.total ?? 0;
  const logsPageCount = Math.max(1, Math.ceil(logsTotal / pageSize));
  const currentLogsPage = Math.min(logsPage, logsPageCount);
  const closedEmployeeIds = new Set(closedQuery.data ?? []);

  const adjustments = adjustmentsQuery.data?.adjustments ?? [];
  const adjustmentsTotal = adjustmentsQuery.data?.total ?? 0;
  const adjustmentPageCount = Math.max(
    1,
    Math.ceil(adjustmentsTotal / pageSize),
  );
  const currentAdjustmentPage = Math.min(
    adjustmentPage,
    adjustmentPageCount,
  );

  const summaries = summariesQuery.data?.summaries ?? [];
  const summariesTotal = summariesQuery.data?.total ?? 0;
  const summaryPageCount = Math.max(1, Math.ceil(summariesTotal / pageSize));
  const currentSummaryPage = Math.min(summaryPage, summaryPageCount);
  const summaryError = summariesQuery.error
    ? summariesQuery.error instanceof ApiError
      ? summariesQuery.error.message
      : "Unable to load summaries."
    : "";

  async function punch(kind: "in" | "out") {
    if (punching) return;
    setActionError("");
    setPunching(kind);
    try {
      await api.post(`/attendance/check-${kind}`, {});
      showSuccess(kind === "in" ? "Checked in" : "Checked out");
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : `Unable to check ${kind}.`;
      setActionError(message);
      showError(`Unable to check ${kind}`, message);
    } finally {
      setPunching(null);
    }
  }

  function openCorrect(log: AttendanceLog) {
    if (!canCorrect) return;
    setCorrectTarget(log);
    setCorrectForm({
      checkIn: toLocalInput(log.check_in_at),
      checkOut: toLocalInput(log.check_out_at),
      reason: "",
    });
    setActionError("");
  }

  async function saveCorrection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctTarget || correcting) return;
    setActionError("");
    if (!correctForm.reason.trim()) {
      setActionError("A reason is required for every correction.");
      return;
    }

    setCorrecting(true);
    try {
      await api.patch(
        `/attendance/logs/${encodeURIComponent(correctTarget.id)}/correct`,
        {
          check_in_at: correctForm.checkIn
            ? new Date(correctForm.checkIn).toISOString()
            : undefined,
          check_out_at: correctForm.checkOut
            ? new Date(correctForm.checkOut).toISOString()
            : null,
          reason: correctForm.reason.trim(),
        },
      );
      setCorrectTarget(null);
      showSuccess("Attendance log corrected");
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to correct attendance log.";
      setActionError(message);
      showError("Unable to correct attendance log", message);
    } finally {
      setCorrecting(false);
    }
  }

  function openAdjustmentForm() {
    if (!canRequestAdjustment) return;
    setAdjustmentForm({
      ...emptyAdjustmentForm,
      attendanceDate: todayKey,
      employeeId: canDecideAdjustment ? "" : "",
    });
    setActionError("");
    setAdjustmentFormOpen(true);
  }

  async function saveAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingAdjustment) return;
    setActionError("");
    if (!adjustmentForm.attendanceDate) {
      setActionError("Attendance date is required.");
      return;
    }
    if (!adjustmentForm.reason.trim()) {
      setActionError("A reason is required.");
      return;
    }
    if (!adjustmentForm.employeeId && !selfEmployeeId) {
      setActionError(
        "Select an employee; your account is not linked to an employee record.",
      );
      return;
    }
    if (
      adjustmentForm.type === "OVERTIME" &&
      (!adjustmentForm.requestedFrom || !adjustmentForm.requestedTo)
    ) {
      setActionError("Overtime requires a start and end time.");
      return;
    }

    setSavingAdjustment(true);
    try {
      await api.post("/attendance/adjustments", {
        employee_id: adjustmentForm.employeeId || undefined,
        attendance_date: adjustmentForm.attendanceDate,
        type: adjustmentForm.type,
        reason: adjustmentForm.reason.trim(),
        requested_from:
          adjustmentForm.type === "OVERTIME" && adjustmentForm.requestedFrom
            ? new Date(adjustmentForm.requestedFrom).toISOString()
            : undefined,
        requested_to:
          adjustmentForm.type === "OVERTIME" && adjustmentForm.requestedTo
            ? new Date(adjustmentForm.requestedTo).toISOString()
            : undefined,
      });
      setAdjustmentFormOpen(false);
      showSuccess("Adjustment requested");
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to request adjustment.";
      setActionError(message);
      showError("Unable to request adjustment", message);
    } finally {
      setSavingAdjustment(false);
    }
  }

  async function decideAdjustment(
    adjustment: Adjustment,
    status: "APPROVED" | "REJECTED",
  ) {
    if (!canDecideAdjustment || decidingId) return;
    setActionError("");
    setDecidingId(adjustment.id);
    try {
      await api.patch(
        `/attendance/adjustments/${encodeURIComponent(adjustment.id)}/decision`,
        { status },
      );
      showSuccess(
        status === "APPROVED" ? "Adjustment approved" : "Adjustment rejected",
      );
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to decide adjustment.";
      setActionError(message);
      showError("Unable to decide adjustment", message);
    } finally {
      setDecidingId(null);
    }
  }

  async function generateSummaries() {
    if (generating || !canClose) return;
    setActionError("");
    setGenerating(true);
    try {
      const response = await api.post<
        ApiResponse<{ generated: number; skipped: unknown[] }>
      >("/attendance/summaries/generate", { period: summaryPeriod });
      const skipped = response.data?.skipped?.length ?? 0;
      showSuccess(
        `Generated ${response.data?.generated ?? 0} summaries` +
          (skipped ? `; ${skipped} closed periods skipped` : ""),
      );
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to generate summaries.";
      setActionError(message);
      showError("Unable to generate summaries", message);
    } finally {
      setGenerating(false);
    }
  }

  async function closeSummary(summary: AttendanceSummaryRow) {
    if (!canClose || closing) return;
    setActionError("");
    setClosing(true);
    try {
      await api.patch(
        `/attendance/summaries/${encodeURIComponent(summary.id)}/close`,
        {},
      );
      setCloseTarget(null);
      showSuccess(`Period ${summary.period} closed`);
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to close summary.";
      setActionError(message);
      showError("Unable to close summary", message);
    } finally {
      setClosing(false);
    }
  }

  async function exportSummary() {
    if (exporting || !canExport) return;
    setActionError("");
    setExporting(true);
    try {
      // CSV is not wrapped in the JSON envelope, so it bypasses `api`.
      const response = await fetch(
        `/api/backend/attendance/reports/summary-export?period=${encodeURIComponent(summaryPeriod)}`,
        { credentials: "include" },
      );
      if (!response.ok) {
        throw new ApiError(
          `Export failed with status ${response.status}.`,
          response.status,
        );
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-${summaryPeriod}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showSuccess("Attendance summary exported");
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to export attendance summary.";
      setActionError(message);
      showError("Unable to export attendance summary", message);
    } finally {
      setExporting(false);
    }
  }

  async function openSummaryDetail(summary: AttendanceSummaryRow) {
    if (detailLoadingId) return;
    setDetailLoadingId(summary.id);
    setActionError("");
    try {
      const response = await api.get<ApiResponse<SummaryDetail>>(
        `/attendance/summaries/${encodeURIComponent(summary.id)}/detail`,
      );
      setDetail(response.data);
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to load summary details.";
      setActionError(message);
      showError("Unable to load summary details", message);
    } finally {
      setDetailLoadingId(null);
    }
  }

  if (authLoading) return null;
  if (!tabs.length) {
    return <AccessDenied />;
  }

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Attendance</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Record your own attendance and review logs, adjustments and monthly
            summaries.
          </p>
        </div>
        {activeTab === "my" && canRecordSelf && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="w-full sm:w-auto"
              onClick={() => void punch("in")}
              disabled={punching !== null}
            >
              {punching === "in" ? <Spinner /> : <LogIn />} Check in
            </Button>
            <Button
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => void punch("out")}
              disabled={checkOutDisabled}
            >
              {punching === "out" ? <Spinner /> : <LogOut />} Check out
            </Button>
          </div>
        )}
        {activeTab === "adjustments" && canRequestAdjustment && (
          <Button className="w-full sm:w-auto" onClick={openAdjustmentForm}>
            <Plus /> Request adjustment
          </Button>
        )}
        {activeTab === "summaries" && (canExport || canClose) && (
          <div className="flex flex-col gap-2 sm:flex-row">
            {canExport && (
              <Button
                variant="outline"
                className="w-full gap-1 sm:w-auto"
                onClick={() => void exportSummary()}
                disabled={exporting}
              >
                {exporting ? <Spinner /> : <Download />} Export CSV
              </Button>
            )}
            {canClose && (
              <Button
                className="w-full sm:w-auto"
                onClick={() => void generateSummaries()}
                disabled={generating}
              >
                {generating ? <Spinner /> : <RotateCw />} Generate
              </Button>
            )}
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={activeTab === item.id ? "default" : "outline"}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {actionError && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
        >
          {actionError}
        </p>
      )}

      {activeTab === "my" && (
        <div className="space-y-6">
          {!hasEmployeeLink && (
            <p
              role="alert"
              className="rounded-md bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300"
            >
              Your user account is not linked to an employee record. Check-in and
              attendance history are unavailable until an administrator links it
              on the Users page.
            </p>
          )}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2 sm:w-56">
              <Label htmlFor="my-period">Period</Label>
              <Input
                id="my-period"
                type="month"
                value={myPeriod}
                onChange={(event) => {
                  if (event.target.value) {
                    setMyPeriod(event.target.value);
                    setSelectedDate(null);
                  }
                }}
              />
            </div>
            {my?.stored_summary?.status === "CLOSED" && (
              <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                This period is closed. Corrections require an approved
                attendance adjustment.
              </p>
            )}
          </div>

          {myQuery.error && (
            <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {myQuery.error instanceof ApiError
                ? myQuery.error.message
                : "Unable to load your attendance."}
            </p>
          )}

          {my && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="Work days" value={my.summary.work_days} />
              <MetricCard label="Present" value={my.summary.present_days} />
              <MetricCard label="Late" value={my.summary.late_count} />
              <MetricCard label="Absent" value={my.summary.absent_days} />
            </div>
          )}

          <Card>
            <CardHeader className="gap-1">
              <CardTitle>Daily record</CardTitle>
              <CardDescription>
                Pick a day to see its punches. Overtime and holiday work are
                reported separately because they are paid at different rates.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_260px]">
              <div className="space-y-2">
                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                    (label) => (
                      <span key={label}>{label}</span>
                    ),
                  )}
                </div>
                {myQuery.isLoading ? (
                  <Skeleton className="h-44 rounded-md" />
                ) : monthWeeks.length ? (
                  monthWeeks.map((week, index) => (
                    <div key={index} className="grid grid-cols-7 gap-1">
                      {week.map((day, cell) =>
                        day ? (
                          <button
                            key={day.date}
                            type="button"
                            onClick={() => setSelectedDate(day.date)}
                            aria-label={`${formatDay(day.date)}, ${statusLabels[day.status] ?? day.status}`}
                            aria-pressed={selectedDay?.date === day.date}
                            className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-md border p-1 text-xs transition ${statusStyles[day.status]} ${
                              selectedDay?.date === day.date
                                ? "border-ring ring-2 ring-ring/40"
                                : "border-transparent hover:border-border"
                            } ${day.date === todayKey ? "font-semibold" : ""}`}
                          >
                            <span>{Number(day.date.slice(8, 10))}</span>
                            <span className="hidden text-[9px] uppercase tracking-wide opacity-80 sm:block">
                              {statusLabels[day.status] ?? day.status}
                            </span>
                          </button>
                        ) : (
                          <div key={`empty-${cell}`} />
                        ),
                      )}
                    </div>
                  ))
                ) : (
                  <div className="flex h-32 items-center justify-center rounded-md border text-sm text-muted-foreground">
                    No attendance data for this period.
                  </div>
                )}
                <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-muted-foreground">
                  {(
                    [
                      "PRESENT",
                      "LATE",
                      "ABSENT",
                      "LEAVE",
                      "HOLIDAY",
                    ] as DayStatus[]
                  ).map((status) => (
                    <span key={status} className="flex items-center gap-1.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-sm ${statusStyles[status]}`}
                      />
                      {statusLabels[status]}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 p-4">
                {selectedDay ? (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {formatDay(selectedDay.date)}
                      </p>
                      <StatusBadge status={selectedDay.status} />
                    </div>
                    <dl className="space-y-2 text-sm">
                      {[
                        ["Check in", formatTime(selectedDay.check_in_at)],
                        ["Check out", formatTime(selectedDay.check_out_at)],
                        ["Worked", `${selectedDay.worked_minutes} min`],
                        [
                          "Late",
                          selectedDay.late_minutes
                            ? `${selectedDay.late_minutes} min`
                            : "—",
                        ],
                        [
                          "Early leave",
                          selectedDay.early_leave_minutes
                            ? `${selectedDay.early_leave_minutes} min`
                            : "—",
                        ],
                        [
                          "Overtime",
                          selectedDay.overtime_minutes
                            ? `${selectedDay.overtime_minutes} min`
                            : "—",
                        ],
                        [
                          "Holiday work",
                          selectedDay.holiday_worked_minutes
                            ? `${selectedDay.holiday_worked_minutes} min`
                            : "—",
                        ],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="flex items-center justify-between gap-3"
                        >
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd className="font-medium">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Select a day to see its detail.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === "logs" && (
        <Card>
          <CardHeader className="gap-4 border-b">
            <div>
              <CardTitle>Attendance logs</CardTitle>
              <CardDescription>
                Corrections are rejected once the period is closed; use an
                adjustment instead.
              </CardDescription>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="logs-period">Period</Label>
                <Input
                  id="logs-period"
                  type="month"
                  value={logsPeriod}
                  onChange={(event) => {
                    if (event.target.value) {
                      setLogsPeriod(event.target.value);
                      setLogsPage(1);
                    }
                  }}
                />
              </div>
              {can("employee.read") && (
                <div className="space-y-2">
                  <Label>Employee</Label>
                  <SelectMenu
                    ariaLabel="Filter logs by employee"
                    value={logsEmployee}
                    options={employeeOptions}
                    onChange={(value) => {
                      setLogsEmployee(value);
                      setLogsPage(1);
                    }}
                    disabled={employeesQuery.isLoading}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label>Status</Label>
                <SelectMenu
                  ariaLabel="Filter logs by status"
                  value={logsStatus}
                  options={[
                    { value: "all", label: "All logs" },
                    { value: "INCOMPLETE", label: "Open check-in only" },
                  ]}
                  onChange={(value) => {
                    setLogsStatus(value);
                    setLogsPage(1);
                  }}
                />
              </div>
            </div>
          </CardHeader>
          {logsQuery.error && (
            <p className="mx-4 mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {logsQuery.error instanceof ApiError
                ? logsQuery.error.message
                : "Unable to load attendance logs."}
            </p>
          )}
          <CardContent className="p-0">
            <div className="overflow-x-auto px-4">
              <Table className="min-w-[900px] overflow-hidden rounded-lg border">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Date</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Check in</TableHead>
                    <TableHead>Check out</TableHead>
                    <TableHead>Shift</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="w-24 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logsQuery.isLoading &&
                    Array.from({ length: 5 }, (_, index) => (
                      <TableRow key={index}>
                        {Array.from({ length: 7 }, (_, cell) => (
                          <TableCell key={cell}>
                            <Skeleton className="h-5 w-20" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  {logs.map((log) => {
                    const closed = closedEmployeeIds.has(
                      String(log.employee?.id ?? ""),
                    );
                    return (
                      <TableRow key={log.id}>
                        <TableCell className="whitespace-nowrap">
                          {formatDay(log.attendance_date)}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">{fullName(log.employee)}</p>
                          <p className="text-xs text-muted-foreground">
                            {log.employee?.employee_code}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatDateTime(log.check_in_at)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatDateTime(log.check_out_at)}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {log.shift?.name || "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {log.source}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            {canCorrect && (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title={
                                  closed
                                    ? "Period is closed; use an adjustment"
                                    : "Correct log"
                                }
                                disabled={closed}
                                onClick={() => openCorrect(log)}
                              >
                                <CalendarClock />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!logsQuery.isLoading && !logs.length && (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-32 text-center text-muted-foreground"
                      >
                        No attendance logs found for these filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <Pager
              page={currentLogsPage}
              pageCount={logsPageCount}
              total={logsTotal}
              shown={logs.length}
              onPage={setLogsPage}
              noun="logs"
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "adjustments" && (
        <Card>
          <CardHeader className="gap-4 border-b">
            <div>
              <CardTitle>Adjustment requests</CardTitle>
              <CardDescription>
                Approved adjustments recalculate the period even after it is
                closed, without reopening it.
              </CardDescription>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <SelectMenu
                ariaLabel="Filter adjustments by status"
                value={adjustmentStatus}
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "PENDING", label: "Pending" },
                  { value: "APPROVED", label: "Approved" },
                  { value: "REJECTED", label: "Rejected" },
                ]}
                onChange={(value) => {
                  setAdjustmentStatus(value);
                  setAdjustmentPage(1);
                }}
              />
              <div className="space-y-2">
                <Input
                  aria-label="Filter adjustments by period"
                  type="month"
                  value={adjustmentPeriod}
                  onChange={(event) => {
                    setAdjustmentPeriod(event.target.value);
                    setAdjustmentPage(1);
                  }}
                />
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setAdjustmentPeriod("");
                  setAdjustmentStatus("all");
                  setAdjustmentPage(1);
                }}
              >
                Clear filters
              </Button>
            </div>
          </CardHeader>
          {adjustmentsQuery.error && (
            <p className="mx-4 mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {adjustmentsQuery.error instanceof ApiError
                ? adjustmentsQuery.error.message
                : "Unable to load adjustments."}
            </p>
          )}
          <CardContent className="p-0">
            <div className="overflow-x-auto px-4">
              <Table className="min-w-[900px] overflow-hidden rounded-lg border">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Date</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Requested window</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-28 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {adjustmentsQuery.isLoading &&
                    Array.from({ length: 5 }, (_, index) => (
                      <TableRow key={index}>
                        {Array.from({ length: 7 }, (_, cell) => (
                          <TableCell key={cell}>
                            <Skeleton className="h-5 w-20" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  {adjustments.map((adjustment) => {
                    const own = adjustment.requested_by === user?.id;
                    const canDecideRow =
                      canDecideAdjustment && adjustment.status === "PENDING" && !own;
                    return (
                      <TableRow key={adjustment.id}>
                        <TableCell className="whitespace-nowrap">
                          {formatDay(adjustment.attendance_date)}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">
                            {fullName(adjustment.employee)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {adjustment.employee?.employee_code}
                          </p>
                        </TableCell>
                        <TableCell>{typeLabels[adjustment.type] ?? adjustment.type}</TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {adjustment.type === "OVERTIME"
                            ? `${formatDateTime(adjustment.requested_from)} – ${formatDateTime(adjustment.requested_to)}`
                            : "—"}
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-muted-foreground">
                          {adjustment.reason}
                        </TableCell>
                        <TableCell>
                          <AdjustmentBadge status={adjustment.status} />
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            {canDecideRow && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  title={
                                    own
                                      ? "You cannot decide your own adjustment"
                                      : "Approve adjustment"
                                  }
                                  disabled={decidingId === adjustment.id}
                                  onClick={() =>
                                    void decideAdjustment(adjustment, "APPROVED")
                                  }
                                >
                                  {decidingId === adjustment.id ? (
                                    <Spinner className="size-4" />
                                  ) : (
                                    <Check />
                                  )}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  title="Reject adjustment"
                                  disabled={decidingId === adjustment.id}
                                  onClick={() =>
                                    void decideAdjustment(adjustment, "REJECTED")
                                  }
                                >
                                  <X />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!adjustmentsQuery.isLoading && !adjustments.length && (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-32 text-center text-muted-foreground"
                      >
                        No adjustment requests found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <Pager
              page={currentAdjustmentPage}
              pageCount={adjustmentPageCount}
              total={adjustmentsTotal}
              shown={adjustments.length}
              onPage={setAdjustmentPage}
              noun="adjustments"
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "summaries" && (
        <div className="space-y-4">
          {summaryError && (
            <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {summaryError}
            </p>
          )}
          <Card>
            <CardHeader className="gap-4 border-b">
              <div>
                <CardTitle>Monthly summaries</CardTitle>
                <CardDescription>
                  Closing a period freezes its numbers. Reopening is not
                  possible; corrections must go through an adjustment.
                </CardDescription>
              </div>
              <div className="space-y-2 sm:w-56">
                <Label htmlFor="summary-period">Period</Label>
                <Input
                  id="summary-period"
                  type="month"
                  value={summaryPeriod}
                  onChange={(event) => {
                    if (event.target.value) {
                      setSummaryPeriod(event.target.value);
                      setSummaryPage(1);
                    }
                  }}
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto px-4">
                <Table className="min-w-[1080px] overflow-hidden rounded-lg border">
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Employee</TableHead>
                      <TableHead>Work days</TableHead>
                      <TableHead>Present</TableHead>
                      <TableHead>Late</TableHead>
                      <TableHead>Absent</TableHead>
                      <TableHead>Leave</TableHead>
                      <TableHead>Overtime (h)</TableHead>
                      <TableHead>Holiday work (h)</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="w-24 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summariesQuery.isLoading &&
                      Array.from({ length: 5 }, (_, index) => (
                        <TableRow key={index}>
                          {Array.from({ length: 10 }, (_, cell) => (
                            <TableCell key={cell}>
                              <Skeleton className="h-5 w-16" />
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    {summaries.map((summary) => (
                      <TableRow key={summary.id}>
                        <TableCell>
                          <p className="font-medium">{fullName(summary.employee)}</p>
                          <p className="text-xs text-muted-foreground">
                            {summary.employee?.employee_code}
                          </p>
                        </TableCell>
                        <TableCell>{summary.work_days}</TableCell>
                        <TableCell>{summary.present_days}</TableCell>
                        <TableCell>{summary.late_count}</TableCell>
                        <TableCell>{summary.absent_days}</TableCell>
                        <TableCell>{summary.leave_days}</TableCell>
                        <TableCell>{hours(summary.overtime_hours)}</TableCell>
                        <TableCell>
                          {hours(summary.holiday_worked_hours)}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`rounded-full px-2 py-1 text-[10px] font-medium ${
                              summary.status === "CLOSED"
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {summary.status}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="View summary"
                              disabled={detailLoadingId === summary.id}
                              onClick={() => void openSummaryDetail(summary)}
                            >
                              {detailLoadingId === summary.id ? (
                                <Spinner className="size-4" />
                              ) : (
                                <Eye />
                              )}
                            </Button>
                            {canClose && summary.status === "OPEN" && (
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => {
                                  setActionError("");
                                  setCloseTarget(summary);
                                }}
                              >
                                Close
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {!summariesQuery.isLoading && !summaries.length && (
                      <TableRow>
                        <TableCell
                          colSpan={10}
                          className="h-32 text-center text-muted-foreground"
                        >
                          No summaries for this period. Generate them first.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              <Pager
                page={currentSummaryPage}
                pageCount={summaryPageCount}
                total={summariesTotal}
                shown={summaries.length}
                onPage={setSummaryPage}
                noun="summaries"
              />
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog
        open={Boolean(correctTarget)}
        onOpenChange={(open) => !correcting && !open && setCorrectTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Correct attendance log</DialogTitle>
            <DialogDescription>
              {correctTarget
                ? `${fullName(correctTarget.employee)} · ${formatDay(correctTarget.attendance_date)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveCorrection} className="space-y-4">
            {actionError && (
              <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {actionError}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="correct-in">Check in</Label>
                <Input
                  id="correct-in"
                  type="datetime-local"
                  value={correctForm.checkIn}
                  onChange={(event) =>
                    setCorrectForm({
                      ...correctForm,
                      checkIn: event.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="correct-out">Check out</Label>
                <Input
                  id="correct-out"
                  type="datetime-local"
                  value={correctForm.checkOut}
                  onChange={(event) =>
                    setCorrectForm({
                      ...correctForm,
                      checkOut: event.target.value,
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Clear this field to remove the check-out.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="correct-reason">Reason</Label>
              <Textarea
                id="correct-reason"
                required
                maxLength={1000}
                value={correctForm.reason}
                onChange={(event) =>
                  setCorrectForm({
                    ...correctForm,
                    reason: event.target.value,
                  })
                }
                placeholder="Why is this log being corrected?"
              />
            </div>
            <DialogFooter>
              <DialogClose
                render={<Button variant="outline" disabled={correcting} />}
              >
                Cancel
              </DialogClose>
              <Button type="submit" disabled={correcting}>
                {correcting && <Spinner />}
                {correcting ? "Saving..." : "Save correction"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={adjustmentFormOpen}
        onOpenChange={(open) => !savingAdjustment && setAdjustmentFormOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request adjustment</DialogTitle>
            <DialogDescription>
              This is the only path that can change a closed period.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveAdjustment} className="space-y-4">
            {actionError && (
              <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {actionError}
              </p>
            )}
            {canDecideAdjustment && can("employee.read") && (
              <div className="space-y-2">
                <Label>Employee</Label>
                <SelectMenu
                  ariaLabel="Adjustment employee"
                  value={adjustmentForm.employeeId}
                  placeholder="Myself"
                  options={employees.map((employee) => ({
                    value: employee.id,
                    label: `${employee.employee_code} · ${employee.first_name} ${employee.last_name}`,
                  }))}
                  onChange={(value) =>
                    setAdjustmentForm({
                      ...adjustmentForm,
                      employeeId: value,
                    })
                  }
                  disabled={employeesQuery.isLoading}
                />
                <p className="text-xs text-muted-foreground">
                  Leave empty to request for yourself. Requesting for someone
                  else requires the decide permission.
                </p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="adjustment-date">Attendance date</Label>
                <Input
                  id="adjustment-date"
                  type="date"
                  required
                  value={adjustmentForm.attendanceDate}
                  onChange={(event) =>
                    setAdjustmentForm({
                      ...adjustmentForm,
                      attendanceDate: event.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Type</Label>
                <SelectMenu
                  ariaLabel="Adjustment type"
                  value={adjustmentForm.type}
                  options={adjustmentTypes}
                  onChange={(value) =>
                    setAdjustmentForm({ ...adjustmentForm, type: value })
                  }
                />
              </div>
            </div>
            {adjustmentForm.type === "OVERTIME" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="adjustment-from">Overtime from</Label>
                  <Input
                    id="adjustment-from"
                    type="datetime-local"
                    required
                    value={adjustmentForm.requestedFrom}
                    onChange={(event) =>
                      setAdjustmentForm({
                        ...adjustmentForm,
                        requestedFrom: event.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="adjustment-to">Overtime to</Label>
                  <Input
                    id="adjustment-to"
                    type="datetime-local"
                    required
                    value={adjustmentForm.requestedTo}
                    onChange={(event) =>
                      setAdjustmentForm({
                        ...adjustmentForm,
                        requestedTo: event.target.value,
                      })
                    }
                  />
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="adjustment-reason">Reason</Label>
              <Textarea
                id="adjustment-reason"
                required
                maxLength={2000}
                value={adjustmentForm.reason}
                onChange={(event) =>
                  setAdjustmentForm({
                    ...adjustmentForm,
                    reason: event.target.value,
                  })
                }
                placeholder="Explain what needs correcting"
              />
            </div>
            <DialogFooter>
              <DialogClose
                render={<Button variant="outline" disabled={savingAdjustment} />}
              >
                Cancel
              </DialogClose>
              <Button type="submit" disabled={savingAdjustment}>
                {savingAdjustment && <Spinner />}
                {savingAdjustment ? "Submitting..." : "Submit request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(closeTarget)}
        onOpenChange={(open) => !closing && !open && setCloseTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close period {closeTarget?.period}?</DialogTitle>
            <DialogDescription>
              The summary for {closeTarget ? fullName(closeTarget.employee) : ""}{" "}
              will be recalculated once and frozen. Logs, check-ins and leave
              cancellations touching this period will be rejected afterwards.
              Only an approved adjustment can change it.
            </DialogDescription>
          </DialogHeader>
          {actionError && (
            <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {actionError}
            </p>
          )}
          <DialogFooter>
            <DialogClose
              render={<Button variant="outline" disabled={closing} />}
            >
              Cancel
            </DialogClose>
            <Button
              variant="destructive"
              disabled={closing}
              onClick={() => closeTarget && void closeSummary(closeTarget)}
            >
              {closing ? <Spinner /> : null}
              {closing ? "Closing..." : "Close period"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open) => !open && setDetail(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Summary · {detail ? fullName(detail.summary.employee) : ""}
            </DialogTitle>
            <DialogDescription>
              {detail?.summary.period}. Stored values are frozen; calculated
              values reflect the latest logs and adjustments.
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                {[
                  ["Work days", detail.summary.work_days, detail.calculated.work_days],
                  [
                    "Present",
                    detail.summary.present_days,
                    detail.calculated.present_days,
                  ],
                  ["Late", detail.summary.late_count, detail.calculated.late_count],
                  ["Absent", detail.summary.absent_days, detail.calculated.absent_days],
                  ["Leave", detail.summary.leave_days, detail.calculated.leave_days],
                  [
                    "Overtime (h)",
                    hours(detail.summary.overtime_hours),
                    hours(detail.calculated.overtime_hours),
                  ],
                  [
                    "Holiday work (h)",
                    hours(detail.summary.holiday_worked_hours),
                    hours(detail.calculated.holiday_worked_hours),
                  ],
                ].map(([label, stored, calculated]) => (
                  <div key={String(label)} className="rounded-md border p-2">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="font-medium">{String(stored)}</p>
                    {String(stored) !== String(calculated) && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        now {String(calculated)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <div className="max-h-80 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Worked</TableHead>
                      <TableHead>Late</TableHead>
                      <TableHead>Overtime</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.days.map((day) => (
                      <TableRow key={day.date}>
                        <TableCell>{formatDay(day.date)}</TableCell>
                        <TableCell>
                          <StatusBadge status={day.status} />
                        </TableCell>
                        <TableCell>{day.worked_minutes} min</TableCell>
                        <TableCell>{day.late_minutes || "—"}</TableCell>
                        <TableCell>{day.overtime_minutes || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Close
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {activeTab === "my" && !hasEmployeeLink && (
        <p className="text-sm text-muted-foreground">
          Need help? Ask HR to link your user account to an employee record.
        </p>
      )}
    </main>
  );
}
