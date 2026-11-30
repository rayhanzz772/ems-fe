"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  Clock3,
  ScrollText,
  Timer,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { cn } from "@/lib/utils";

type QuickAction = {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  permission: string;
};

const actions: QuickAction[] = [
  {
    href: "/employees",
    title: "Employees",
    description: "Directory and records",
    icon: UsersRound,
    permission: "employee.read",
  },
  {
    href: "/attendance",
    title: "Attendance",
    description: "Logs and corrections",
    icon: Clock3,
    permission: "attendance.read",
  },
  {
    href: "/leaves",
    title: "Leave requests",
    description: "Approvals and balances",
    icon: CalendarDays,
    permission: "leave_request.read",
  },
  {
    href: "/shifts",
    title: "Work shifts",
    description: "Schedules and assignment",
    icon: Timer,
    permission: "shift.read",
  },
  {
    href: "/holidays",
    title: "Holidays",
    description: "Company calendar",
    icon: CalendarCheck,
    permission: "holiday.read",
  },
  {
    href: "/audit-logs",
    title: "Audit logs",
    description: "Workspace activity",
    icon: ScrollText,
    permission: "audit_log.read",
  },
];

type HrQuickActionsProps = {
  canAccess: (permission: string) => boolean;
  className?: string;
};

export function HrQuickActions({ canAccess, className }: HrQuickActionsProps) {
  const visible = actions.filter((action) => canAccess(action.permission));
  if (!visible.length) return null;

  return (
    <Card className={cn(className)}>
      <CardHeader>
        <CardTitle>Quick actions</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2">
          {visible.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                className="group flex flex-col gap-2 rounded-xl bg-muted/40 p-3 ring-1 ring-foreground/5 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-background text-sky-700 ring-1 ring-foreground/5 dark:text-sky-300">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-sm font-medium">
                    <span className="truncate">{action.title}</span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-3 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    />
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                    {action.description}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
