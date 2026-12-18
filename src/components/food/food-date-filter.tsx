"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, RotateCcw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  FOOD_DATE_PRESET_LABELS,
  FOOD_DATE_PRESET_VALUES,
  type FoodDatePreset,
  type FoodFilterState,
} from "@/lib/food/types";
import { buildFoodHref } from "@/lib/food/validation";

type FoodDateFilterProps = {
  filters: FoodFilterState;
  periodLabel: string;
  timezone: string;
};

export function FoodDateFilter({
  filters,
  periodLabel,
  timezone,
}: FoodDateFilterProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [preset, setPreset] = useState<FoodDatePreset>(filters.preset);
  const [fromDate, setFromDate] = useState(filters.from);
  const [toDate, setToDate] = useState(filters.to);
  const [dateError, setDateError] = useState<string | null>(null);

  const navigateWith = (overrides: Partial<FoodFilterState>) => {
    setDateError(null);
    const href = buildFoodHref(filters, { ...overrides, page: 1 });
    startTransition(() => {
      router.push(href);
    });
  };

  const handlePresetChange = (nextPreset: FoodDatePreset) => {
    setPreset(nextPreset);
    setDateError(null);
    if (nextPreset === "custom") {
      return;
    }
    navigateWith({ preset: nextPreset });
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
    navigateWith({ preset: "custom", from: fromDate, to: toDate });
  };

  return (
    <section
      aria-label="Food reporting period"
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

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-[180px]">
            <label
              htmlFor="food-date-preset"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Reporting period
            </label>
            <Select
              id="food-date-preset"
              value={preset}
              onChange={(e) => handlePresetChange(e.target.value as FoodDatePreset)}
            >
              {FOOD_DATE_PRESET_VALUES.map((option) => (
                <option key={option} value={option}>
                  {FOOD_DATE_PRESET_LABELS[option]}
                </option>
              ))}
            </Select>
          </div>

          {preset === "custom" ? (
            <form
              onSubmit={handleCustomSubmit}
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <div>
                <label
                  htmlFor="food-custom-from"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Start date
                </label>
                <Input
                  id="food-custom-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="food-custom-to"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  End date
                </label>
                <Input
                  id="food-custom-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
              <Button type="submit" size="md">
                Apply
              </Button>
            </form>
          ) : null}

          {filters.preset !== "this_month" ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                setPreset("this_month");
                setDateError(null);
                startTransition(() => router.push("/food"));
              }}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </Button>
          ) : null}
        </div>
      </div>

      {dateError ? (
        <Alert variant="error" className="mt-3">
          {dateError}
        </Alert>
      ) : null}

      {filters.rangeError ? (
        <Alert variant="error" className="mt-3">
          {filters.rangeError}
        </Alert>
      ) : null}
    </section>
  );
}
