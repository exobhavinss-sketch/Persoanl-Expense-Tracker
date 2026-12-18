import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import type { FoodPageData } from "@/lib/food/types";
import type { DataResult } from "@/lib/transactions/types";
import { FoodBudgetsAndInsights } from "./food-budgets-and-insights";
import { FoodCharts } from "./food-charts";
import { FoodDateFilter } from "./food-date-filter";
import { AddFoodExpenseButton } from "./food-expense-modals";
import { FoodHistorySection } from "./food-history-section";
import { FoodSummaryCards } from "./food-summary-cards";

type FoodPageViewProps = {
  result: DataResult<FoodPageData>;
};

export function FoodPageView({ result }: FoodPageViewProps) {
  if (!result.ok) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Workspace"
          title="Food & Dining"
          description="Meals, groceries, deliveries, and food budget progress."
        />
        <Alert variant="error">{result.error}</Alert>
      </div>
    );
  }

  const data = result.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Food & Dining"
        description="Track every meal, grocery trip, and order in one place—synced automatically with your transactions, budgets, and analytics."
        actions={
          <AddFoodExpenseButton
            today={data.today}
            foodCategories={data.foodCategories}
            paymentMethods={data.paymentMethods}
            defaultCategoryId={data.defaultCategoryId}
            groceriesCategoryId={data.groceriesCategoryId}
          />
        }
      />

      <FoodDateFilter
        filters={data.filters}
        periodLabel={data.periodLabel}
        timezone={data.timezone}
      />

      <FoodSummaryCards summary={data.summary} periodLabel={data.periodLabel} />

      <FoodCharts
        dailySeries={data.dailySeries}
        weeklySeries={data.weeklySeries}
        monthlySeries={data.monthlySeries}
        categoryBreakdown={data.categoryBreakdown}
        mealBreakdown={data.mealBreakdown}
      />

      <FoodBudgetsAndInsights
        today={data.today}
        budgetOverview={data.budgetOverview}
        insights={data.insights}
      />

      <FoodHistorySection
        today={data.today}
        items={data.history.items}
        total={data.history.total}
        page={data.history.page}
        totalPages={data.history.totalPages}
        filters={data.filters}
        foodCategories={data.foodCategories}
        paymentMethods={data.paymentMethods}
        defaultCategoryId={data.defaultCategoryId}
        groceriesCategoryId={data.groceriesCategoryId}
      />
    </div>
  );
}
