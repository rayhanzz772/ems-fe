"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, type ApiResponse } from "@/lib/api";
import type { MyAttendance, Shift } from "@/lib/attendance";
import { showError, showSuccess } from "@/lib/toast";

export function useMyAttendance(period: string, enabled: boolean) {
  return useQuery<MyAttendance>({
    queryKey: ["attendance", "my", period],
    queryFn: async () => {
      const response = await api.get<ApiResponse<MyAttendance>>(
        `/attendance/my?period=${encodeURIComponent(period)}`,
      );
      return response.data;
    },
    enabled,
  });
}

export function useShifts(enabled: boolean) {
  return useQuery<Shift[]>({
    queryKey: ["attendance", "shifts", "dashboard"],
    queryFn: async () => {
      const response = await api.get<ApiResponse<Shift[]>>(
        "/attendance/shifts?per_page=100",
      );
      return response.data;
    },
    enabled,
  });
}

export function usePunch() {
  const queryClient = useQueryClient();
  const [punching, setPunching] = useState<"in" | "out" | null>(null);
  const [actionError, setActionError] = useState("");

  async function punch(kind: "in" | "out") {
    if (punching) return;
    setActionError("");
    setPunching(kind);
    try {
      await api.post(`/attendance/check-${kind}`, {});
      showSuccess(kind === "in" ? "Checked in" : "Checked out");
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    } catch (requestError) {
      const message =
        requestError instanceof ApiError
          ? requestError.message
          : `Unable to check ${kind}.`;
      setActionError(message);
      showError(`Unable to check ${kind}`, message);
    } finally {
      setPunching(null);
    }
  }

  return { punch, punching, actionError, clearError: () => setActionError("") };
}
