"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const trendConfig = {
  gross: { label: "Gross", color: "var(--chart-1)" },
  net: { label: "Net", color: "var(--chart-2)" },
} satisfies ChartConfig;

const statusConfig = {
  value: { label: "Runs", color: "var(--chart-1)" },
} satisfies ChartConfig;

export function PayrollTrendChart({
  data,
}: {
  data: Array<{ month: string; gross: number; net: number }>;
}) {
  return (
    <ChartContainer config={trendConfig} className="h-[280px] w-full">
      <BarChart data={data} margin={{ left: 4, right: 12, top: 12 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(value: number) => `${Math.round(value / 1_000_000)}M`}
        />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent indicator="line" />}
        />
        <Bar dataKey="gross" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
        <Bar dataKey="net" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}

export function PayrollStatusChart({
  data,
}: {
  data: Array<{ name: string; value: number; fill: string }>;
}) {
  return (
    <ChartContainer config={statusConfig} className="h-[240px] w-full">
      <PieChart>
        <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={54}>
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.fill} />
          ))}
        </Pie>
      </PieChart>
    </ChartContainer>
  );
}
