"use client";

import { useState, type ReactNode } from "react";
import { ThemeProvider } from "next-themes";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { Toaster } from "@/components/ui/toast";
import { OfflineBanner } from "@/components/offline-banner";
import { AuthProvider } from "@/hooks/use-auth";
import { QUERY_CACHE_KEY } from "@/lib/offline-cache";

const CACHE_MAX_AGE = 24 * 60 * 60 * 1000;

// Hanya modul yang berguna offline. users/roles/audit logs tidak disimpan.
const offlineQueryKeys = new Set([
  "dashboard",
  "attendance",
  "leaves",
  "holidays",
  "shifts",
  "employees",
  "departments",
  "branches",
  "positions",
  "notifications",
  "leave-types",
  "employee-departments",
  "employee-positions",
  "employee-branches",
  "employee-managers",
  "employee-shifts",
]);

const noopStorage: Storage = {
  key: () => null,
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
  clear: () => undefined,
  length: 0,
};

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: CACHE_MAX_AGE,
            refetchOnWindowFocus: false,
          },
          // Tulis offline harus gagal cepat, bukan menggantung sebagai paused.
          mutations: { networkMode: "always" },
        },
      }),
  );
  const [persister] = useState(() =>
    createSyncStoragePersister({
      storage:
        typeof window === "undefined" ? noopStorage : window.localStorage,
      key: QUERY_CACHE_KEY,
      throttleTime: 1000,
    }),
  );

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: CACHE_MAX_AGE,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.state.status === "success" &&
            offlineQueryKeys.has(String(query.queryKey[0])),
        },
      }}
    >
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <AuthProvider>
          {children}
          <Toaster />
          <OfflineBanner />
        </AuthProvider>
      </ThemeProvider>
    </PersistQueryClientProvider>
  );
}
