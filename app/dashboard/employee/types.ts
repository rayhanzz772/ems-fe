export type LeaveBalance = {
  id: string;
  allocated_days: number | string;
  adjustment_days: number | string;
  used_days: number | string;
  leave_type?: { name?: string; color?: string } | null;
};

export type Holiday = {
  id: string;
  date: string;
  name: string;
  branch_id: string | null;
  branch?: { name?: string } | null;
};

export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type SelfLeave = {
  id: string;
  status: LeaveStatus;
  type: string;
  color: string;
  startDate: string;
  endDate: string;
  durationDays: number;
};
