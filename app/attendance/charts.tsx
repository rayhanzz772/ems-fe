"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  type ChartConfig,
} from "@/components/ui/chart";
import type { AttendanceDay, DayStatus } from "@/lib/attendance";
import {
  dayStatusOrder,
  formatDateKey,
  statusMeta,
  toNumber,
} from "@/lib/attendance";

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  fontSize: 12,
  color: "var(--card-foreground)",
} as const;

const hoursConfig: ChartConfig = {
  hours: { label: "Worked hours", color: "#2a70f0" },
};

export function DailyHoursChart({ days }: { days: AttendanceDay[] }) {
  const data = days.map((day) => ({
    date: day.date,
    hours: Number((toNumber(day.worked_minutes) / 60).toFixed(2)),
    fill: statusMeta[day.status].chart,
    status: statusMeta[day.status].label,
  }));

  return (
    <ChartContainer
      config={hoursConfig}
      className="aspect-auto h-[230px] w-full"
    >
      <BarChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          minTickGap={16}
          tickFormatter={(value) => String(value).slice(8, 10)}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={40}
          allowDecimals={false}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)" }}
          contentStyle={tooltipStyle}
          labelFormatter={(value) =>
            formatDateKey(String(value), {
              weekday: "short",
              day: "numeric",
              month: "short",
            })
          }
          formatter={(value, _name, item) => [
            `${value} h`,
            item?.payload?.status ?? "Worked",
          ]}
        />
        <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
          {data.map((entry) => (
            <Cell key={entry.date} fill={entry.fill} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

const donutConfig: ChartConfig = {
  value: { label: "Days" },
};

export function StatusBreakdownChart({ days }: { days: AttendanceDay[] }) {
  const counts = new Map<DayStatus, number>();
  for (const day of days) {
    counts.set(day.status, (counts.get(day.status) ?? 0) + 1);
  }

  const data = dayStatusOrder
    .filter((status) => counts.has(status))
    .map((status) => ({
      key: status,
      name: statusMeta[status].label,
      value: counts.get(status) ?? 0,
      fill: statusMeta[status].chart,
    }));

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <ChartContainer
        config={donutConfig}
        className="aspect-square h-[140px] w-[140px] shrink-0"
      >
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={42}
            outerRadius={66}
            paddingAngle={2}
            strokeWidth={0}
          >
            {data.map((entry) => (
              <Cell key={entry.key} fill={entry.fill} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
        </PieChart>
      </ChartContainer>
      <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-1">
        {data.map((entry) => (
          <li
            key={entry.key}
            className="flex items-center justify-between gap-2"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: entry.fill }}
              />
              <span className="truncate text-muted-foreground">
                {entry.name}
              </span>
            </span>
            <span className="font-medium tabular-nums">{entry.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
