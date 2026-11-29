"use client";

import type { DashboardData } from "@/lib/api";

type HrStatsProps = {
  dashboard: DashboardData;
  className?: string;
};

export function HrStats({ dashboard, className }: HrStatsProps) {
  const activeShare = dashboard.total_employees
    ? Math.round((dashboard.active_employees / dashboard.total_employees) * 100)
    : 0;

  const items = [
    {
      label: "Employees",
      value: dashboard.total_employees,
      hint: "total headcount",
    },
    {
      label: "Active",
      value: dashboard.active_employees,
      hint: `${activeShare}% of workforce`,
    },
    {
      label: "Inactive",
      value: dashboard.inactive_employees,
      hint: "needs review",
    },
    {
      label: "On leave",
      value: dashboard.employees_on_leave_today.total,
      hint: "today",
    },
    {
      label: "Upcoming leave",
      value: dashboard.upcoming_leaves.length,
      hint: "scheduled",
    },
    {
      label: "Pending leave",
      value: dashboard.pending_leave_requests_count,
      hint: "awaiting decision",
    },
    {
      label: "Departments",
      value: dashboard.employee_by_department.length,
      hint: "with employees",
    },
    {
      label: "Branches",
      value: dashboard.employee_by_branch.length,
      hint: "with employees",
    },
  ];

  return (
    <section
      aria-label="Organization summary"
      className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border/70 shadow-xs ring-1 ring-foreground/10 sm:grid-cols-4 xl:grid-cols-8 ${className ?? ""}`}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="bg-card px-4 py-4 transition-colors hover:bg-muted/40"
        >
          <p className="text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
            {item.label}
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {item.value}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {item.hint}
          </p>
        </div>
      ))}
    </section>
  );
}
