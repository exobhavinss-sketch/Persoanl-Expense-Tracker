import { roundOneDecimal } from "@/lib/analytics/calculations";
import { formatINRFromCents } from "@/lib/transactions/format";
import type {
  FoodCategoryBreakdownItem,
  FoodExpenseItem,
  FoodInsightItem,
  FoodSummaryMetrics,
  MealBreakdownItem,
} from "./types";

const RESTAURANT_STYLE_CATEGORIES = new Set<string>([
  "restaurants",
  "online_food",
  "fast_food",
  "street_food",
]);

function isWeekendIsoDate(isoDate: string): boolean {
  const [y, m, d] = isoDate.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}

/**
 * Generates factual, deterministic food spending insights with explicit
 * comparison periods and strict insufficient-data guards.
 */
export function buildFoodInsights(params: {
  rangeItems: readonly FoodExpenseItem[];
  summary: FoodSummaryMetrics;
  categoryBreakdown: readonly FoodCategoryBreakdownItem[];
  mealBreakdown: readonly MealBreakdownItem[];
  previousMonthItems: readonly FoodExpenseItem[];
  currentMonthSpentCents: number;
  periodLabel: string;
}): FoodInsightItem[] {
  const {
    rangeItems,
    summary,
    categoryBreakdown,
    mealBreakdown,
    previousMonthItems,
    currentMonthSpentCents,
    periodLabel,
  } = params;

  if (rangeItems.length === 0) {
    return [];
  }

  const insights: FoodInsightItem[] = [];

  // 1. Highest food spending category (exclude unspecified bucket if real ones exist)
  const topNamedCategory = categoryBreakdown.find(
    (c) => c.key !== "unspecified",
  );
  if (topNamedCategory && categoryBreakdown.length > 0) {
    insights.push({
      id: "top-food-category",
      title: `Top category: ${topNamedCategory.label}`,
      description: `${topNamedCategory.label} accounts for ${topNamedCategory.percentage.toFixed(1)}% of food spending (${formatINRFromCents(topNamedCategory.spentCents)} across ${topNamedCategory.count} expense${topNamedCategory.count === 1 ? "" : "s"}).`,
      detail: periodLabel,
      tone: "neutral",
    });
  }

  // 2. Most expensive meal type
  const namedMeals = mealBreakdown.filter((m) => m.key !== "unspecified");
  if (namedMeals.length >= 2) {
    const topMeal = namedMeals[0];
    insights.push({
      id: "top-meal-type",
      title: `Highest meal spend: ${topMeal.label}`,
      description: `${topMeal.label} makes up ${topMeal.percentage.toFixed(1)}% of food spend at ${formatINRFromCents(topMeal.spentCents)} (${topMeal.count} entries, avg ${formatINRFromCents(topMeal.averageCents)}).`,
      detail: periodLabel,
      tone: "neutral",
    });
  }

  // 3. Average daily & highest spending day
  if (summary.highestDay) {
    insights.push({
      id: "daily-pace-peak",
      title: `Average ${formatINRFromCents(summary.averageDailyCents)} / day`,
      description: `Your highest food spending day in this period was ${summary.highestDay.label} at ${formatINRFromCents(summary.highestDay.spentCents)} (${summary.highestDay.count} transaction${summary.highestDay.count === 1 ? "" : "s"}).`,
      detail: `${summary.rangeDayCount} day${summary.rangeDayCount === 1 ? "" : "s"} in range`,
      tone: "neutral",
    });
  }

  // 4. Current month vs previous month food spending
  const prevMonthSpentCents = previousMonthItems.reduce(
    (sum, item) => sum + item.amountCents,
    0,
  );
  if (prevMonthSpentCents > 0 && currentMonthSpentCents > 0) {
    const diffCents = currentMonthSpentCents - prevMonthSpentCents;
    const pct = roundOneDecimal((diffCents / prevMonthSpentCents) * 100);
    const direction = diffCents > 0 ? "higher" : diffCents < 0 ? "lower" : "unchanged";
    insights.push({
      id: "month-over-month-food",
      title:
        diffCents === 0
          ? "Monthly food spend unchanged"
          : `This month is ${Math.abs(pct).toFixed(1)}% ${direction}`,
      description:
        diffCents === 0
          ? `Month-to-date spending (${formatINRFromCents(currentMonthSpentCents)}) matches last month.`
          : `Month-to-date food spend (${formatINRFromCents(currentMonthSpentCents)}) is ${formatINRFromCents(Math.abs(diffCents))} ${direction} than last month (${formatINRFromCents(prevMonthSpentCents)}).`,
      detail: "Current month vs previous month",
      tone: diffCents < 0 ? "positive" : diffCents > 0 ? "warning" : "neutral",
    });
  }

  // 5. Dining out / orders vs Groceries comparison
  let diningOutCents = 0;
  let groceriesCents = 0;
  for (const item of rangeItems) {
    if (item.foodCategory === "groceries" || item.categoryName.toLowerCase() === "groceries") {
      groceriesCents += item.amountCents;
    } else if (
      item.foodCategory &&
      RESTAURANT_STYLE_CATEGORIES.has(item.foodCategory)
    ) {
      diningOutCents += item.amountCents;
    }
  }
  if (diningOutCents > 0 && groceriesCents > 0) {
    const higher = diningOutCents >= groceriesCents ? "Dining out & orders" : "Groceries";
    insights.push({
      id: "restaurants-vs-groceries",
      title: `${higher} leads between eating out and groceries`,
      description: `Restaurants, fast food, street food & online orders totaled ${formatINRFromCents(diningOutCents)} compared with ${formatINRFromCents(groceriesCents)} for groceries.`,
      detail: periodLabel,
      tone: "neutral",
    });
  }

  // 6. Weekday vs weekend food spending
  let weekdayCents = 0;
  let weekdayDays = 0;
  let weekendCents = 0;
  let weekendDays = 0;
  const weekdayDateSet = new Set<string>();
  const weekendDateSet = new Set<string>();
  for (const item of rangeItems) {
    if (isWeekendIsoDate(item.date)) {
      weekendCents += item.amountCents;
      weekendDateSet.add(item.date);
    } else {
      weekdayCents += item.amountCents;
      weekdayDateSet.add(item.date);
    }
  }
  weekdayDays = weekdayDateSet.size;
  weekendDays = weekendDateSet.size;
  if (weekdayDays >= 2 && weekendDays >= 1) {
    const avgWeekday = Math.round(weekdayCents / weekdayDays);
    const avgWeekend = Math.round(weekendCents / weekendDays);
    const higherSide = avgWeekend > avgWeekday ? "weekends" : "weekdays";
    insights.push({
      id: "weekday-vs-weekend",
      title: `Higher per-active-day spend on ${higherSide}`,
      description: `Active weekdays averaged ${formatINRFromCents(avgWeekday)}/day (${formatINRFromCents(weekdayCents)} total) vs ${formatINRFromCents(avgWeekend)}/day on weekends (${formatINRFromCents(weekendCents)} total).`,
      detail: periodLabel,
      tone: "neutral",
    });
  }

  // 7. Average Breakfast / Lunch / Dinner cost
  const coreMeals = mealBreakdown.filter(
    (m) =>
      (m.key === "breakfast" || m.key === "lunch" || m.key === "dinner") &&
      m.count > 0,
  );
  if (coreMeals.length >= 2) {
    const parts = coreMeals.map(
      (m) => `${m.label}: ${formatINRFromCents(m.averageCents)}`,
    );
    insights.push({
      id: "meal-averages",
      title: "Average cost by core meal",
      description: `${parts.join(" · ")} per transaction.`,
      detail: periodLabel,
      tone: "neutral",
    });
  }

  // 8. Most frequently visited restaurant/vendor (when vendor data exists)
  const vendorCounts = new Map<
    string,
    { display: string; count: number; spentCents: number }
  >();
  for (const item of rangeItems) {
    const rawVendor = item.restaurantName?.trim();
    if (!rawVendor) {
      continue;
    }
    const key = rawVendor.toLowerCase();
    const existing = vendorCounts.get(key) ?? {
      display: rawVendor,
      count: 0,
      spentCents: 0,
    };
    existing.count += 1;
    existing.spentCents += item.amountCents;
    vendorCounts.set(key, existing);
  }
  const topVendor = Array.from(vendorCounts.values()).sort(
    (a, b) => b.count - a.count || b.spentCents - a.spentCents,
  )[0];
  if (topVendor && topVendor.count >= 2) {
    insights.push({
      id: "top-food-vendor",
      title: `Most frequent spot: ${topVendor.display}`,
      description: `Visited or ordered from ${topVendor.display} ${topVendor.count} times totaling ${formatINRFromCents(topVendor.spentCents)}.`,
      detail: periodLabel,
      tone: "neutral",
    });
  }

  return insights;
}
