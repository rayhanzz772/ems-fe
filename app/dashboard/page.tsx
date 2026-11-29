"use client";

import { useAuth } from "@/hooks/use-auth";
import { AccessDenied } from "@/components/access-denied";
import { EmployeeDashboard } from "./employee-dashboard";
import { HrDashboard } from "./hr-dashboard";

export default function DashboardPage() {
  const { can, loading: authLoading } = useAuth();

  if (authLoading) return null;

  // Data organisasi hanya untuk yang boleh melihat karyawan/absensi. Selain
  // itu dashboard karyawan memakai endpoint self-service.
  if (can("employee.read") || can("attendance.read")) {
    return can("dashboard.read") ? <HrDashboard /> : <AccessDenied />;
  }
  return can("attendance.read_self") ? <EmployeeDashboard /> : <AccessDenied />;
}
