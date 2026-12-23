export interface ChartDatum {
  key: string;
  label: string;
  gross: number;
  net: number;
  count: number;
}

export interface TimestampedRevenueRecord {
  dateStr?: string | null;
  gross: number;
  net: number;
}

function parseIsoDate(dateStr?: string | null): Date | null {
  if (!dateStr || dateStr === "-") return null;
  const normalized = dateStr.length >= 10 ? dateStr.slice(0, 10) : dateStr;
  const d = new Date(`${normalized}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function getIsoWeekKey(date: Date): { key: string; label: string } {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const wStr = String(weekNo).padStart(2, "0");
  return {
    key: `${tmp.getUTCFullYear()}-W${wStr}`,
    label: `Mg ${wStr} '${String(tmp.getUTCFullYear()).slice(-2)}`,
  };
}

export function aggregateByPeriod(
  records: TimestampedRevenueRecord[],
  granularity: "month" | "week"
): ChartDatum[] {
  const map = new Map<string, ChartDatum>();

  for (const r of records) {
    const d = parseIsoDate(r.dateStr);
    if (!d) continue;

    let key: string;
    let label: string;
    if (granularity === "month") {
      const m = String(d.getMonth() + 1).padStart(2, "0");
      key = `${d.getFullYear()}-${m}`;
      label = `${MONTH_NAMES[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`;
    } else {
      const wk = getIsoWeekKey(d);
      key = wk.key;
      label = wk.label;
    }

    const existing = map.get(key) || { key, label, gross: 0, net: 0, count: 0 };
    existing.gross += Math.round(r.gross);
    existing.net += Math.round(r.net);
    existing.count += 1;
    map.set(key, existing);
  }

  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
}
