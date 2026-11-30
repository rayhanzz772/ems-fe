"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import type { DashboardData } from "@/lib/api";
import { departmentColors } from "./utils";

type DepartmentOverviewProps = {
  departments: DashboardData["department_overview"];
  canView: boolean;
  className?: string;
};

export function DepartmentOverview({
  departments,
  canView,
  className,
}: DepartmentOverviewProps) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Department overview</CardTitle>
          <CardDescription>Team size by department.</CardDescription>
        </div>
        {canView && (
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/departments" />}
          >
            View all <ArrowUpRight aria-hidden="true" />
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {departments.length ? (
          departments.map((department, index) => (
            <div
              key={department.department_name}
              className="flex items-center justify-between gap-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white"
                  style={{
                    backgroundColor:
                      departmentColors[index % departmentColors.length],
                  }}
                >
                  {department.department_name[0]?.toUpperCase()}
                </span>
                <span className="truncate text-sm font-medium">
                  {department.department_name}
                </span>
              </div>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {department.employee_count} employees
              </span>
            </div>
          ))
        ) : (
          <p className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
            No departments yet.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

type PositionHeadcountProps = {
  positions: DashboardData["employee_by_position"];
  canView: boolean;
  className?: string;
};

export function PositionHeadcount({
  positions,
  canView,
  className,
}: PositionHeadcountProps) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Headcount by position</CardTitle>
          <CardDescription>Employees assigned per position.</CardDescription>
        </div>
        {canView && (
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/positions" />}
          >
            View all <ArrowUpRight aria-hidden="true" />
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {positions.length ? (
          positions.map((position, index) => (
            <div
              key={position.position_id}
              className="flex items-center justify-between gap-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white"
                  style={{
                    backgroundColor:
                      departmentColors[index % departmentColors.length],
                  }}
                >
                  {position.position_name[0]?.toUpperCase()}
                </span>
                <span className="truncate text-sm font-medium">
                  {position.position_name}
                </span>
              </div>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {position.employee_count} employees
              </span>
            </div>
          ))
        ) : (
          <p className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
            No positions yet.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
