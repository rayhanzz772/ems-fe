"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Timer, Trash2 } from "lucide-react";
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
  Switch,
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

type Shift = {
  id: string;
  name: string;
  code: string;
  branchId: string;
  branchName: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  crossesMidnight: boolean;
  workDays: number[];
  status: boolean;
};

type ShiftApi = {
  id: string | number;
  name?: string | null;
  code?: string | null;
  branch_id?: string | null;
  branch?: { name?: string } | null;
  start_time?: string;
  end_time?: string;
  grace_minutes?: number | string;
  crosses_midnight?: boolean;
  work_days?: number[] | null;
  status?: boolean;
};

type EmployeeShift = {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  shiftId: string;
  shiftName: string;
  effectiveFrom: string;
  effectiveTo: string;
};

type EmployeeShiftApi = {
  id: string | number;
  employee_id?: string | number;
  shift_id?: string | number;
  effective_from?: string;
  effective_to?: string | null;
  employee?: {
    id?: string | number;
    employee_code?: string;
    first_name?: string;
    last_name?: string;
  } | null;
  shift?: { id?: string | number; name?: string } | null;
};

type EmployeeOption = {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  status: boolean;
  employment_status: string;
};

type BranchOption = { id: string; name: string };

const pageSize = 10;
const weekdays = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
];

const emptyShiftForm = {
  name: "",
  code: "",
  branchId: "",
  startTime: "09:00",
  endTime: "17:00",
  graceMinutes: "0",
  workDays: [1, 2, 3, 4, 5],
  status: true,
};

const emptyAssignForm = {
  employeeId: "",
  shiftId: "",
  effectiveFrom: "",
  effectiveTo: "",
};

function normalizeShift(value: ShiftApi): Shift {
  const grace = Number(value.grace_minutes ?? 0);
  return {
    id: String(value.id),
    name: value.name ?? "",
    code: value.code ?? "",
    branchId: String(value.branch_id ?? ""),
    branchName: value.branch?.name ?? "",
    startTime: String(value.start_time ?? "").slice(0, 5),
    endTime: String(value.end_time ?? "").slice(0, 5),
    graceMinutes: Number.isFinite(grace) ? grace : 0,
    crossesMidnight: value.crosses_midnight ?? false,
    workDays: Array.isArray(value.work_days) ? value.work_days : [],
    status: value.status ?? true,
  };
}

function normalizeAssignment(value: EmployeeShiftApi): EmployeeShift {
  return {
    id: String(value.id),
    employeeId: String(value.employee_id ?? value.employee?.id ?? ""),
    employeeCode: value.employee?.employee_code ?? "",
    employeeName:
      [value.employee?.first_name, value.employee?.last_name]
        .filter(Boolean)
        .join(" ") || "Unknown employee",
    shiftId: String(value.shift_id ?? value.shift?.id ?? ""),
    shiftName: value.shift?.name ?? "",
    effectiveFrom: String(value.effective_from ?? "").slice(0, 10),
    effectiveTo: value.effective_to ? String(value.effective_to).slice(0, 10) : "",
  };
}

function formatDate(value: string) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date);
}

function workDayLabel(days: number[]) {
  if (days.length === 7) return "Every day";
  if (days.join(",") === "1,2,3,4,5") return "Mon–Fri";
  if (days.join(",") === "1,2,3,4,5,6") return "Mon–Sat";
  return weekdays
    .filter((day) => days.includes(day.value))
    .map((day) => day.label)
    .join(", ") || "—";
}

export default function ShiftsPage() {
  const queryClient = useQueryClient();
  const { can, loading: authLoading } = useAuth();
  const canCreate = can("shift.create");
  const canUpdate = can("shift.update");
  const canDelete = can("shift.delete");
  const canAssign = can("shift.assign");
  const [tab, setTab] = useState<"shifts" | "assignments">("shifts");
  const [page, setPage] = useState(1);
  const [assignmentPage, setAssignmentPage] = useState(1);
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [shiftForm, setShiftForm] = useState(emptyShiftForm);
  const [shiftFormOpen, setShiftFormOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [savingShift, setSavingShift] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Shift | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [assignForm, setAssignForm] = useState(emptyAssignForm);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [actionError, setActionError] = useState("");

  const shiftsQuery = useQuery({
    queryKey: ["shifts", page],
    enabled: !authLoading && can("shift.read"),
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        per_page: String(pageSize),
      });
      const response = await api.get<ApiResponse<ShiftApi[]>>(
        `/attendance/shifts?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return {
        shifts: rows.map(normalizeShift),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  const assignmentsQuery = useQuery({
    queryKey: ["employee-shifts", assignmentPage, employeeFilter],
    enabled: !authLoading && can("shift.read") && tab === "assignments",
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(assignmentPage),
        per_page: String(pageSize),
      });
      if (employeeFilter !== "all") params.set("employee_id", employeeFilter);
      const response = await api.get<ApiResponse<EmployeeShiftApi[]>>(
        `/attendance/employee-shifts?${params.toString()}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return {
        assignments: rows.map(normalizeAssignment),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  const shiftOptionsQuery = useQuery({
    queryKey: ["shifts", "assign-options"],
    enabled: !authLoading && can("shift.read") && tab === "assignments",
    queryFn: async () => {
      const response = await api.get<ApiResponse<ShiftApi[]>>(
        "/attendance/shifts?page=1&per_page=100",
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return rows.map(normalizeShift).filter((shift) => shift.status);
    },
  });

  const employeesQuery = useQuery({
    queryKey: ["employees", "shift-options"],
    enabled: !authLoading && can("employee.read") && (canAssign || can("shift.read")),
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

  const branchesQuery = useQuery({
    queryKey: ["branches", "shift-options"],
    enabled: !authLoading && can("branch.read") && (canCreate || canUpdate),
    queryFn: async () => {
      const response = await api.get<ApiResponse<BranchOption[]>>(
        "/branches?page=1&per_page=100&status=true",
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      return rows.map((branch) => ({ id: String(branch.id), name: branch.name }));
    },
  });

  const shifts = shiftsQuery.data?.shifts ?? [];
  const shiftTotal = shiftsQuery.data?.total ?? 0;
  const shiftPageCount = Math.max(1, Math.ceil(shiftTotal / pageSize));
  const currentShiftPage = Math.min(page, shiftPageCount);
  const shiftPages = getPaginationRange(currentShiftPage, shiftPageCount);
  const assignments = assignmentsQuery.data?.assignments ?? [];
  const assignmentTotal = assignmentsQuery.data?.total ?? 0;
  const assignmentPageCount = Math.max(1, Math.ceil(assignmentTotal / pageSize));
  const currentAssignmentPage = Math.min(assignmentPage, assignmentPageCount);
  const assignmentPages = getPaginationRange(
    currentAssignmentPage,
    assignmentPageCount,
  );
  const employees = employeesQuery.data ?? [];
  const employeeOptions = [
    { value: "all", label: "All employees" },
    ...employees.map((employee) => ({
      value: employee.id,
      label: `${employee.employee_code} · ${employee.first_name} ${employee.last_name}`,
    })),
  ];
  const shiftOptions = (shiftOptionsQuery.data ?? shifts).map((shift) => ({
    value: shift.id,
    label: `${shift.name} (${shift.code})`,
  }));
  const error = shiftsQuery.error
    ? shiftsQuery.error instanceof ApiError
      ? shiftsQuery.error.message
      : "Unable to load shifts."
    : assignmentsQuery.error
      ? assignmentsQuery.error instanceof ApiError
        ? assignmentsQuery.error.message
        : "Unable to load shift assignments."
      : "";

  function openCreateShift() {
    if (!canCreate) return;
    setEditingShift(null);
    setShiftForm({ ...emptyShiftForm, workDays: [1, 2, 3, 4, 5] });
    setActionError("");
    setShiftFormOpen(true);
  }

  function openEditShift(shift: Shift) {
    if (!canUpdate) return;
    setEditingShift(shift);
    setShiftForm({
      name: shift.name,
      code: shift.code,
      branchId: shift.branchId,
      startTime: shift.startTime,
      endTime: shift.endTime,
      graceMinutes: String(shift.graceMinutes),
      workDays: shift.workDays.length ? shift.workDays : [1, 2, 3, 4, 5],
      status: shift.status,
    });
    setActionError("");
    setShiftFormOpen(true);
  }

  async function saveShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingShift) return;
    setActionError("");

    const name = shiftForm.name.trim();
    const code = shiftForm.code.trim();
    if (!name || !code) {
      setActionError("Name and code are required.");
      return;
    }
    if (shiftForm.startTime === shiftForm.endTime) {
      setActionError("Start and end time must differ; 24-hour shifts are not supported.");
      return;
    }
    if (!shiftForm.workDays.length) {
      setActionError("Select at least one working day.");
      return;
    }
    const grace = Number(shiftForm.graceMinutes);
    if (!Number.isInteger(grace) || grace < 0 || grace > 240) {
      setActionError("Grace minutes must be a whole number between 0 and 240.");
      return;
    }

    const values = {
      name,
      code,
      branch_id: shiftForm.branchId || null,
      start_time: shiftForm.startTime,
      end_time: shiftForm.endTime,
      grace_minutes: grace,
      work_days: shiftForm.workDays,
      status: shiftForm.status,
    };

    setSavingShift(true);
    try {
      if (editingShift) {
        await api.put(
          `/attendance/shifts/${encodeURIComponent(editingShift.id)}/update`,
          values,
        );
      } else {
        await api.post("/attendance/shifts/create", values);
      }
      setShiftFormOpen(false);
      showSuccess(editingShift ? "Shift updated" : "Shift created");
      await queryClient.invalidateQueries({ queryKey: ["shifts"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to save shift.";
      setActionError(message);
      showError("Unable to save shift", message);
    } finally {
      setSavingShift(false);
    }
  }

  async function deleteShift(shift: Shift) {
    if (deleting || !canDelete) return;
    setActionError("");
    setDeleting(true);
    try {
      await api.delete(
        `/attendance/shifts/${encodeURIComponent(shift.id)}/delete`,
      );
      setDeleteTarget(null);
      showSuccess("Shift deleted");
      await queryClient.invalidateQueries({ queryKey: ["shifts"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to delete shift.";
      setActionError(message);
      showError("Unable to delete shift", message);
    } finally {
      setDeleting(false);
    }
  }

  async function saveAssignment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (assigning || !canAssign) return;
    setActionError("");

    if (
      !assignForm.employeeId ||
      !assignForm.shiftId ||
      !assignForm.effectiveFrom
    ) {
      setActionError("Employee, shift and effective date are required.");
      return;
    }
    if (
      assignForm.effectiveTo &&
      assignForm.effectiveTo < assignForm.effectiveFrom
    ) {
      setActionError("End date must be on or after the start date.");
      return;
    }

    setAssigning(true);
    try {
      await api.post("/attendance/employee-shifts/assign", {
        employee_id: assignForm.employeeId,
        shift_id: assignForm.shiftId,
        effective_from: assignForm.effectiveFrom,
        effective_to: assignForm.effectiveTo || null,
      });
      setAssignOpen(false);
      setAssignForm(emptyAssignForm);
      showSuccess("Shift assigned");
      await queryClient.invalidateQueries({ queryKey: ["employee-shifts"] });
      await queryClient.invalidateQueries({ queryKey: ["shifts"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to assign shift.";
      setActionError(message);
      showError("Unable to assign shift", message);
    } finally {
      setAssigning(false);
    }
  }

  function toggleWorkDay(value: number) {
    setShiftForm((current) => ({
      ...current,
      workDays: current.workDays.includes(value)
        ? current.workDays.filter((day) => day !== value)
        : [...current.workDays, value].sort((left, right) => left - right),
    }));
  }

  if (authLoading) return null;
  if (!can("shift.read")) {
    return <AccessDenied />;
  }

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Shifts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Working schedules and effective-dated employee assignments.
            Attendance cannot be recorded until a shift is assigned.
          </p>
        </div>
        <div className="flex gap-2">
          {tab === "assignments" && canAssign && (
            <Button
              onClick={() => {
                setAssignForm(emptyAssignForm);
                setActionError("");
                setAssignOpen(true);
              }}
            >
              <Plus /> Assign shift
            </Button>
          )}
          {tab === "shifts" && canCreate && (
            <Button onClick={openCreateShift}>
              <Plus /> Add shift
            </Button>
          )}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button
          variant={tab === "shifts" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("shifts")}
        >
          Shifts
        </Button>
        <Button
          variant={tab === "assignments" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("assignments")}
        >
          Assignments
        </Button>
      </div>

      {error && (
        <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {tab === "shifts" ? (
        <Card>
          <CardHeader>
            <CardTitle>Shift templates</CardTitle>
            <CardDescription>
              Overnight shifts are detected automatically when the end time is
              earlier than the start time.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto px-4">
              <Table className="min-w-[880px] overflow-hidden rounded-lg border">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-16">No.</TableHead>
                    <TableHead>Shift</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Grace</TableHead>
                    <TableHead>Working days</TableHead>
                    <TableHead>Branch</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-24 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shiftsQuery.isLoading &&
                    Array.from({ length: 4 }, (_, index) => (
                      <TableRow key={index}>
                        {Array.from({ length: 8 }, (_, cell) => (
                          <TableCell key={cell}>
                            <Skeleton className="h-5 w-20" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  {shifts.map((shift, index) => (
                    <TableRow key={shift.id}>
                      <TableCell className="text-muted-foreground">
                        {(currentShiftPage - 1) * pageSize + index + 1}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{shift.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {shift.code}
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {shift.startTime}–{shift.endTime}
                        {shift.crossesMidnight && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            overnight
                          </span>
                        )}
                      </TableCell>
                      <TableCell>{shift.graceMinutes} min</TableCell>
                      <TableCell className="text-muted-foreground">
                        {workDayLabel(shift.workDays)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {shift.branchName || "All branches"}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            shift.status
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {shift.status ? "Active" : "Inactive"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {canUpdate && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Edit shift"
                              onClick={() => openEditShift(shift)}
                            >
                              <Pencil />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Delete shift"
                              onClick={() => {
                                setActionError("");
                                setDeleteTarget(shift);
                              }}
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!shiftsQuery.isLoading && !shifts.length && (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="h-32 text-center text-muted-foreground"
                      >
                        No shifts yet. Add a shift before assigning employees.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-col gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Showing {shiftTotal ? (currentShiftPage - 1) * pageSize + 1 : 0}-
                {Math.min((currentShiftPage - 1) * pageSize + shifts.length, shiftTotal)}{" "}
                of {shiftTotal} shifts
              </p>
              <Pagination className="mx-0 w-auto justify-end">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(event) => {
                        event.preventDefault();
                        setPage(Math.max(1, currentShiftPage - 1));
                      }}
                      disabled={currentShiftPage === 1}
                    />
                  </PaginationItem>
                  {shiftPages.map((item, index) =>
                    item === "ellipsis" ? (
                      <PaginationItem key={`ellipsis-${index}`}>
                        <PaginationEllipsis />
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={item}>
                        <PaginationLink
                          href="#"
                          isActive={item === currentShiftPage}
                          onClick={(event) => {
                            event.preventDefault();
                            setPage(item);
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
                        setPage(Math.min(shiftPageCount, currentShiftPage + 1));
                      }}
                      disabled={currentShiftPage === shiftPageCount}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="gap-4 border-b">
            <div>
              <CardTitle>Employee assignments</CardTitle>
              <CardDescription>
                Assignments are effective-dated. Changing today&apos;s shift
                does not rewrite last month&apos;s summary.
              </CardDescription>
            </div>
            <SelectMenu
              ariaLabel="Filter assignments by employee"
              className="sm:w-80"
              value={employeeFilter}
              options={employeeOptions}
              onChange={(value) => {
                setEmployeeFilter(value);
                setAssignmentPage(1);
              }}
              disabled={!can("employee.read")}
            />
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto px-4">
              <Table className="min-w-[760px] overflow-hidden rounded-lg border">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-16">No.</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Shift</TableHead>
                    <TableHead>Effective from</TableHead>
                    <TableHead>Effective to</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignmentsQuery.isLoading &&
                    Array.from({ length: 4 }, (_, index) => (
                      <TableRow key={index}>
                        {Array.from({ length: 5 }, (_, cell) => (
                          <TableCell key={cell}>
                            <Skeleton className="h-5 w-24" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  {assignments.map((assignment, index) => (
                    <TableRow key={assignment.id}>
                      <TableCell className="text-muted-foreground">
                        {(currentAssignmentPage - 1) * pageSize + index + 1}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{assignment.employeeName}</p>
                        <p className="text-xs text-muted-foreground">
                          {assignment.employeeCode}
                        </p>
                      </TableCell>
                      <TableCell>{assignment.shiftName}</TableCell>
                      <TableCell>{formatDate(assignment.effectiveFrom)}</TableCell>
                      <TableCell>
                        {assignment.effectiveTo
                          ? formatDate(assignment.effectiveTo)
                          : "Ongoing"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!assignmentsQuery.isLoading && !assignments.length && (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="h-32 text-center text-muted-foreground"
                      >
                        No shift assignments found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-col gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Showing{" "}
                {assignmentTotal
                  ? (currentAssignmentPage - 1) * pageSize + 1
                  : 0}
                -
                {Math.min(
                  (currentAssignmentPage - 1) * pageSize + assignments.length,
                  assignmentTotal,
                )}{" "}
                of {assignmentTotal} assignments
              </p>
              <Pagination className="mx-0 w-auto justify-end">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(event) => {
                        event.preventDefault();
                        setAssignmentPage(
                          Math.max(1, currentAssignmentPage - 1),
                        );
                      }}
                      disabled={currentAssignmentPage === 1}
                    />
                  </PaginationItem>
                  {assignmentPages.map((item, index) =>
                    item === "ellipsis" ? (
                      <PaginationItem key={`ellipsis-${index}`}>
                        <PaginationEllipsis />
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={item}>
                        <PaginationLink
                          href="#"
                          isActive={item === currentAssignmentPage}
                          onClick={(event) => {
                            event.preventDefault();
                            setAssignmentPage(item);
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
                        setAssignmentPage(
                          Math.min(assignmentPageCount, currentAssignmentPage + 1),
                        );
                      }}
                      disabled={currentAssignmentPage === assignmentPageCount}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={shiftFormOpen}
        onOpenChange={(open) => !savingShift && setShiftFormOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingShift ? "Edit shift" : "Add shift"}
            </DialogTitle>
            <DialogDescription>
              Work days use ISO weekdays: Monday is 1, Sunday is 7.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveShift} className="space-y-4">
            {actionError && (
              <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {actionError}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="shift-name">Name</Label>
                <Input
                  id="shift-name"
                  required
                  maxLength={255}
                  value={shiftForm.name}
                  onChange={(event) =>
                    setShiftForm({ ...shiftForm, name: event.target.value })
                  }
                  placeholder="e.g. Morning shift"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shift-code">Code</Label>
                <Input
                  id="shift-code"
                  required
                  maxLength={50}
                  value={shiftForm.code}
                  onChange={(event) =>
                    setShiftForm({ ...shiftForm, code: event.target.value })
                  }
                  placeholder="e.g. MORNING"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shift-start">Start time</Label>
                <Input
                  id="shift-start"
                  type="time"
                  required
                  value={shiftForm.startTime}
                  onChange={(event) =>
                    setShiftForm({ ...shiftForm, startTime: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shift-end">End time</Label>
                <Input
                  id="shift-end"
                  type="time"
                  required
                  value={shiftForm.endTime}
                  onChange={(event) =>
                    setShiftForm({ ...shiftForm, endTime: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shift-grace">Grace minutes</Label>
                <Input
                  id="shift-grace"
                  type="number"
                  min={0}
                  max={240}
                  value={shiftForm.graceMinutes}
                  onChange={(event) =>
                    setShiftForm({
                      ...shiftForm,
                      graceMinutes: event.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Branch</Label>
                <SelectMenu
                  ariaLabel="Shift branch"
                  value={shiftForm.branchId}
                  placeholder="All branches"
                  options={[
                    { value: "", label: "All branches" },
                    ...(branchesQuery.data ?? []).map((branch) => ({
                      value: branch.id,
                      label: branch.name,
                    })),
                  ]}
                  onChange={(value) =>
                    setShiftForm({ ...shiftForm, branchId: value })
                  }
                  disabled={branchesQuery.isLoading}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Working days</Label>
              <div className="flex flex-wrap gap-2">
                {weekdays.map((day) => (
                  <Button
                    key={day.value}
                    type="button"
                    size="xs"
                    variant={
                      shiftForm.workDays.includes(day.value)
                        ? "default"
                        : "outline"
                    }
                    aria-pressed={shiftForm.workDays.includes(day.value)}
                    onClick={() => toggleWorkDay(day.value)}
                  >
                    {day.label}
                  </Button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Active</p>
                <p className="text-xs text-muted-foreground">
                  Inactive shifts cannot be assigned to employees.
                </p>
              </div>
              <Switch
                checked={shiftForm.status}
                onCheckedChange={(checked) =>
                  setShiftForm({ ...shiftForm, status: checked })
                }
                aria-label="Shift active"
              />
            </div>
            <DialogFooter>
              <DialogClose
                render={<Button variant="outline" disabled={savingShift} />}
              >
                Cancel
              </DialogClose>
              <Button type="submit" disabled={savingShift}>
                {savingShift && <Spinner />}
                {savingShift
                  ? "Saving..."
                  : editingShift
                    ? "Save changes"
                    : "Add shift"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={assignOpen}
        onOpenChange={(open) => !assigning && setAssignOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign shift</DialogTitle>
            <DialogDescription>
              Overlapping periods for the same employee are rejected. Check-in
              will fail until an assignment covers today.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveAssignment} className="space-y-4">
            {actionError && (
              <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {actionError}
              </p>
            )}
            <div className="space-y-2">
              <Label>Employee</Label>
              <SelectMenu
                ariaLabel="Employee to assign"
                value={assignForm.employeeId}
                placeholder="Select an employee"
                options={employees.map((employee) => ({
                  value: employee.id,
                  label: `${employee.employee_code} · ${employee.first_name} ${employee.last_name}`,
                }))}
                onChange={(value) =>
                  setAssignForm({ ...assignForm, employeeId: value })
                }
                disabled={employeesQuery.isLoading}
              />
            </div>
            <div className="space-y-2">
              <Label>Shift</Label>
              <SelectMenu
                ariaLabel="Shift to assign"
                value={assignForm.shiftId}
                placeholder="Select a shift"
                options={shiftOptions}
                onChange={(value) =>
                  setAssignForm({ ...assignForm, shiftId: value })
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="assign-from">Effective from</Label>
                <Input
                  id="assign-from"
                  type="date"
                  required
                  value={assignForm.effectiveFrom}
                  onChange={(event) =>
                    setAssignForm({
                      ...assignForm,
                      effectiveFrom: event.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="assign-to">Effective to</Label>
                <Input
                  id="assign-to"
                  type="date"
                  value={assignForm.effectiveTo}
                  onChange={(event) =>
                    setAssignForm({
                      ...assignForm,
                      effectiveTo: event.target.value,
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Leave empty for an ongoing assignment.
                </p>
              </div>
            </div>
            <DialogFooter>
              <DialogClose
                render={<Button variant="outline" disabled={assigning} />}
              >
                Cancel
              </DialogClose>
              <Button type="submit" disabled={assigning}>
                {assigning && <Spinner />}
                {assigning ? "Assigning..." : "Assign shift"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete shift?</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-foreground">
                {deleteTarget?.name}
              </span>{" "}
              will be removed. A shift used by assignments or attendance logs
              cannot be deleted.
            </DialogDescription>
          </DialogHeader>
          {actionError && (
            <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {actionError}
            </p>
          )}
          <DialogFooter>
            <DialogClose
              render={<Button variant="outline" disabled={deleting} />}
            >
              Cancel
            </DialogClose>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={() => deleteTarget && void deleteShift(deleteTarget)}
            >
              <Trash2 /> {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {!shiftsQuery.isLoading && !shifts.length && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Timer className="size-4" />
          Employees without an assignment fall back to Monday–Friday for leave
          duration, but cannot check in.
        </p>
      )}
    </main>
  );
}
