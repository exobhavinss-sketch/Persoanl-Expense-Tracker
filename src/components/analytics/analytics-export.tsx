"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type {
  AnalyticsExportFormat,
  AnalyticsExportSection,
  AnalyticsQueryState,
} from "@/lib/analytics/types";

const EXPORT_SECTION_LABELS: Record<AnalyticsExportSection, string> = {
  overview: "Financial overview",
  categories: "Category breakdown",
  monthly: "Monthly summary",
  "payment-methods": "Payment methods",
  "needs-wants": "Needs vs Wants",
};

type AnalyticsExportProps = {
  query: AnalyticsQueryState;
};

export function AnalyticsExport({ query }: AnalyticsExportProps) {
  const [section, setSection] = useState<AnalyticsExportSection>("overview");
  const [format, setFormat] = useState<AnalyticsExportFormat>("csv");
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    if (isExporting) {
      return;
    }

    setIsExporting(true);

    try {
      const params = new URLSearchParams({
        section,
        format,
        preset: query.preset,
        grain: query.grain,
      });

      if (query.preset === "custom") {
        params.set("from", query.from);
        params.set("to", query.to);
      }

      const response = await fetch(`/api/analytics/export?${params.toString()}`, {
        method: "GET",
        credentials: "same-origin",
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Unable to export analytics report.");
      }

      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") ?? "";
      const filenameMatch = /filename="([^"]+)"/i.exec(disposition);
      const filename =
        filenameMatch?.[1] ?? `analytics-${section}.${format}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      toast.success(
        `Exported ${EXPORT_SECTION_LABELS[section]} (${format.toUpperCase()}).`,
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "We couldn't export this report right now.";
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-44">
        <Select
          aria-label="Report section to export"
          value={section}
          onChange={(event) =>
            setSection(event.target.value as AnalyticsExportSection)
          }
          disabled={isExporting}
          className="h-9 text-xs"
        >
          {(Object.keys(EXPORT_SECTION_LABELS) as AnalyticsExportSection[]).map(
            (key) => (
              <option key={key} value={key}>
                {EXPORT_SECTION_LABELS[key]}
              </option>
            ),
          )}
        </Select>
      </div>

      <div className="w-24">
        <Select
          aria-label="Export file format"
          value={format}
          onChange={(event) =>
            setFormat(event.target.value as AnalyticsExportFormat)
          }
          disabled={isExporting}
          className="h-9 text-xs"
        >
          <option value="csv">CSV</option>
          <option value="json">JSON</option>
        </Select>
      </div>

      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={handleExport}
        disabled={isExporting}
      >
        {isExporting ? (
          <>
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Exporting…
          </>
        ) : (
          <>
            <Download className="size-3.5" aria-hidden="true" />
            Export
          </>
        )}
      </Button>
    </div>
  );
}
