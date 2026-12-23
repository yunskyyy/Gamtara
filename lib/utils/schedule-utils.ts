export function toLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function eachDateInRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return dates;
  }
  const cur = new Date(start);
  while (cur <= end && dates.length < 90) {
    dates.push(toLocalIsoDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export interface ConflictAnalysis {
  hasConflict: boolean;
  overlapDates: string[];
  suggestedStart: string | null;
  suggestedEnd: string | null;
  note: string;
}

export function findScheduleConflict(
  approvedStart: string,
  approvedEnd: string,
  otherStart: string,
  otherEnd: string
): ConflictAnalysis {
  const approvedSet = new Set(eachDateInRange(approvedStart, approvedEnd));
  const otherDates = eachDateInRange(otherStart, otherEnd);

  const overlapDates = otherDates.filter((d) => approvedSet.has(d));
  if (overlapDates.length === 0) {
    return {
      hasConflict: false,
      overlapDates: [],
      suggestedStart: null,
      suggestedEnd: null,
      note: "",
    };
  }

  const remainingDates = otherDates.filter((d) => !approvedSet.has(d));
  const suggestedStart = remainingDates[0] ?? null;
  const suggestedEnd = remainingDates[remainingDates.length - 1] ?? null;

  const overlapLabel = overlapDates.join(", ");
  const note =
    suggestedStart && suggestedEnd
      ? `Alat pada tanggal ${overlapLabel} sudah disetujui untuk peminjam lain. Tanggal tersisa yang bisa dipakai: ${
          suggestedStart === suggestedEnd
            ? suggestedStart
            : `${suggestedStart} s/d ${suggestedEnd}`
        }. Apakah ingin ubah jadwal peminjaman atau batalkan?`
      : `Seluruh tanggal yang diminta (${overlapLabel}) sudah disetujui untuk peminjam lain. Silakan ubah ke tanggal lain atau batalkan permintaan ini.`;

  return {
    hasConflict: true,
    overlapDates,
    suggestedStart,
    suggestedEnd,
    note,
  };
}

export function isRequestExpired(endDate?: string | null, status?: string | null): boolean {
  if (!endDate || endDate === "-" || !status) return false;
  const upper = status.toUpperCase();
  const pendingLike = [
    "PENDING_APPROVAL",
    "APPROVED_UNPAID",
    "CONFLICT_RESCHEDULE",
    "PENDING",
    "APPROVED",
  ];
  if (!pendingLike.includes(upper)) return false;
  const today = toLocalIsoDate();
  return today > endDate;
}

export function getDaysOverdue(endDate?: string | null): number {
  if (!endDate || endDate === "-") return 0;
  const todayStr = toLocalIsoDate();
  if (todayStr <= endDate) return 0;
  const today = new Date(`${todayStr}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(end.getTime())) return 0;
  return Math.max(0, Math.ceil((today.getTime() - end.getTime()) / (1000 * 60 * 60 * 24)));
}
