"use client";

import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { AccessDenied } from "@/components/access-denied";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@/components/ui";
import { useAuth } from "@/hooks/use-auth";
import {
  ApiError,
  api,
  getDashboard,
  getPaginationTotal,
  type ApiResponse,
  type DashboardData,
} from "@/lib/api";
import { toDateKey } from "@/lib/attendance";
import { NotificationsCard } from "./employee/notifications-card";
import { ActionCenter } from "./hr/action-center";
import { HrHeader } from "./hr/hr-header";
import { HrStats } from "./hr/hr-stats";
import {
  OnLeaveToday,
  PendingApprovals,
  UpcomingLeave,
} from "./hr/leave-sections";
import { MyDayCard } from "./hr/my-day-card";
import { HrQuickActions } from "./hr/quick-actions";
import { RecentActivity } from "./hr/recent-activity";
import { departmentColors } from "./hr/utils";
import {
  DepartmentOverview,
  PositionHeadcount,
} from "./hr/workforce-sections";

function ChartFallback() {
  return <Skeleton className="h-[280px] w-full rounded-xl" />;
}

const DepartmentChart = dynamic(
  () => import("./charts").then((mod) => mod.DepartmentChart),
  { ssr: false, loading: ChartFallback },
);

const BranchChart = dynamic(
  () => import("./charts").then((mod) => mod.BranchChart),
  { ssr: false, loading: ChartFallback },
);

const LeaveStatusChart = dynamic(
  () => import("./charts").then((mod) => mod.LeaveStatusChart),
  { ssr: false, loading: ChartFallback },
);

const LeaveTypeChart = dynamic(
  () => import("./charts").then((mod) => mod.LeaveTypeChart),
  { ssr: false, loading: ChartFallback },
);

function ChartEmpty({ message }: { message: string }) {
  return (
    <p className="flex h-[280px] items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
      {message}
    </p>
  );
}

function DashboardSkeleton() {
  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-4 p-4 sm:space-y-5 sm:p-6 lg:p-8">
      <section className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </section>
      <div className="grid gap-4 xl:grid-cols-12 xl:gap-5">
        <Skeleton className="h-[320px] rounded-2xl xl:col-span-8" />
        <div className="flex flex-col gap-4 xl:col-span-4 xl:gap-5">
          <Skeleton className="h-[280px] rounded-2xl" />
          <Skeleton className="h-[180px] rounded-2xl" />
        </div>
      </div>
      <Skeleton className="h-[104px] rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <Skeleton className="h-[280px] rounded-2xl" />
        <Skeleton className="h-[280px] rounded-2xl" />
      </div>
    </main>
  );
}

export function HrDashboard() {
  const { user, can, loading: authLoading } = useAuth();
  const todayKey = toDateKey(new Date());
  const period = todayKey.slice(0, 7);

  const dashboardQuery = useQuery<DashboardData>({
    queryKey: ["dashboard"],
    queryFn: getDashboard,
    enabled: !authLoading && can("dashboard.read"),
  });

  // Open check-ins = log yang belum clock out. Bukan angka "hadir hari ini".
  const openCheckInsQuery = useQuery<number>({
    queryKey: ["attendance", "logs", "hr-open-checkins", period],
    enabled: !authLoading && can("attendance.read"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<unknown[]>>(
        `/attendance/logs?period=${period}&status=INCOMPLETE&page=1&per_page=1`,
      );
      return getPaginationTotal(response.metadata, 0);
    },
  });

  const pendingAdjustmentsQuery = useQuery<number>({
    queryKey: ["attendance", "adjustments", "hr-pending-count"],
    enabled: !authLoading && can("attendance.adjust.decide"),
    queryFn: async () => {
      const response = await api.get<ApiResponse<unknown[]>>(
        "/attendance/adjustments?status=PENDING&page=1&per_page=1",
      );
      return getPaginationTotal(response.metadata, 0);
    },
  });

  if (authLoading) return null;
  if (!can("dashboard.read")) return <AccessDenied />;

  const dashboard = dashboardQuery.data;
  const error =
    dashboardQuery.error instanceof ApiError
      ? dashboardQuery.error.message
      : dashboardQuery.error
        ? "Unable to load dashboard data."
        : "";

  if (error) {
    return (
      <main className="mx-auto w-full max-w-[1600px] p-5 md:p-8">
        <Card>
          <CardContent className="flex flex-col gap-3 p-6">
            <p className="font-medium">Unable to load dashboard</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button
              variant="outline"
              className="self-start"
              onClick={() => void dashboardQuery.refetch()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (!dashboard) return <DashboardSkeleton />;

  const employee = user?.employee ?? null;
  const name =
    employee?.first_name?.trim() || user?.email.split("@")[0] || "there";
  const identity =
    [employee?.position, employee?.department, employee?.branch]
      .filter(Boolean)
      .join(" · ") ||
    (user?.role ? `${user.role} workspace` : "People operations");

  const departmentData = dashboard.employee_by_department.map(
    (department, index) => ({
      name: department.department_name,
      employees: department.employee_count,
      fill: departmentColors[index % departmentColors.length],
    }),
  );
  const branchData = dashboard.employee_by_branch.map((branch, index) => ({
    name: branch.branch_name,
    employees: branch.employee_count,
    fill: departmentColors[index % departmentColors.length],
  }));
  const leaveStatusData = [
    {
      name: "Pending",
      value: dashboard.leave_status.pending,
      fill: "var(--color-pending)",
    },
    {
      name: "Approved",
      value: dashboard.leave_status.approved,
      fill: "var(--color-approved)",
    },
    {
      name: "Rejected",
      value: dashboard.leave_status.rejected,
      fill: "var(--color-rejected)",
    },
    {
      name: "Cancelled",
      value: dashboard.leave_status.cancelled,
      fill: "var(--color-cancelled)",
    },
  ];
  const leaveByTypeData = dashboard.approved_leave_by_type.map((type) => ({
    name: type.leave_type,
    days: type.total_days,
    requests: type.total_requests,
    fill: type.color,
  }));

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-4 p-4 sm:space-y-5 sm:p-6 lg:p-8">
      <HrHeader
        name={name}
        identity={identity}
        todayKey={todayKey}
        pendingLeave={dashboard.pending_leave_requests_count}
        canReviewLeave={can("leave_request.decide")}
        canAddEmployee={can("employee.create")}
        canViewActivity={can("audit_log.read")}
      />

      <div className="grid gap-4 xl:grid-cols-12 xl:gap-5">
        <ActionCenter
          className="xl:col-span-8"
          pendingLeave={dashboard.pending_leave_requests_count}
          openCheckIns={
            can("attendance.read") ? (openCheckInsQuery.data ?? null) : null
          }
          pendingAdjustments={
            can("attendance.adjust.decide")
              ? (pendingAdjustmentsQuery.data ?? null)
              : null
          }
          canReviewLeave={can("leave_request.decide")}
          canViewAttendance={can("attendance.read")}
        />
        <div className="flex flex-col gap-4 xl:col-span-4 xl:gap-5">
          <MyDayCard />
          <HrQuickActions className="flex-1" canAccess={can} />
        </div>
      </div>

      <HrStats dashboard={dashboard} />

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        <PendingApprovals
          className="lg:col-span-7"
          leaves={dashboard.pending_leave_requests}
          total={dashboard.pending_leave_requests_count}
          canViewLeaves={can("leave_request.read")}
        />
        <div className="flex flex-col gap-4 lg:col-span-5 lg:gap-5">
          <OnLeaveToday
            total={dashboard.employees_on_leave_today.total}
            employees={dashboard.employees_on_leave_today.employees}
            canViewLeaves={can("leave_request.read")}
          />
          <UpcomingLeave
            leaves={dashboard.upcoming_leaves}
            canViewLeaves={can("leave_request.read")}
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Employees by department</CardTitle>
            <CardDescription>
              Current employee distribution across departments.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {departmentData.length ? (
              <DepartmentChart data={departmentData} />
            ) : (
              <ChartEmpty message="No department data yet." />
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Leave requests</CardTitle>
            <CardDescription>Requests by status across all types.</CardDescription>
          </CardHeader>
          <CardContent>
            {dashboard.leave_status.total ? (
              <>
                <LeaveStatusChart data={leaveStatusData} />
                <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
                  {leaveStatusData.map((entry) => (
                    <span key={entry.name} className="flex items-center gap-2">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: entry.fill }}
                      />
                      {entry.name} <strong>{entry.value}</strong>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <ChartEmpty message="No leave requests yet." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Employees by branch</CardTitle>
            <CardDescription>
              Current employee distribution across branches.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {branchData.length ? (
              <BranchChart data={branchData} />
            ) : (
              <ChartEmpty message="No branch data yet." />
            )}
          </CardContent>
        </Card>
        <PositionHeadcount
          className="lg:col-span-5"
          positions={dashboard.employee_by_position}
          canView={can("position.read")}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        <DepartmentOverview
          className="lg:col-span-7"
          departments={dashboard.department_overview}
          canView={can("department.read")}
        />
        <RecentActivity
          className="lg:col-span-5"
          activities={dashboard.recent_activity}
          canView={can("audit_log.read")}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Approved leave by type</CardTitle>
            <CardDescription>Total approved days per leave type.</CardDescription>
          </CardHeader>
          <CardContent>
            {leaveByTypeData.some((type) => type.days > 0) ? (
              <LeaveTypeChart data={leaveByTypeData} />
            ) : (
              <ChartEmpty message="No approved leave yet." />
            )}
          </CardContent>
        </Card>
        <NotificationsCard className="lg:col-span-5" />
      </div>
    </main>
  );
}
