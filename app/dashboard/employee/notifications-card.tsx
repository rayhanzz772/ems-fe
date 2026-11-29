"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheck, Inbox } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  Spinner,
} from "@/components/ui";
import {
  ApiError,
  getNotifications,
  markAllNotificationsRead,
} from "@/lib/api";
import { showError, showSuccess } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { relativeTime } from "./utils";

export function NotificationsCard({ className }: { className?: string }) {
  const queryClient = useQueryClient();
  const [marking, setMarking] = useState(false);

  // Key sama dengan header, jadi tidak menambah request bila header sudah memuat.
  const notificationsQuery = useQuery({
    queryKey: ["notifications", "header"],
    queryFn: () => getNotifications(10),
    staleTime: 30_000,
  });

  const notifications = (notificationsQuery.data ?? []).slice(0, 4);
  const unread = notifications.filter((item) => !item.read_at).length;

  async function markAll() {
    if (marking) return;
    setMarking(true);
    try {
      await markAllNotificationsRead();
      await queryClient.invalidateQueries({
        queryKey: ["notifications", "header"],
      });
      showSuccess("Notifications marked as read");
    } catch (requestError) {
      showError(
        "Unable to update notifications",
        requestError instanceof ApiError
          ? requestError.message
          : "Please try again.",
      );
    } finally {
      setMarking(false);
    }
  }

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Notifications</CardTitle>
          <CardDescription>
            {unread > 0 ? `${unread} unread update${unread === 1 ? "" : "s"}` : "You're all caught up."}
          </CardDescription>
        </div>
        {unread > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void markAll()}
            disabled={marking}
          >
            {marking ? <Spinner aria-hidden="true" /> : <CheckCheck aria-hidden="true" />}
            Mark all read
          </Button>
        )}
      </CardHeader>
      <CardContent className="gap-0">
        {notificationsQuery.isPending ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="flex gap-3">
                <Skeleton className="mt-1.5 size-2 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : notifications.length ? (
          <ul className="divide-y divide-border/70">
            {notifications.map((item) => (
              <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    item.read_at ? "bg-border" : "bg-button-primary",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "truncate text-sm",
                      item.read_at ? "font-normal text-muted-foreground" : "font-medium",
                    )}
                  >
                    {item.title}
                  </p>
                  {item.body && (
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {item.body}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {relativeTime(item.created_at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-8 text-center">
            <Inbox aria-hidden="true" className="size-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
