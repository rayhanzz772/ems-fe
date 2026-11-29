"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@/components/ui";
import type { AuthUser } from "@/lib/api";

type ProfileSummaryProps = {
  user: AuthUser | null;
  loading: boolean;
  className?: string;
};

function initialsFor(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "ME"
  );
}

export function ProfileSummary({
  user,
  loading,
  className,
}: ProfileSummaryProps) {
  const employee = user?.employee ?? null;
  const name = employee
    ? `${employee.first_name} ${employee.last_name}`.trim()
    : (user?.email.split("@")[0] ?? "User");

  const rows = [
    { label: "Employee ID", value: employee?.employee_code },
    { label: "Department", value: employee?.department },
    { label: "Position", value: employee?.position },
    { label: "Branch", value: employee?.branch },
    { label: "Email", value: user?.email },
  ].filter((row): row is { label: string; value: string } =>
    Boolean(row.value),
  );

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>My profile</CardTitle>
        <CardDescription>Your employee record at a glance.</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-11 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-sm font-semibold text-sky-700 ring-1 ring-sky-500/20 dark:text-sky-300">
                {initialsFor(name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {employee
                    ? "Employee profile"
                    : "No employee record linked"}
                </p>
              </div>
              {user?.role && (
                <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase ring-1 ring-border">
                  {user.role}
                </span>
              )}
            </div>

            {rows.length ? (
              <dl className="divide-y divide-border/70">
                {rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 py-2 text-sm"
                  >
                    <dt className="shrink-0 text-muted-foreground">
                      {row.label}
                    </dt>
                    <dd className="truncate font-medium">{row.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                Ask HR to link your user to an employee record.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
