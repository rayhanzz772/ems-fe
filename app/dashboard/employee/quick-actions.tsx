"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  Clock3,
  Timer,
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
    href: "/attendance",
    title: "Attendance",
    description: "Daily records & corrections",
    icon: Clock3,
    permission: "attendance.read_self",
  },
  {
    href: "/leaves",
    title: "Leave requests",
    description: "Time off and approval status",
    icon: CalendarDays,
    permission: "leave_request.read",
  },
  {
    href: "/holidays",
    title: "Holiday calendar",
    description: "Company and public holidays",
    icon: CalendarCheck,
    permission: "holiday.read",
  },
  {
    href: "/shifts",
    title: "Work shifts",
    description: "Shift schedule and assignments",
    icon: Timer,
    permission: "shift.read",
  },
];

type QuickActionsProps = {
  canAccess: (permission: string) => boolean;
  className?: string;
};

export function QuickActions({ canAccess, className }: QuickActionsProps) {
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
