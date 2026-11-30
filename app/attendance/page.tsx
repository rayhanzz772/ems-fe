"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AccessDenied } from "@/components/access-denied";
import { AttendanceHero } from "@/components/attendance/attendance-hero";
import { useNow } from "@/components/attendance/live-clock";
import { Button } from "@/components/ui";
import { useAuth } from "@/hooks/use-auth";
import { useMyAttendance, usePunch, useShifts } from "@/hooks/use-attendance";
import { ApiError, api, type ApiResponse } from "@/lib/api";
import type { AttendanceDay } from "@/lib/attendance";
import {
  formatLongDate,
  toDateKey,
  totalWorkedMinutes,
} from "@/lib/attendance";
import { AdjustmentList } from "./adjustment-list";
import { AdjustmentRequestDialog } from "./adjustment-request-dialog";
import { AttendanceHeader } from "./attendance-header";
import { AttendanceHistory } from "./attendance-history";
import { LogsTab } from "./logs-tab";
import { MonthSummary } from "./month-summary";
import { RecordDetailDialog } from "./record-detail-dialog";
import { SummariesTab } from "./summaries-tab";
import type { EmployeeOption } from "./types";

export default function AttendancePage() {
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

  const now = useNow();
  const todayKey = toDateKey(new Date());
  const [tab, setTab] = useState<string | null>(null);
  const [myPeriod, setMyPeriod] = useState(() => todayKey.slice(0, 7));
  const [detailDay, setDetailDay] = useState<AttendanceDay | null>(null);
  const [adjustmentOpen, setAdjustmentOpen] = useState(false);
  const [adjustmentDate, setAdjustmentDate] = useState<string | undefined>();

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

  const myQuery = useMyAttendance(
    myPeriod,
    !authLoading && Boolean(selfEmployeeId) && canReadSelf,
  );
  const days = myQuery.data?.days ?? [];
  const todayRow = days.find((day) => day.date === todayKey) ?? null;

  const shiftQuery = useShifts(
    !authLoading && can("shift.read") && days.some((day) => day.shift_id),
  );
  const shiftFor = (shiftId: string | null | undefined) =>
    shiftId
      ? (shiftQuery.data?.find((shift) => shift.id === shiftId) ?? null)
      : null;

  const { punch, punching, actionError } = usePunch();

  const employeesQuery = useQuery<EmployeeOption[]>({
    queryKey: ["employees", "attendance-options"],
    enabled:
      !authLoading &&
      can("employee.read") &&
      (activeTab === "logs" ||
        adjustmentOpen ||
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

  const myError = myQuery.error
    ? myQuery.error instanceof ApiError
      ? myQuery.error.message
      : "Unable to load your attendance."
    : "";

  function openAdjustment(date?: string) {
    if (!canRequestAdjustment) return;
    setAdjustmentDate(date);
    setAdjustmentOpen(true);
  }

  if (authLoading) return null;
  if (!tabs.length) return <AccessDenied />;

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-5 md:p-8">
      <AttendanceHeader
        todayLabel={formatLongDate(todayKey)}
        canRequestAdjustment={canRequestAdjustment}
        onRequestAdjustment={() => openAdjustment()}
      />

      <div
        role="tablist"
        aria-label="Attendance sections"
        className="flex flex-wrap gap-1.5 overflow-x-auto"
      >
        {tabs.map((item) => (
          <Button
            key={item.id}
            role="tab"
            aria-selected={activeTab === item.id}
            size="sm"
            variant={activeTab === item.id ? "default" : "outline"}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {activeTab === "my" && (
        <div className="space-y-6">
          <AttendanceHero
            todayKey={todayKey}
            now={now}
            day={todayRow}
            shift={shiftFor(todayRow?.shift_id)}
            loading={myQuery.isLoading}
            error={myError}
            actionError={actionError}
            punching={punching}
            canRecord={canRecordSelf}
            hasEmployee={Boolean(selfEmployeeId)}
            onPunch={(kind) => void punch(kind)}
            onRetry={() => void myQuery.refetch()}
          />

          {canReadSelf && (
            <>
              <MonthSummary
                period={myPeriod}
                onPeriodChange={setMyPeriod}
                summary={myQuery.data?.summary}
                days={days}
                loading={myQuery.isLoading}
                error={myError}
                closed={myQuery.data?.stored_summary?.status === "CLOSED"}
                totalWorked={totalWorkedMinutes(days)}
              />
              <AttendanceHistory
                key={myPeriod}
                days={days}
                loading={myQuery.isLoading}
                canRequestAdjustment={canRequestAdjustment}
                onView={setDetailDay}
                onRequestAdjustment={(day) => openAdjustment(day.date)}
              />
            </>
          )}
        </div>
      )}

      {activeTab === "logs" && canRead && (
        <LogsTab
          canCorrect={canCorrect}
          canFilterEmployee={can("employee.read")}
          employees={employeesQuery.data ?? []}
          employeesLoading={employeesQuery.isLoading}
        />
      )}

      {activeTab === "adjustments" && (
        <AdjustmentList
          canDecide={canDecideAdjustment}
          currentUserId={user?.id}
        />
      )}

      {activeTab === "summaries" && canRead && (
        <SummariesTab canClose={canClose} canExport={canExport} />
      )}

      <RecordDetailDialog
        day={detailDay}
        shift={shiftFor(detailDay?.shift_id)}
        canRequestAdjustment={canRequestAdjustment}
        onClose={() => setDetailDay(null)}
        onRequestAdjustment={(day) => openAdjustment(day.date)}
      />

      <AdjustmentRequestDialog
        key={`${adjustmentOpen}-${adjustmentDate ?? ""}`}
        open={adjustmentOpen}
        onOpenChange={setAdjustmentOpen}
        initialDate={adjustmentDate}
        days={days}
        canPickEmployee={canDecideAdjustment && can("employee.read")}
        employees={employeesQuery.data ?? []}
        employeesLoading={employeesQuery.isLoading}
        selfEmployeeId={selfEmployeeId}
      />
    </main>
  );
}
