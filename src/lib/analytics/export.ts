import { formatDecimalINRFromCents } from "./format";
import type {
  AnalyticsExportSection,
  AnalyticsReportData,
  ExportableSectionResult,
} from "./types";

const FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/;

/**
 * Escapes a single CSV field per RFC 4180 and neutralizes spreadsheet formula
 * injection on non-numeric text fields.
 */
export function escapeCsvCell(
  value: string | number | null | undefined,
  options: { numeric?: boolean } = {},
): string {
  if (value === null || value === undefined) {
    return "";
  }

  const raw = String(value);
  const safe =
    !options.numeric && FORMULA_PREFIX_PATTERN.test(raw) ? `'${raw}` : raw;

  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }

  return safe;
}

function buildCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<{ value: string | number | null; numeric?: boolean }>>,
): string {
  const lines = [
    headers.map((header) => escapeCsvCell(header)).join(","),
    ...rows.map((row) =>
      row
        .map((cell) => escapeCsvCell(cell.value, { numeric: cell.numeric }))
        .join(","),
    ),
  ];

  return `${lines.join("\r\n")}\r\n`;
}

export function buildAnalyticsExport(
  report: AnalyticsReportData,
  section: AnalyticsExportSection,
): ExportableSectionResult {
  const dateSuffix = `${report.resolvedRange.startDate}_to_${report.resolvedRange.endDate}`;
  const baseMeta = {
    section,
    reportingPeriod: report.periodLabel,
    startDate: report.resolvedRange.startDate,
    endDate: report.resolvedRange.endDate,
    timezone: report.timezone,
    currency: "INR",
  };

  switch (section) {
    case "overview": {
      const { current } = report.overview;
      const csv = buildCsv(
        [
          "Reporting Period",
          "Start Date",
          "End Date",
          "Total Income (INR)",
          "Total Expenses (INR)",
          "Net Savings (INR)",
          "Savings Rate (%)",
          "Income Transactions",
          "Expense Transactions",
        ],
        [
          [
            { value: report.periodLabel },
            { value: report.resolvedRange.startDate },
            { value: report.resolvedRange.endDate },
            { value: formatDecimalINRFromCents(current.incomeCents), numeric: true },
            { value: formatDecimalINRFromCents(current.expenseCents), numeric: true },
            { value: formatDecimalINRFromCents(current.netSavingsCents), numeric: true },
            {
              value:
                current.savingsRatePct !== null
                  ? current.savingsRatePct.toFixed(1)
                  : "N/A",
              numeric: current.savingsRatePct !== null,
            },
            { value: current.incomeCount, numeric: true },
            { value: current.expenseCount, numeric: true },
          ],
        ],
      );

      return {
        filenameBase: `analytics-overview-${dateSuffix}`,
        periodLabel: report.periodLabel,
        csv,
        json: {
          ...baseMeta,
          overview: {
            totalIncomeINR: formatDecimalINRFromCents(current.incomeCents),
            totalExpensesINR: formatDecimalINRFromCents(current.expenseCents),
            netSavingsINR: formatDecimalINRFromCents(current.netSavingsCents),
            savingsRatePct: current.savingsRatePct,
            incomeCount: current.incomeCount,
            expenseCount: current.expenseCount,
          },
        },
      };
    }

    case "categories": {
      const csv = buildCsv(
        [
          "Reporting Period",
          "Category",
          "Amount Spent (INR)",
          "Share (%)",
          "Transactions",
        ],
        report.categories.items.map((item) => [
          { value: report.periodLabel },
          { value: item.name },
          { value: formatDecimalINRFromCents(item.spentCents), numeric: true },
          { value: item.percentage.toFixed(1), numeric: true },
          { value: item.transactionCount, numeric: true },
        ]),
      );

      return {
        filenameBase: `analytics-categories-${dateSuffix}`,
        periodLabel: report.periodLabel,
        csv,
        json: {
          ...baseMeta,
          totalExpensesINR: formatDecimalINRFromCents(
            report.categories.totalExpenseCents,
          ),
          categories: report.categories.items.map((item) => ({
            category: item.name,
            amountSpentINR: formatDecimalINRFromCents(item.spentCents),
            percentage: item.percentage,
            transactionCount: item.transactionCount,
          })),
        },
      };
    }

    case "monthly": {
      const csv = buildCsv(
        [
          "Reporting Period",
          "Month",
          "Income (INR)",
          "Expenses (INR)",
          "Net Savings (INR)",
          "Savings Rate (%)",
        ],
        report.monthlySummary.map((row) => [
          { value: report.periodLabel },
          { value: row.label },
          { value: formatDecimalINRFromCents(row.incomeCents), numeric: true },
          { value: formatDecimalINRFromCents(row.expenseCents), numeric: true },
          { value: formatDecimalINRFromCents(row.netSavingsCents), numeric: true },
          {
            value:
              row.savingsRatePct !== null ? row.savingsRatePct.toFixed(1) : "N/A",
            numeric: row.savingsRatePct !== null,
          },
        ]),
      );

      return {
        filenameBase: `analytics-monthly-${dateSuffix}`,
        periodLabel: report.periodLabel,
        csv,
        json: {
          ...baseMeta,
          months: report.monthlySummary.map((row) => ({
            monthKey: row.monthKey,
            month: row.label,
            incomeINR: formatDecimalINRFromCents(row.incomeCents),
            expensesINR: formatDecimalINRFromCents(row.expenseCents),
            netSavingsINR: formatDecimalINRFromCents(row.netSavingsCents),
            savingsRatePct: row.savingsRatePct,
          })),
        },
      };
    }

    case "payment-methods": {
      const csv = buildCsv(
        [
          "Reporting Period",
          "Payment Method",
          "Type",
          "Amount Spent (INR)",
          "Share (%)",
          "Transactions",
        ],
        report.paymentMethods.items.map((item) => [
          { value: report.periodLabel },
          { value: item.name },
          { value: item.paymentType },
          { value: formatDecimalINRFromCents(item.spentCents), numeric: true },
          { value: item.percentage.toFixed(1), numeric: true },
          { value: item.transactionCount, numeric: true },
        ]),
      );

      return {
        filenameBase: `analytics-payment-methods-${dateSuffix}`,
        periodLabel: report.periodLabel,
        csv,
        json: {
          ...baseMeta,
          totalExpensesINR: formatDecimalINRFromCents(
            report.paymentMethods.totalExpenseCents,
          ),
          paymentMethods: report.paymentMethods.items.map((item) => ({
            paymentMethod: item.name,
            paymentType: item.paymentType,
            amountSpentINR: formatDecimalINRFromCents(item.spentCents),
            percentage: item.percentage,
            transactionCount: item.transactionCount,
          })),
        },
      };
    }

    case "needs-wants": {
      const csv = buildCsv(
        [
          "Reporting Period",
          "Classification",
          "Amount Spent (INR)",
          "Share (%)",
          "Transactions",
        ],
        report.needsWants.buckets.map((bucket) => [
          { value: report.periodLabel },
          { value: bucket.label },
          { value: formatDecimalINRFromCents(bucket.spentCents), numeric: true },
          { value: bucket.percentage.toFixed(1), numeric: true },
          { value: bucket.transactionCount, numeric: true },
        ]),
      );

      return {
        filenameBase: `analytics-needs-wants-${dateSuffix}`,
        periodLabel: report.periodLabel,
        csv,
        json: {
          ...baseMeta,
          totalExpensesINR: formatDecimalINRFromCents(
            report.needsWants.totalExpenseCents,
          ),
          needsToWantsRatio: report.needsWants.needsToWantsRatio,
          breakdown: report.needsWants.buckets.map((bucket) => ({
            classification: bucket.label,
            amountSpentINR: formatDecimalINRFromCents(bucket.spentCents),
            percentage: bucket.percentage,
            transactionCount: bucket.transactionCount,
          })),
        },
      };
    }
  }
}
