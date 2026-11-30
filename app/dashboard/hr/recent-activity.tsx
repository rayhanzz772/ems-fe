"use client";

import Link from "next/link";
import { ArrowUpRight, Pencil, SquarePen, Trash } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import type { DashboardData } from "@/lib/api";
import { activityLabel, formatActivityDate } from "./utils";

const visuals = {
  CREATE: {
    icon: Pencil,
    className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  },
  UPDATE: {
    icon: SquarePen,
    className: "bg-blue-500/15 text-blue-600 dark:text-blue-300",
  },
  DELETE: {
    icon: Trash,
    className: "bg-red-500/15 text-red-600 dark:text-red-300",
  },
} satisfies Record<
  "CREATE" | "UPDATE" | "DELETE",
  { icon: typeof Pencil; className: string }
>;

function visualFor(action: string) {
  return visuals[action as keyof typeof visuals] ?? visuals.UPDATE;
}

type RecentActivityProps = {
  activities: DashboardData["recent_activity"];
  canView: boolean;
  className?: string;
};

export function RecentActivity({
  activities,
  canView,
  className,
}: RecentActivityProps) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Recent activity</CardTitle>
          <CardDescription>Latest changes in your workspace.</CardDescription>
        </div>
        {canView && (
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/audit-logs" />}
          >
            View all <ArrowUpRight aria-hidden="true" />
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {activities.length ? (
          activities.slice(0, 6).map((activity) => {
            const visual = visualFor(activity.action);
            const Icon = visual.icon;
            return (
              <div key={activity.id} className="flex gap-3">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full ${visual.className}`}
                >
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {activityLabel(activity.action, activity.entity)}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {activity.actor_type === "SYSTEM"
                      ? activity.actor_label || "System"
                      : activity.user_email ||
                        activity.actor_label ||
                        "Unknown user"}{" "}
                    · {formatActivityDate(activity.created_at)}
                  </p>
                </div>
              </div>
            );
          })
        ) : (
          <p className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
            No recent activity.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
