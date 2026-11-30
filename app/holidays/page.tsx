"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Pencil, Plus, Trash2 } from "lucide-react";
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

type HolidayType =
  | "NASIONAL"
  | "CUTI_BERSAMA"
  | "KEAGAMAAN"
  | "LOKAL_PER_CABANG";

type Holiday = {
  id: string;
  date: string;
  name: string;
  type: HolidayType;
  branchId: string;
  branchName: string;
  status: boolean;
};

type HolidayApi = {
  id: string | number;
  date: string;
  name?: string | null;
  type?: HolidayType;
  branch_id?: string | null;
  status?: boolean;
  branch?: { id?: string | number; name?: string } | null;
};

type BranchOption = { id: string; name: string };
type BranchListData = BranchOption[] | { items?: BranchOption[] };
type HolidayListData = HolidayApi[];

const pageSize = 20;

const typeOptions: { value: HolidayType; label: string }[] = [
  { value: "NASIONAL", label: "National holiday" },
  { value: "CUTI_BERSAMA", label: "Collective leave" },
  { value: "KEAGAMAAN", label: "Religious holiday" },
  { value: "LOKAL_PER_CABANG", label: "Branch holiday" },
];

const typeLabels: Record<HolidayType, string> = {
  NASIONAL: "National holiday",
  CUTI_BERSAMA: "Collective leave",
  KEAGAMAAN: "Religious holiday",
  LOKAL_PER_CABANG: "Branch holiday",
};

const emptyForm = {
  date: "",
  name: "",
  type: "NASIONAL" as HolidayType,
  branchId: "",
};

function thisYear() {
  return new Date().getFullYear();
}

function normalizeHoliday(value: HolidayApi): Holiday {
  return {
    id: String(value.id),
    date: String(value.date).slice(0, 10),
    name: value.name ?? "",
    type: value.type ?? "NASIONAL",
    branchId: String(value.branch_id ?? ""),
    branchName: value.branch?.name ?? "",
    status: value.status ?? true,
  };
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date);
}

export default function HolidaysPage() {
  const queryClient = useQueryClient();
  const { can, loading: authLoading } = useAuth();
  const canManage = can("holiday.manage");
  const [year, setYear] = useState(String(thisYear()));
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Holiday | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(() => new Set());
  const [actionError, setActionError] = useState("");

  const yearOptions = ["all", ...Array.from({ length: 6 }, (_, index) =>
    String(thisYear() - 1 + index),
  )].map((value) => ({
    value,
    label: value === "all" ? "All years" : value,
  }));

  const statusOptions = [
    { value: "all", label: "All statuses" },
    { value: "true", label: "Active" },
    { value: "false", label: "Inactive" },
  ];

  const filterTypeOptions = [
    { value: "all", label: "All types" },
    ...typeOptions,
  ];

  const holidaysQuery = useQuery({
    queryKey: ["holidays", year, typeFilter, statusFilter, page],
    enabled: !authLoading && can("holiday.read"),
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        per_page: String(pageSize),
      });
      if (year !== "all") params.set("year", year);
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);

      const response = await api.get<ApiResponse<HolidayListData>>(
        `/holidays?${params.toString()}`,
      );
      const data = response.data;
      const rows = Array.isArray(data) ? data : [];
      return {
        holidays: rows.map(normalizeHoliday),
        total: getPaginationTotal(response.metadata, rows.length),
      };
    },
  });

  const branchesQuery = useQuery({
    queryKey: ["branches", "holiday-options"],
    enabled: !authLoading && canManage && can("branch.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<BranchListData>>(
        "/branches?page=1&per_page=100&status=true",
      );
      const data = response.data;
      const rows = Array.isArray(data) ? data : (data.items ?? []);
      return rows.map((branch) => ({
        id: String(branch.id),
        name: branch.name ?? "",
      }));
    },
  });

  const holidays = holidaysQuery.data?.holidays ?? [];
  const total = holidaysQuery.data?.total ?? 0;
  const loading = holidaysQuery.isLoading;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pageCount);
  const paginationPages = getPaginationRange(currentPage, pageCount);
  const error = holidaysQuery.error
    ? holidaysQuery.error instanceof ApiError
      ? holidaysQuery.error.message
      : "Unable to load holidays."
    : "";

  function openCreate() {
    if (!canManage) return;
    setEditing(null);
    setForm({ ...emptyForm, date: `${thisYear()}-01-01` });
    setActionError("");
    setFormOpen(true);
  }

  function openEdit(holiday: Holiday) {
    if (!canManage) return;
    setEditing(holiday);
    setForm({
      date: holiday.date,
      name: holiday.name,
      type: holiday.type,
      branchId: holiday.branchId,
    });
    setActionError("");
    setFormOpen(true);
  }

  async function saveHoliday(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !canManage) return;
    setActionError("");

    const name = form.name.trim();
    if (!form.date) {
      setActionError("Date is required.");
      return;
    }
    if (!name) {
      setActionError("Holiday name is required.");
      return;
    }
    if (form.type === "LOKAL_PER_CABANG" && !form.branchId) {
      setActionError("Branch holidays require a branch.");
      return;
    }

    const values = {
      date: form.date,
      name,
      type: form.type,
      branch_id:
        form.type === "LOKAL_PER_CABANG" ? form.branchId : null,
    };

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/holidays/${encodeURIComponent(editing.id)}/update`, values);
      } else {
        await api.post("/holidays/create", values);
      }
      setFormOpen(false);
      showSuccess(editing ? "Holiday updated" : "Holiday created");
      await queryClient.invalidateQueries({ queryKey: ["holidays"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to save holiday.";
      setActionError(message);
      showError("Unable to save holiday", message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(holiday: Holiday) {
    if (!canManage || togglingIds.has(holiday.id)) return;
    setActionError("");
    setTogglingIds((current) => new Set(current).add(holiday.id));
    try {
      await api.put(`/holidays/${encodeURIComponent(holiday.id)}/update`, {
        status: !holiday.status,
      });
      showSuccess("Holiday status updated");
      await queryClient.invalidateQueries({ queryKey: ["holidays"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to update holiday status.";
      setActionError(message);
      showError("Unable to update holiday status", message);
    } finally {
      setTogglingIds((current) => {
        const next = new Set(current);
        next.delete(holiday.id);
        return next;
      });
    }
  }

  async function deleteHoliday(holiday: Holiday) {
    if (deleting || !canManage) return;
    setActionError("");
    setDeleting(true);
    try {
      await api.delete(`/holidays/${encodeURIComponent(holiday.id)}/delete`);
      setDeleteTarget(null);
      showSuccess("Holiday deleted");
      await queryClient.invalidateQueries({ queryKey: ["holidays"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to delete holiday.";
      setActionError(message);
      showError("Unable to delete holiday", message);
    } finally {
      setDeleting(false);
    }
  }

  if (authLoading) return null;
  if (!can("holiday.read")) {
    return <AccessDenied />;
  }

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Holidays</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Public and company holidays. A holiday removes the attendance
            requirement and reduces work days in the monthly summary.
          </p>
        </div>
        {canManage && (
          <Button className="w-full sm:w-auto" onClick={openCreate}>
            <Plus /> Add holiday
          </Button>
        )}
      </section>

      <Card>
        <CardHeader className="gap-4 border-b">
          <div>
            <CardTitle>Holiday calendar</CardTitle>
            <CardDescription>
              Collective leave does not deduct leave balance.
            </CardDescription>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <SelectMenu
              ariaLabel="Filter by year"
              value={year}
              options={yearOptions}
              onChange={(value) => {
                setYear(value);
                setPage(1);
              }}
            />
            <SelectMenu
              ariaLabel="Filter by type"
              value={typeFilter}
              options={filterTypeOptions}
              onChange={(value) => {
                setTypeFilter(value);
                setPage(1);
              }}
            />
            <SelectMenu
              ariaLabel="Filter by status"
              value={statusFilter}
              options={statusOptions}
              onChange={(value) => {
                setStatusFilter(value);
                setPage(1);
              }}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error && (
            <p className="mx-4 mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="overflow-x-auto px-4">
            <Table className="min-w-[820px] overflow-hidden rounded-lg border">
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="w-16">No.</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Holiday</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-32 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading &&
                  Array.from({ length: 5 }, (_, index) => (
                    <TableRow key={index}>
                      {Array.from({ length: 7 }, (_, cell) => (
                        <TableCell key={cell}>
                          <Skeleton className="h-5 w-24" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                {holidays.map((holiday, index) => (
                  <TableRow key={holiday.id}>
                    <TableCell className="text-muted-foreground">
                      {(currentPage - 1) * pageSize + index + 1}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(holiday.date)}
                    </TableCell>
                    <TableCell className="font-medium">{holiday.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {typeLabels[holiday.type]}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {holiday.branchName || "All branches"}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={holiday.status}
                        disabled={!canManage || togglingIds.has(holiday.id)}
                        onCheckedChange={() => void toggleStatus(holiday)}
                        aria-label={`Turn holiday ${holiday.status ? "off" : "on"}`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Edit holiday"
                            onClick={() => openEdit(holiday)}
                          >
                            <Pencil />
                          </Button>
                        )}
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Delete holiday"
                            onClick={() => {
                              setActionError("");
                              setDeleteTarget(holiday);
                            }}
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {!loading && !holidays.length && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-32 text-center text-muted-foreground"
                    >
                      No holidays found for these filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-col gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {total ? (currentPage - 1) * pageSize + 1 : 0}-
              {Math.min((currentPage - 1) * pageSize + holidays.length, total)}{" "}
              of {total} holidays
            </p>
            <Pagination className="mx-0 w-auto justify-end">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href="#"
                    onClick={(event) => {
                      event.preventDefault();
                      setPage(Math.max(1, currentPage - 1));
                    }}
                    disabled={currentPage === 1}
                  />
                </PaginationItem>
                {paginationPages.map((item, index) =>
                  item === "ellipsis" ? (
                    <PaginationItem key={`ellipsis-${index}`}>
                      <PaginationEllipsis />
                    </PaginationItem>
                  ) : (
                    <PaginationItem key={item}>
                      <PaginationLink
                        href="#"
                        isActive={item === currentPage}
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
                      setPage(Math.min(pageCount, currentPage + 1));
                    }}
                    disabled={currentPage === pageCount}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => !saving && setFormOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit holiday" : "Add holiday"}</DialogTitle>
            <DialogDescription>
              Changing a holiday that falls in a closed attendance period is
              rejected by the server.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveHoliday} className="space-y-4">
            {actionError && (
              <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {actionError}
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="holiday-date">Date</Label>
              <Input
                id="holiday-date"
                type="date"
                required
                value={form.date}
                onChange={(event) =>
                  setForm({ ...form, date: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="holiday-name">Name</Label>
              <Input
                id="holiday-name"
                required
                maxLength={255}
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                placeholder="e.g. Independence Day"
              />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <SelectMenu
                ariaLabel="Holiday type"
                value={form.type}
                options={typeOptions}
                onChange={(value) =>
                  setForm({
                    ...form,
                    type: value as HolidayType,
                    branchId:
                      value === "LOKAL_PER_CABANG" ? form.branchId : "",
                  })
                }
              />
            </div>
            {form.type === "LOKAL_PER_CABANG" && (
              <div className="space-y-2">
                <Label>Branch</Label>
                <SelectMenu
                  ariaLabel="Holiday branch"
                  value={form.branchId}
                  placeholder="Select a branch"
                  options={(branchesQuery.data ?? []).map((branch) => ({
                    value: branch.id,
                    label: branch.name,
                  }))}
                  onChange={(value) => setForm({ ...form, branchId: value })}
                  disabled={branchesQuery.isLoading}
                />
                {!branchesQuery.isLoading && !branchesQuery.data?.length && (
                  <p className="text-xs text-muted-foreground">
                    No active branches available to choose from.
                  </p>
                )}
              </div>
            )}
            <DialogFooter>
              <DialogClose
                render={<Button variant="outline" disabled={saving} />}
              >
                Cancel
              </DialogClose>
              <Button type="submit" disabled={saving}>
                {saving && <Spinner />}
                {saving
                  ? "Saving..."
                  : editing
                    ? "Save changes"
                    : "Add holiday"}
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
            <DialogTitle>Delete holiday?</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-foreground">
                {deleteTarget?.name}
              </span>{" "}
              on {deleteTarget ? formatDate(deleteTarget.date) : ""} will be
              removed. Attendance for that date becomes a working day again.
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
              onClick={() => deleteTarget && void deleteHoliday(deleteTarget)}
            >
              <Trash2 /> {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {!holidays.length && !loading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarCheck className="size-4" />
          Holidays entered here drive attendance and leave duration calculations.
        </p>
      )}
    </main>
  );
}
