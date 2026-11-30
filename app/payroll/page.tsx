"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { useAuth } from "@/hooks/use-auth";

export default function PayrollLandingPage() {
  const router = useRouter();
  const { loading, can } = useAuth();
  const canRead = can("payroll.read");
  const canSelf = can("payroll.payslip.read_self");

  useEffect(() => {
    if (loading) return;
    if (canRead) router.replace("/payroll/overview");
    else if (canSelf) router.replace("/payroll/payslips");
  }, [loading, canRead, canSelf, router]);

  if (loading) return null;
  if (!canRead && !canSelf) return <AccessDenied />;
  return null;
}
