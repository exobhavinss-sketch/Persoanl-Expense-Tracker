import { formatINRFromCents } from "@/lib/transactions/format";

const percentFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

const ratioFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatAnalyticsPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  const rounded = Math.round(value * 10) / 10;
  return `${percentFormatter.format(rounded)}%`;
}

export function formatSignedPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${percentFormatter.format(Math.abs(rounded))}%`;
}

export function formatSignedPointDelta(points: number | null): string {
  if (points === null || !Number.isFinite(points)) {
    return "—";
  }

  const rounded = Math.round(points * 10) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${percentFormatter.format(Math.abs(rounded))} pp`;
}

export function formatSignedINRCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;

  if (safe === 0) {
    return formatINRFromCents(0);
  }

  const prefix = safe > 0 ? "+" : "−";
  return `${prefix}${formatINRFromCents(Math.abs(safe))}`;
}

export function formatDecimalINRFromCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  return (safe / 100).toFixed(2);
}

export function formatRatio(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return `${ratioFormatter.format(value)} : 1`;
}

export function formatCompactAxisINR(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  const rupees = Math.abs(safe) / 100;
  const sign = safe < 0 ? "−" : "";

  if (rupees >= 1_00_00_000) {
    return `${sign}₹${(rupees / 1_00_00_000).toFixed(1)}Cr`;
  }

  if (rupees >= 1_00_000) {
    return `${sign}₹${(rupees / 1_00_000).toFixed(1)}L`;
  }

  if (rupees >= 1_000) {
    return `${sign}₹${(rupees / 1_000).toFixed(0)}k`;
  }

  return `${sign}₹${rupees.toFixed(0)}`;
}
