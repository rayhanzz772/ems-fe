import type { AuthUser } from "@/lib/api";

export const PERMISSIONS = [
  "dashboard.read", "user.read", "user.create", "user.update", "user.delete",
  "role.read", "role.create", "role.update", "role.delete", "role.permission.assign",
  "department.read", "department.create", "department.update", "department.delete",
  "branch.read", "branch.create", "branch.update", "branch.delete",
  "position.read", "position.create", "position.update", "position.delete",
  "leave_type.read", "leave_type.create", "leave_type.update", "leave_type.delete",
  "leave_request.read", "leave_request.create", "leave_request.update",
  "leave_request.delete", "leave_request.decide", "leave_request.decide_direct_report",
  "leave_balance.read", "leave_balance.create", "leave_balance.update", "leave_balance.delete",
  "employee.read", "employee.create", "employee.update", "employee.delete", "employee.export",
  "attendance.read", "attendance.read_self", "attendance.record_self", "attendance.update",
  "attendance.export", "attendance.adjust.request", "attendance.adjust.decide",
  "attendance.summary.close", "shift.read", "shift.create", "shift.update", "shift.delete",
  "shift.assign", "holiday.read", "holiday.manage",
  "audit_log.read", "audit_log.export",
  "payroll.read", "payroll.export", "payroll.config.manage",
  "payroll.component.manage", "payroll.structure.manage", "payroll.period.manage",
  "payroll.run.create", "payroll.run.approve", "payroll.run.finalize",
  "payroll.run.pay", "payroll.run.void", "payroll.run.reopen",
  "payroll.variable.manage", "payroll.variable.approve",
  "payroll.payslip.read_self",
] as const;

// Fallback only: `/auth/get-me` normally sends the permission list from the DB.
// Keep it aligned with docs/fe-integration-guide.md §6.1/§6.3, especially the
// absence of `employee.read` for EMPLOYEE (it exposes every employee's PII).
const rolePermissions: Record<string, readonly string[]> = {
  ADMIN: ["*"],
  HR: ["dashboard.read", "employee.read", "employee.create", "employee.update", "employee.export", "department.read", "user.read", "audit_log.read", "leave_type.read", "leave_request.read", "leave_request.create", "leave_request.update", "leave_request.delete", "leave_request.decide", "leave_balance.read", "attendance.read", "attendance.read_self", "attendance.record_self", "attendance.update", "attendance.export", "attendance.adjust.request", "attendance.adjust.decide", "attendance.summary.close", "shift.read", "shift.create", "shift.update", "shift.delete", "shift.assign", "holiday.read", "holiday.manage", "payroll.read", "payroll.export", "payroll.component.manage", "payroll.structure.manage", "payroll.period.manage", "payroll.run.create", "payroll.run.approve", "payroll.run.finalize", "payroll.run.pay", "payroll.run.void", "payroll.variable.manage", "payroll.variable.approve", "payroll.payslip.read_self"],
  EMPLOYEE: ["dashboard.read", "leave_request.read", "leave_request.create", "leave_request.update", "leave_type.read", "leave_balance.read", "attendance.read_self", "attendance.record_self", "attendance.adjust.request", "holiday.read", "shift.read", "payroll.payslip.read_self"],
};

export function getPermissions(user: AuthUser | null) {
  if (!user) return [];
  return user.permissions ?? rolePermissions[user.role] ?? [];
}

export function canPermission(user: AuthUser | null, permission: string) {
  const permissions = getPermissions(user);
  return permissions.includes("*") || permissions.includes(permission);
}
