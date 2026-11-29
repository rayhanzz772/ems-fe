"use client";

import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { ApiError, api, type ApiResponse } from "@/lib/api";
import { toDateKey } from "@/lib/attendance";
import { useMyAttendance, usePunch, useShifts } from "@/hooks/use-attendance";
import { useAuth } from "@/hooks/use-auth";
import { AttendanceHero } from "@/components/attendance/attendance-hero";
import { AttendanceStats } from "@/components/attendance/attendance-stats";
import { useNow } from "@/components/attendance/live-clock";
import { DashboardHeader } from "./employee/dashboard-header";
import { LeaveBalanceCard } from "./employee/leave-balance-card";
import { NotificationsCard } from "./employee/notifications-card";
import { ProfileSummary } from "./employee/profile-summary";
import { QuickActions } from "./employee/quick-actions";
import { ScheduleCard } from "./employee/schedule-card";
import { TodayOverview } from "./employee/today-overview";
import type { Holiday, LeaveBalance, SelfLeave } from "./employee/types";
import {
  lastDayOfMonth,
  toSelfLeave,
  type CalendarLeaveRaw,
} from "./employee/utils";

export function EmployeeDashboard() {
  const { user, can, loading: authLoading } = useAuth();

  const now = useNow();
  const today = toDateKey(new Date());
  const period = today.slice(0, 7);
  const year = today.slice(0, 4);
  const leaveStart = `${period}-01`;
  const leaveEnd = lastDayOfMonth(period);

  const employee = user?.employee ?? null;
  const employeeId = user?.employee_id ?? null;
  const canRecord = can("attendance.record_self");
  const canFindShift = can("shift.read");

  const myQuery = useMyAttendance(
    period,
    !authLoading && Boolean(employeeId) && can("attendance.read_self"),
  );

  const todayRow =
    myQuery.data?.days.find((day) => day.date === today) ?? null;

  const shiftQuery = useShifts(
    !authLoading && canFindShift && Boolean(todayRow?.shift_id),
  );

  const { punch, punching, actionError } = usePunch();

  const balanceQuery = useQuery<LeaveBalance[]>({
    queryKey: ["leaves", "balances", "dashboard", employeeId, year],
    queryFn: async () => {
      const response = await api.get<ApiResponse<LeaveBalance[]>>(
        `/leaves/balances?employee_id=${employeeId}&year=${year}&per_page=100`,
      );
      return response.data;
    },
    enabled: !authLoading && Boolean(employeeId) && can("leave_balance.read"),
  });

  const holidayQuery = useQuery<Holiday[]>({
    queryKey: ["holidays", "dashboard"],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Holiday[]>>(
        "/holidays?status=true&per_page=100",
      );
      return response.data;
    },
    enabled: !authLoading && can("holiday.read"),
  });

  // Satu-satunya endpoint cuti yang tersedia adalah calendar; ambil bulan
  // berjalan lalu saring milik sendiri untuk hitungan pending/approved.
  const leaveCalendarQuery = useQuery<SelfLeave[]>({
    queryKey: ["leaves", "calendar", leaveStart, leaveEnd, "ALL"],
    enabled: !authLoading && Boolean(employeeId) && can("leave_request.read"),
    queryFn: async () => {
      const params = new URLSearchParams({
        start_date: leaveStart,
        end_date: leaveEnd,
      });
      const response = await api.get<ApiResponse<unknown>>(
        `/leaves/calendar?${params.toString()}`,
      );
      const data = response.data;
      const items = Array.isArray(data)
        ? data
        : ((data as { items?: unknown[] }).items ?? []);
      return items
        .map((item) =>
          toSelfLeave(item as CalendarLeaveRaw, String(employeeId)),
        )
        .filter((item): item is SelfLeave => item !== null);
    },
  });

  const shift = todayRow?.shift_id
    ? (shiftQuery.data?.find((item) => item.id === todayRow.shift_id) ?? null)
    : null;

  const upcomingHolidays = (holidayQuery.data ?? [])
    .filter(
      (holiday) =>
        holiday.date.slice(0, 10) >= today &&
        (!holiday.branch_id ||
          !employee?.branch ||
          holiday.branch?.name === employee.branch),
    )
    .slice(0, 3);

  const balances = (balanceQuery.data ?? []).filter(
    (balance) => balance.leave_type?.name,
  );

  if (authLoading) return null;

  const firstName = employee?.first_name?.trim();
  const displayName =
    firstName || user?.email.split("@")[0] || "there";
  const identity = employee
    ? [
        employee.employee_code,
        employee.position,
        employee.department,
        employee.branch,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const attendanceError =
    myQuery.error instanceof ApiError
      ? myQuery.error.message
      : myQuery.error
        ? "Unable to load your attendance."
        : "";
  const balanceError =
    balanceQuery.error instanceof ApiError
      ? balanceQuery.error.message
      : balanceQuery.error
        ? "Unable to load leave balances."
        : "";

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-4 p-4 sm:space-y-5 sm:p-6 lg:p-8">
      <DashboardHeader
        name={displayName}
        identity={identity}
        todayKey={today}
        now={now}
        canRequestLeave={can("leave_request.create")}
      />

      {!employeeId && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-800 ring-1 ring-amber-500/20 dark:text-amber-200"
        >
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p>
            Your account is not linked to an employee record yet, so attendance
            and leave stay unavailable. Ask HR to link your user to an employee.
          </p>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-12 xl:gap-5">
        <AttendanceHero
          className="xl:col-span-8"
          todayKey={today}
          now={now}
          day={todayRow}
          shift={shift}
          loading={myQuery.isLoading}
          error={attendanceError}
          actionError={actionError}
          punching={punching}
          canRecord={canRecord}
          hasEmployee={Boolean(employeeId)}
          onPunch={(kind) => void punch(kind)}
          onRetry={() => void myQuery.refetch()}
          historyHref="/attendance"
        />
        <div className="flex flex-col gap-4 xl:col-span-4 xl:gap-5">
          <ProfileSummary user={user} loading={authLoading} />
          <QuickActions
            className="flex-1"
            canAccess={(permission) => can(permission)}
          />
        </div>
      </div>

      <AttendanceStats
        summary={myQuery.data?.summary}
        loading={myQuery.isLoading}
      />

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        <TodayOverview
          className="lg:col-span-7"
          day={todayRow}
          shift={shift}
          loading={myQuery.isLoading}
        />
        <LeaveBalanceCard
          className="lg:col-span-5"
          balances={balances}
          loading={balanceQuery.isLoading}
          error={balanceError}
          leaves={leaveCalendarQuery.data ?? []}
          leavesLoading={leaveCalendarQuery.isLoading}
          year={year}
          todayKey={today}
          canRequest={can("leave_request.create")}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        <ScheduleCard
          className="lg:col-span-7"
          shift={shift}
          loading={myQuery.isLoading || shiftQuery.isLoading}
          holidays={upcomingHolidays}
          holidaysLoading={holidayQuery.isLoading}
          canViewHolidays={can("holiday.read")}
        />
        <NotificationsCard className="lg:col-span-5" />
      </div>
    </main>
  );
}
