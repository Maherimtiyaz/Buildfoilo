import type { DateRange } from "@/schemas";

export const RANGE_LABELS: Record<DateRange, string> = {
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "12m": "Last 12 months",
  all: "All available history",
};

export function rangeStart(range: DateRange, now = new Date()): Date | null {
  const d = new Date(now);
  switch (range) {
    case "30d":
      d.setDate(d.getDate() - 30);
      return d;
    case "90d":
      d.setDate(d.getDate() - 90);
      return d;
    case "12m":
      d.setFullYear(d.getFullYear() - 1);
      return d;
    case "all":
      return null;
  }
}

/** Bucket key: day for ≤90 days, ISO week start for 12 months, month for all. */
export function bucketKey(date: Date, range: DateRange): string {
  if (range === "30d" || range === "90d") return date.toISOString().slice(0, 10);
  if (range === "12m") {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 7);
}
