"use client";

import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { formatLongDate } from "@/lib/attendance";

type DashboardHeaderProps = {
  name: string;
  identity: string;
  todayKey: string;
  now: Date | null;
  canRequestLeave: boolean;
};

function greetingFor(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function DashboardHeader({
  name,
  identity,
  todayKey,
  now,
  canRequestLeave,
}: DashboardHeaderProps) {
  const hour = now?.getHours() ?? new Date().getHours();

  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          {formatLongDate(todayKey)}
        </p>
        <h1
          className="mt-1.5 truncate text-2xl font-semibold tracking-tight sm:text-3xl"
          suppressHydrationWarning
        >
          {greetingFor(hour)}, {name}
        </h1>
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {identity ||
            "Your account is not linked to an employee record yet."}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/attendance" />}
        >
          <CalendarDays aria-hidden="true" />
          Attendance history
        </Button>
        {canRequestLeave && (
          <Button
            nativeButton={false}
            render={<Link href="/leaves" />}
          >
            <Plus aria-hidden="true" />
            Request leave
          </Button>
        )}
      </div>
    </header>
  );
}
