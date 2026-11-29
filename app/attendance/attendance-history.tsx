"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Eye } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SelectMenu,
  Skeleton,
} from "@/components/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AttendanceDay, DayStatus } from "@/lib/attendance";
import {
  dayStatusOrder,
  formatDateKey,
  formatDuration,
  formatTime,
  statusMeta,
} from "@/lib/attendance";
import { Pager } from "./pager";

const pageSize = 10;

type AttendanceHistoryProps = {
  days: AttendanceDay[];
  loading: boolean;
  canRequestAdjustment: boolean;
  onView: (day: AttendanceDay) => void;
  onRequestAdjustment: (day: AttendanceDay) => void;
};

function StatusPill({ status }: { status: DayStatus }) {
  const meta = statusMeta[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.className}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function AttendanceHistory({
  days,
  loading,
  canRequestAdjustment,
  onView,
  onRequestAdjustment,
}: AttendanceHistoryProps) {
  const [status, setStatus] = useState<"ALL" | DayStatus>("ALL");
  const [page, setPage] = useState(1);

  const statusOptions = useMemo(
    () => [
      { value: "ALL", label: "All statuses" },
      ...dayStatusOrder
        .filter((value) => days.some((day) => day.status === value))
        .map((value) => ({ value, label: statusMeta[value].label })),
    ],
    [days],
  );

  const rows = useMemo(() => {
    return [...days]
      .filter((day) => status === "ALL" || day.status === status)
      .sort((left, right) => right.date.localeCompare(left.date));
  }, [days, status]);

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = rows.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Attendance history</CardTitle>
          <CardDescription>
            Every recorded day in the selected month, newest first.
          </CardDescription>
        </div>
        <div className="w-full sm:w-44">
          <SelectMenu
            ariaLabel="Filter attendance by status"
            value={status}
            options={statusOptions}
            onChange={(value) => {
              setStatus(value as "ALL" | DayStatus);
              setPage(1);
            }}
          />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : rows.length ? (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Date</TableHead>
                    <TableHead>Day</TableHead>
                    <TableHead>Clock in</TableHead>
                    <TableHead>Clock out</TableHead>
                    <TableHead>Worked</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-28 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((day) => (
                    <TableRow key={day.date}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {formatDateKey(day.date, {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDateKey(day.date, { weekday: "short" })}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatTime(day.check_in_at)}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatTime(day.check_out_at)}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {day.check_in_at
                          ? formatDuration(day.worked_minutes ?? 0)
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={day.status} />
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="View record"
                            aria-label={`View record for ${day.date}`}
                            onClick={() => onView(day)}
                          >
                            <Eye aria-hidden="true" />
                          </Button>
                          {canRequestAdjustment && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Request adjustment"
                              aria-label={`Request adjustment for ${day.date}`}
                              onClick={() => onRequestAdjustment(day)}
                            >
                              <CalendarClock aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y divide-border/70 md:hidden">
              {visible.map((day) => (
                <li key={day.date} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">
                        {formatDateKey(day.date, {
                          weekday: "long",
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateKey(day.date, { year: "numeric" })}
                      </p>
                    </div>
                    <StatusPill status={day.status} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                    <div>
                      <p className="text-muted-foreground">In</p>
                      <p className="mt-0.5 font-medium tabular-nums">
                        {formatTime(day.check_in_at)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Out</p>
                      <p className="mt-0.5 font-medium tabular-nums">
                        {formatTime(day.check_out_at)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Worked</p>
                      <p className="mt-0.5 font-medium tabular-nums">
                        {day.check_in_at
                          ? formatDuration(day.worked_minutes ?? 0)
                          : "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => onView(day)}
                    >
                      <Eye aria-hidden="true" /> Details
                    </Button>
                    {canRequestAdjustment && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => onRequestAdjustment(day)}
                      >
                        <CalendarClock aria-hidden="true" /> Adjust
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <Pager
              page={currentPage}
              pageCount={pageCount}
              total={rows.length}
              shown={visible.length}
              noun="days"
              pageSize={pageSize}
              onPage={setPage}
            />
          </>
        ) : (
          <p className="flex h-32 items-center justify-center px-4 text-center text-sm text-muted-foreground">
            No attendance records for this month
            {status !== "ALL"
              ? ` with status ${statusMeta[status as DayStatus].label.toLowerCase()}`
              : ""}
            .
          </p>
        )}
      </CardContent>
    </Card>
  );
}
