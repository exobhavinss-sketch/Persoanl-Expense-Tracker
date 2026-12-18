"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, RotateCcw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ANALYTICS_PRESET_LABELS } from "@/lib/analytics/dates";
import {
  ANALYTICS_PRESETS,
  type AnalyticsPreset,
  type AnalyticsQueryState,
} from "@/lib/analytics/types";
import { buildAnalyticsHref } from "@/lib/analytics/validation";

type AnalyticsDateFilterProps = {
  query: AnalyticsQueryState;
  periodLabel: string;
  timezone: string;
};

export function AnalyticsDateFilter({
  query,
  periodLabel,
  timezone,
}: AnalyticsDateFilterProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [preset, setPreset] = useState<AnalyticsPreset>(query.preset);
  const [fromDate, setFromDate] = useState(query.from);
  const [toDate, setToDate] = useState(query.to);
  const [dateError, setDateError] = useState<string | null>(null);

  const navigateWith = (next: Partial<AnalyticsQueryState>) => {
    setDateError(null);
    const href = buildAnalyticsHref({
      preset: next.preset ?? preset,
      from: next.from ?? fromDate,
      to: next.to ?? toDate,
      grain: next.grain,
      selectedCategoryKey: query.selectedCategoryKey,
    });

    startTransition(() => {
      router.push(href);
    });
  };

  const handlePresetChange = (nextPreset: AnalyticsPreset) => {
    setPreset(nextPreset);
    setDateError(null);

    if (nextPreset === "custom") {
      return;
    }

    navigateWith({ preset: nextPreset, grain: undefined });
  };

  const handleCustomSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!fromDate || !toDate) {
      setDateError("Select both a start date and an end date.");
      return;
    }

    if (fromDate > toDate) {
      setDateError("Start date must not be after the end date.");
      return;
    }

    navigateWith({
      preset: "custom",
      from: fromDate,
      to: toDate,
      grain: undefined,
    });
  };

  const handleReset = () => {
    setPreset("this_month");
    setDateError(null);
    startTransition(() => {
      router.push("/analytics");
    });
  };

  return (
    <section
      aria-label="Date range filter"
      className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3 py-1 text-xs font-medium text-accent-strong">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {periodLabel}
          </span>
          <span className="text-xs text-muted-foreground">
            Timezone: <span className="font-medium text-foreground">{timezone}</span>
          </span>
          {isPending ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Updating…
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full sm:w-52">
            <label
              htmlFor="analytics-preset"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Reporting period
            </label>
            <Select
              id="analytics-preset"
              value={preset}
              disabled={isPending}
              onChange={(event) =>
                handlePresetChange(event.target.value as AnalyticsPreset)
              }
              className="h-10 text-sm"
            >
              {ANALYTICS_PRESETS.map((option) => (
                <option key={option} value={option}>
                  {ANALYTICS_PRESET_LABELS[option]}
                </option>
              ))}
            </Select>
          </div>

          {query.preset !== "this_month" ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-10"
              onClick={handleReset}
              disabled={isPending}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              This month
            </Button>
          ) : null}
        </div>
      </div>

      {preset === "custom" ? (
        <form
          onSubmit={handleCustomSubmit}
          className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end"
        >
          <div className="w-full sm:w-44">
            <label
              htmlFor="analytics-from"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Start date
            </label>
            <Input
              id="analytics-from"
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={fromDate}
              disabled={isPending}
              invalid={Boolean(dateError)}
              onChange={(event) => {
                setFromDate(event.target.value);
                setDateError(null);
              }}
              className="h-10 text-sm"
            />
          </div>

          <div className="w-full sm:w-44">
            <label
              htmlFor="analytics-to"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              End date
            </label>
            <Input
              id="analytics-to"
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={toDate}
              disabled={isPending}
              invalid={Boolean(dateError)}
              onChange={(event) => {
                setToDate(event.target.value);
                setDateError(null);
              }}
              className="h-10 text-sm"
            />
          </div>

          <Button type="submit" size="sm" className="h-10" disabled={isPending}>
            Apply range
          </Button>
        </form>
      ) : null}

      {dateError ? (
        <div className="mt-3">
          <Alert variant="error">{dateError}</Alert>
        </div>
      ) : null}
    </section>
  );
}
