"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui";

type AttendanceHeaderProps = {
  todayLabel: string;
  canRequestAdjustment: boolean;
  onRequestAdjustment: () => void;
};

export function AttendanceHeader({
  todayLabel,
  canRequestAdjustment,
  onRequestAdjustment,
}: AttendanceHeaderProps) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          {todayLabel}
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
          Attendance
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Record your attendance and keep track of your working hours.
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {canRequestAdjustment && (
          <Button onClick={onRequestAdjustment}>
            <Plus aria-hidden="true" />
            Request adjustment
          </Button>
        )}
      </div>
    </header>
  );
}
