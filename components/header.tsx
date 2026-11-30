"use client";

import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  MonitorSmartphone,
} from "lucide-react";
import { useTheme } from "next-themes";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BrandLogo } from "@/components/brand-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { showError, showSuccess } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  getNotifications,
  getSessions,
  markAllNotificationsRead,
  markNotificationRead,
  revokeSession,
} from "@/lib/api";

export function Header() {
  const { resolvedTheme, setTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [isNavigating, startTransition] = useTransition();
  const queryClient = useQueryClient();

  const notificationsQuery = useQuery({
    queryKey: ["notifications", "header"],
    // shortcut: unread badge counts only the latest 10 notifications; add a count endpoint if it must be exact.
    enabled: !authLoading && Boolean(user),
    queryFn: () => getNotifications(10),
    refetchInterval: 60_000,
  });
  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((item) => !item.read_at).length;

  const sessionsQuery = useQuery({
    queryKey: ["auth", "sessions"],
    enabled: sessionsOpen && Boolean(user),
    queryFn: getSessions,
  });

  async function handleMarkRead(id: string) {
    try {
      await markNotificationRead(id);
      await queryClient.invalidateQueries({
        queryKey: ["notifications", "header"],
      });
    } catch (error) {
      showError(
        "Unable to update notification",
        error instanceof Error ? error.message : undefined,
      );
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead();
      await queryClient.invalidateQueries({
        queryKey: ["notifications", "header"],
      });
    } catch (error) {
      showError(
        "Unable to update notifications",
        error instanceof Error ? error.message : undefined,
      );
    }
  }

  async function handleRevokeSession(id: string) {
    setRevokingId(id);
    try {
      await revokeSession(id);
      await queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] });
      showSuccess("Session revoked");
    } catch (error) {
      showError(
        "Unable to revoke session",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setRevokingId(null);
    }
  }

  const showSidebar =
    pathname === "/dashboard" ||
    pathname === "/users" ||
    pathname === "/departments" ||
    pathname === "/branches" ||
    pathname === "/positions" ||
    pathname === "/employees" ||
    pathname === "/leaves" ||
    pathname === "/attendance" ||
    pathname === "/shifts" ||
    pathname === "/holidays" ||
    pathname === "/audit-logs" ||
    pathname === "/api-documentation" ||
    pathname === "/roles" ||
    pathname.startsWith("/payroll");
  const showLogo = pathname === "/login" || pathname === "/register";

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      showSuccess("Signed out");
    } catch (error) {
      showError(
        "Sign out failed",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      startTransition(() => {
        setLoggingOut(false);
        router.push("/login");
      });
    }
  };

  const userInitials = user?.email
    ? user.email.slice(0, 2).toUpperCase()
    : "--";
  const userLabel = user?.email ?? (authLoading ? "Loading..." : "Unavailable");
  const breadcrumb = {
    "/dashboard": { section: "Overview", label: "Dashboard" },
    "/users": { section: "Management", label: "Users" },
    "/departments": { section: "Management", label: "Departments" },
    "/branches": { section: "Management", label: "Branches" },
    "/positions": { section: "Management", label: "Positions" },
    "/employees": { section: "Management", label: "Employees" },
    "/leaves": { section: "Management", label: "Leaves" },
    "/attendance": { section: "Management", label: "Attendance" },
    "/shifts": { section: "Management", label: "Shifts" },
    "/holidays": { section: "Management", label: "Holidays" },
    "/audit-logs": { section: "System", label: "Audit Log" },
    "/api-documentation": { section: "System", label: "API Docs" },
    "/roles": { section: "Management", label: "Roles" },
    "/payroll": { section: "Payroll", label: "Overview" },
    "/payroll/overview": { section: "Payroll", label: "Overview" },
    "/payroll/salary-components": { section: "Payroll", label: "Salary Components" },
    "/payroll/structures": { section: "Payroll", label: "Salary Structures" },
    "/payroll/periods": { section: "Payroll", label: "Payroll Periods" },
    "/payroll/processing": { section: "Payroll", label: "Processing" },
    "/payroll/approvals": { section: "Payroll", label: "Approvals" },
    "/payroll/payslips": { section: "Payroll", label: "Payslips" },
    "/payroll/payments": { section: "Payroll", label: "Payments" },
    "/payroll/reports": { section: "Payroll", label: "Reports" },
    "/payroll/settings": { section: "Payroll", label: "Settings" },
  }[pathname];

  return (
    <>
      <header className="z-10 h-16 w-full shrink-0 border-b bg-background">
        <div className="mx-auto flex h-full w-full items-center justify-between px-5">
          <div className="flex items-center gap-2">
            {showSidebar &&
              (authLoading ? (
                <Skeleton
                  className="size-8 rounded-[min(var(--radius-md),10px)]"
                  role="status"
                  aria-label="Loading navigation trigger"
                />
              ) : (
                <SidebarTrigger title="Toggle navigation" />
              ))}
            {showSidebar && breadcrumb && authLoading && (
              <div
                className="hidden items-center gap-2 sm:flex"
                role="status"
                aria-label="Loading breadcrumb"
              >
                <Skeleton className="h-4 w-20" />
                <Skeleton className="size-4 rounded-sm" />
                <Skeleton className="h-4 w-24" />
              </div>
            )}
            {showSidebar && breadcrumb && !authLoading && (
              <nav
                aria-label="Breadcrumb"
                className="hidden items-center gap-1 text-sm sm:flex"
              >
                <Link
                  href={
                    breadcrumb.section === "Overview"
                      ? "/dashboard"
                      : breadcrumb.section === "Management"
                        ? "/users"
                        : breadcrumb.section === "Payroll"
                          ? "/payroll/overview"
                          : "/audit-logs"
                  }
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {breadcrumb.section}
                </Link>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 text-muted-foreground"
                />
                <span className="font-medium text-foreground">
                  {breadcrumb.label}
                </span>
              </nav>
            )}
            {showLogo && <BrandLogo />}
          </div>

          <div className="flex items-center gap-3">
            {showSidebar &&
              (authLoading ? (
                <Skeleton
                  className="size-8 rounded-full"
                  role="status"
                  aria-label="Loading notifications"
                />
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={cn(
                      buttonVariants({ variant: "outline", size: "icon-sm" }),
                      "relative rounded-full",
                    )}
                    aria-label="Notifications"
                    title="Notifications"
                  >
                    <Bell className="size-4" aria-hidden="true" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[9px] font-semibold text-background">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    style={{ width: "20rem" }}
                    className="p-0"
                  >
                    <div className="flex items-center justify-between border-b px-3 py-2">
                      <p className="text-sm font-medium">Notifications</p>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleMarkAllRead()}
                          className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 space-y-1 overflow-y-auto p-1">
                      {notificationsQuery.isPending &&
                        Array.from({ length: 3 }, (_, index) => (
                          <Skeleton key={index} className="h-14 w-full" />
                        ))}
                      {!notificationsQuery.isPending &&
                        notifications.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              !item.read_at && void handleMarkRead(item.id)
                            }
                            className={cn(
                              "flex w-full items-start gap-2 rounded-md p-2 text-left transition-colors hover:bg-muted",
                              !item.read_at && "bg-muted/50",
                            )}
                          >
                            {!item.read_at && (
                              <span
                                className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                                aria-hidden="true"
                              />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">
                                {item.title}
                              </span>
                              {item.body && (
                                <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                                  {item.body}
                                </span>
                              )}
                              <span className="mt-1 block text-[10px] text-muted-foreground">
                                {new Date(item.created_at).toLocaleString()}
                              </span>
                            </span>
                          </button>
                        ))}
                      {!notificationsQuery.isPending &&
                        !notifications.length && (
                          <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                            No notifications yet.
                          </p>
                        )}
                    </div>
                  </DropdownMenuContent>
                </DropdownMenu>
              ))}

            {authLoading ? (
              <Skeleton
                className="size-9 rounded-md"
                role="status"
                aria-label="Loading theme toggle"
              />
            ) : (
              <AnimatedThemeToggler
                theme={resolvedTheme === "dark" ? "dark" : "light"}
                onThemeChange={(newTheme) => setTheme(newTheme)}
                variant="circle"
              />
            )}

            {showSidebar &&
              (authLoading ? (
                <div
                  className="flex h-10 items-center gap-2 rounded-full border px-2"
                  role="status"
                  aria-label="Loading account information"
                >
                  <Skeleton className="size-8 rounded-full" />
                  <Skeleton className="hidden h-4 w-28 sm:block" />
                  <Skeleton className="size-4 rounded-sm" />
                </div>
              ) : (
                <div ref={menuRef} className="relative">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMenuOpen((open) => !open)}
                    className="flex items-center gap-2 rounded-full px-2 py-1.5 shadow-none"
                    aria-label="Open user menu"
                    title="Open user menu"
                  >
                    <div className="flex size-8 items-center justify-center rounded-full border border-[#0A5BD9] bg-gradient-to-b from-[#3D86FF] to-[#0B67FF] text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition hover:brightness-110 active:scale-95">
                      {userInitials}
                    </div>
                    <span className="hidden text-sm font-medium text-foreground sm:inline">
                      {userLabel}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`size-4 text-muted-foreground transition-transform ${
                        menuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </Button>

                  {menuOpen && (
                    <div className="absolute right-0 top-full z-50 mt-2 w-48 rounded-xl border border-border bg-popover p-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setSessionsOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-foreground transition hover:bg-muted"
                      >
                        <MonitorSmartphone
                          className="size-4"
                          aria-hidden="true"
                        />
                        Sessions
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        aria-busy={loggingOut}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-foreground transition hover:bg-muted disabled:cursor-wait disabled:opacity-70"
                      >
                        {loggingOut ? (
                          <Spinner className="size-4" />
                        ) : (
                          <LogOut className="size-4" aria-hidden="true" />
                        )}
                        {loggingOut ? "Signing out..." : "Logout"}
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      </header>
      {(loggingOut || isNavigating) && (
        <main
          className="fixed inset-0 z-[100] flex items-center justify-center bg-background px-5 text-foreground"
          role="status"
          aria-live="polite"
        >
          <div className="flex flex-col items-center gap-4 text-center">
            <Spinner className="size-8 text-primary" />
            <div className="space-y-1">
              <h1 className="text-lg font-semibold">Signing out</h1>
              <p className="text-sm text-muted-foreground">
                Please wait while we end your session...
              </p>
            </div>
          </div>
        </main>
      )}

      <Dialog open={sessionsOpen} onOpenChange={setSessionsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Active sessions</DialogTitle>
            <DialogDescription>
              Devices signed in to your account. Revoke one you do not
              recognise.
            </DialogDescription>
          </DialogHeader>

          {sessionsQuery.error && (
            <p
              className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
              role="alert"
            >
              {sessionsQuery.error instanceof Error
                ? sessionsQuery.error.message
                : "Unable to load sessions."}
            </p>
          )}

          <div className="space-y-2">
            {sessionsQuery.isPending &&
              Array.from({ length: 2 }, (_, index) => (
                <Skeleton key={index} className="h-20 w-full" />
              ))}
            {sessionsQuery.data?.map((session) => (
              <div key={session.id} className="rounded-lg border p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {session.user_agent || "Unknown device"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {session.ip_address || "Unknown IP"} · Last used{" "}
                      {session.last_used_at
                        ? new Date(session.last_used_at).toLocaleString()
                        : "unknown"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Expires {new Date(session.expires_at).toLocaleString()}
                    </p>
                  </div>
                  {session.current ? (
                    <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                      This device
                    </span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleRevokeSession(session.id)}
                      disabled={revokingId === session.id}
                      aria-busy={revokingId === session.id}
                    >
                      {revokingId === session.id && <Spinner />}
                      {revokingId === session.id ? "Revoking..." : "Revoke"}
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {!sessionsQuery.isPending && sessionsQuery.data?.length === 0 && (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                No active sessions.
              </p>
            )}
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Close
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
