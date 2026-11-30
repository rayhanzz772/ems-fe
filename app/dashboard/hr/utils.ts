export const departmentColors = [
  "rgba(37, 99, 235, 0.8)",
  "rgba(124, 58, 237, 0.8)",
  "rgba(219, 39, 119, 0.8)",
  "rgba(8, 145, 178, 0.8)",
  "rgba(22, 163, 74, 0.8)",
  "rgba(202, 138, 4, 0.8)",
];

export function initialsFor(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "HR"
  );
}

const activityDateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatActivityDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : activityDateFormatter.format(date);
}

export function activityLabel(action: string, entity: string) {
  return `${action.charAt(0)}${action.slice(1).toLowerCase()} ${entity.toLowerCase()}`;
}
