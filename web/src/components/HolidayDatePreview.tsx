"use client";

import { formatDateWithHoliday, publicHolidayLabel } from "@/lib/sa-public-holidays";

export function HolidayDatePreview({ isoDate }: { isoDate: string }) {
  if (!isoDate) return null;
  const holiday = publicHolidayLabel(isoDate);
  if (!holiday) return null;
  const [year, month, day] = isoDate.split("-").map(Number);
  const label = new Intl.DateTimeFormat("en-ZA", {
    timeZone: "UTC",
    dateStyle: "full",
  }).format(new Date(Date.UTC(year!, month! - 1, day!, 12)));
  return (
    <p className="text-sm text-emerald-900/70">
      {formatDateWithHoliday(label, isoDate)}
    </p>
  );
}
