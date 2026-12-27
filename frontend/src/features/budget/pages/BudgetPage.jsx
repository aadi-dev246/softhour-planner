import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, FolderCog, Plus, RefreshCw } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useAuth } from "../../../context/AuthContext";
import { useTheme } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import { getTodayInTimeZone } from "../../../lib/dateUtils";
import { getPageTransition } from "../../../lib/motion";
import { budgetApi } from "../api/budgetApi";
import { BudgetHealthCard } from "../components/BudgetHealthCard";
import { CategoryManagerModal } from "../components/CategoryManagerModal";
import { CategorySpendingCard } from "../components/CategorySpendingCard";
import { FinancialInsightsCard } from "../components/FinancialInsightsCard";
import { FinancialSummaryCards } from "../components/FinancialSummaryCards";
import { GoalContributionsModal } from "../components/GoalContributionsModal";
import { MonthlyBudgetEditorModal } from "../components/MonthlyBudgetEditorModal";
import { MonthlyBudgetPanel } from "../components/MonthlyBudgetPanel";
import { RecentTransactionsCard } from "../components/RecentTransactionsCard";
import { SavingsGoalFormModal } from "../components/SavingsGoalFormModal";
import { SavingsGoalsPanel } from "../components/SavingsGoalsPanel";
import { TransactionFormModal } from "../components/TransactionFormModal";
import { TransactionListPanel } from "../components/TransactionListPanel";

const LazyBudgetAnalyticsCharts = lazy(() =>
  import("../components/BudgetAnalyticsCharts")
);
import {
  DEFAULT_TRANSACTION_FILTERS,
  buildTransactionQueryParams,
  getMonthLabel,
  shiftYearMonth,
} from "../utils/budgetHelpers";
import { getCurrencyConfig } from "../utils/currency";

const PAGE_SIZE = 20;

function parseTodayYearMonth(todayKey) {
  const [y, m] = String(todayKey).split("-");
  return {
    year: Number.parseInt(y, 10) || 2026,
    month: Number.parseInt(m, 10) || 1,
  };
}

export function BudgetPage() {
  const { user } = useAuth();
  const { reducedMotion } = useTheme();
  const { addToast } = useToast();
  const transition = getPageTransition(reducedMotion);

  const userTimezone = user?.preferences?.timezone || "UTC";
  const preferredCurrency = user?.preferences?.preferred_currency || "INR";
  const todayKey = useMemo(() => getTodayInTimeZone(userTimezone), [userTimezone]);
  const currentYm = useMemo(() => parseTodayYearMonth(todayKey), [todayKey]);

  const [selectedYm, setSelectedYm] = useState(currentYm);
  const [activeView, setActiveView] = useState("overview");
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState("");

  const [filters, setFilters] = useState(DEFAULT_TRANSACTION_FILTERS);
  const [page, setPage] = useState(1);
  const [transactions, setTransactions] = useState([]);
  const [totalTxCount, setTotalTxCount] = useState(0);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [transactionsError, setTransactionsError] = useState("");

  const [categories, setCategories] = useState([]);
  const [expenseHistory, setExpenseHistory] = useState([]);
  const [refundHistory, setRefundHistory] = useState([]);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [editingTx, setEditingTx] = useState(null);
  const [submittingTx, setSubmittingTx] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);

  const [monthlyBudget, setMonthlyBudget] = useState(null);
  const [loadingMonthlyBudget, setLoadingMonthlyBudget] = useState(false);
  const [monthlyBudgetError, setMonthlyBudgetError] = useState("");
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);
  const [preselectedBudgetCatId, setPreselectedBudgetCatId] = useState(null);
  const [submittingBudget, setSubmittingBudget] = useState(false);

  const [analyticsMonths, setAnalyticsMonths] = useState(6);
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");

  const [savingsGoals, setSavingsGoals] = useState([]);
  const [loadingGoals, setLoadingGoals] = useState(false);
  const [goalsError, setGoalsError] = useState("");
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [submittingGoal, setSubmittingGoal] = useState(false);

  const [contribGoal, setContribGoal] = useState(null);
  const [contributions, setContributions] = useState([]);
  const [loadingContribs, setLoadingContribs] = useState(false);

  const loadCategories = useCallback(async () => {
    const catsData = await budgetApi.listCategories({ includeArchived: true });
    setCategories(catsData || []);
    return catsData || [];
  }, []);

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    setSummaryError("");
    try {
      const data = await budgetApi.getSummary({
        year: selectedYm.year,
        month: selectedYm.month,
      });
      setSummary(data);
    } catch (err) {
      setSummaryError(err.message || "Unable to load monthly budget overview.");
    } finally {
      setLoadingSummary(false);
    }
  }, [selectedYm.year, selectedYm.month]);

  const loadTransactions = useCallback(async () => {
    setLoadingTransactions(true);
    setTransactionsError("");
    try {
      const params = buildTransactionQueryParams({
        filters,
        selectedYm,
        page,
        pageSize: PAGE_SIZE,
      });
      const data = await budgetApi.listTransactions(params);
      setTransactions(data.items || []);
      setTotalTxCount(data.total_count ?? 0);
    } catch (err) {
      setTransactionsError(err.message || "Unable to load transactions.");
    } finally {
      setLoadingTransactions(false);
    }
  }, [filters, selectedYm, page]);

  const loadTransactionFormContext = useCallback(async () => {
    const [, expData, refData] = await Promise.all([
      loadCategories(),
      budgetApi.listTransactions({ type: "expense", limit: 100 }),
      budgetApi.listTransactions({ type: "refund", limit: 100 }),
    ]);
    setExpenseHistory(expData?.items || []);
    setRefundHistory(refData?.items || []);
  }, [loadCategories]);

  const loadMonthlyBudget = useCallback(async () => {
    setLoadingMonthlyBudget(true);
    setMonthlyBudgetError("");
    try {
      const data = await budgetApi.getMonthlyBudget({
        year: selectedYm.year,
        month: selectedYm.month,
      });
      setMonthlyBudget(data);
    } catch (err) {
      setMonthlyBudgetError(err.message || "Unable to load monthly budget.");
    } finally {
      setLoadingMonthlyBudget(false);
    }
  }, [selectedYm.year, selectedYm.month]);

  const loadAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    setAnalyticsError("");
    try {
      const data = await budgetApi.getAnalytics({
        year: selectedYm.year,
        month: selectedYm.month,
        months: analyticsMonths,
      });
      setAnalytics(data);
    } catch (err) {
      setAnalyticsError(err.message || "Unable to load financial analytics.");
    } finally {
      setLoadingAnalytics(false);
    }
  }, [selectedYm.year, selectedYm.month, analyticsMonths]);

  const loadSavingsGoals = useCallback(async () => {
    setLoadingGoals(true);
    setGoalsError("");
    try {
      const data = await budgetApi.listSavingsGoals();
      setSavingsGoals(data || []);
      return data || [];
    } catch (err) {
      setGoalsError(err.message || "Unable to load savings goals.");
      return [];
    } finally {
      setLoadingGoals(false);
    }
  }, []);

  useEffect(() => {
    loadCategories().catch(() => {});
    loadSavingsGoals();
  }, [loadCategories, loadSavingsGoals]);

  useEffect(() => {
    loadSummary();
    loadMonthlyBudget();
  }, [loadSummary, loadMonthlyBudget]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const handleMonthChange = (nextYm) => {
    setSelectedYm(nextYm);
    setPage(1);
  };

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPage(1);
  };

  const handleClearFilters = () => {
    setFilters(DEFAULT_TRANSACTION_FILTERS);
    setPage(1);
  };

  const handleOpenCreateTx = async () => {
    try {
      await loadTransactionFormContext();
      setEditingTx(null);
      setTxModalOpen(true);
    } catch (err) {
      addToast({
        title: "Could not prepare form",
        description: err.message || "Failed to load categories.",
        tone: "error",
      });
    }
  };

  useEffect(() => {
    if (searchParams.get("action") === "create") {
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
      handleOpenCreateTx();
    }
  }, [searchParams, setSearchParams]);

  const handleOpenEditTx = async (tx) => {
    try {
      await loadTransactionFormContext();
      setEditingTx(tx);
      setTxModalOpen(true);
    } catch (err) {
      addToast({
        title: "Could not load transaction editor",
        description: err.message || "Failed to load categories.",
        tone: "error",
      });
    }
  };

  const handleOpenCategories = async () => {
    try {
      await loadCategories();
      setCatModalOpen(true);
    } catch (err) {
      addToast({
        title: "Could not load categories",
        description: err.message || "Failed to fetch categories.",
        tone: "error",
      });
    }
  };

  const handleSubmitTx = async (payload) => {
    setSubmittingTx(true);
    try {
      if (editingTx) {
        await budgetApi.updateTransaction(editingTx.id, payload);
        addToast({
          title: "Transaction updated",
          description: "Your monthly budget totals have been refreshed.",
          tone: "success",
        });
      } else {
        await budgetApi.createTransaction(payload);
        addToast({
          title: "Transaction recorded",
          description: "Your monthly budget totals have been updated.",
          tone: "success",
        });
      }
      setTxModalOpen(false);
      setEditingTx(null);
      await Promise.all([loadSummary(), loadTransactions(), loadMonthlyBudget(), loadAnalytics()]);
    } finally {
      setSubmittingTx(false);
    }
  };

  const handleDeleteTx = async (tx) => {
    try {
      await budgetApi.deleteTransaction(tx.id);
      addToast({
        title: "Transaction deleted",
        description: "Monthly totals have been recalculated.",
        tone: "sage",
      });
      await Promise.all([loadSummary(), loadTransactions(), loadMonthlyBudget(), loadAnalytics()]);
    } catch (err) {
      addToast({
        title: "Could not delete transaction",
        description: err.message || "Delete failed.",
        tone: "error",
      });
      throw err;
    }
  };

  const handleCreateCategory = async (payload) => {
    await budgetApi.createCategory(payload);
    addToast({ title: "Category created", tone: "success" });
    await loadCategories();
  };

  const handleUpdateCategory = async (categoryId, payload) => {
    await budgetApi.updateCategory(categoryId, payload);
    addToast({ title: "Category updated", tone: "success" });
    await Promise.all([
      loadCategories(),
      loadSummary(),
      loadTransactions(),
      loadMonthlyBudget(),
      loadAnalytics(),
    ]);
  };

  const handleDeleteCategory = async (categoryId, reassignToCategoryId) => {
    await budgetApi.deleteCategory(categoryId, reassignToCategoryId);
    addToast({
      title: "Category deleted",
      description: reassignToCategoryId
        ? "Existing records were reassigned safely."
        : undefined,
      tone: "sage",
    });
    await Promise.all([
      loadCategories(),
      loadSummary(),
      loadTransactions(),
      loadMonthlyBudget(),
      loadAnalytics(),
    ]);
  };

  const handleOpenBudgetEditor = async (preselectCatId = null) => {
    try {
      await loadCategories();
      setPreselectedBudgetCatId(preselectCatId);
      setBudgetEditorOpen(true);
    } catch (err) {
      addToast({
        title: "Could not open budget editor",
        description: err.message || "Failed to load categories.",
        tone: "error",
      });
    }
  };

  const handleSaveMonthlyBudget = async (payload) => {
    setSubmittingBudget(true);
    try {
      await budgetApi.upsertMonthlyBudget(selectedYm.year, selectedYm.month, payload);
      addToast({
        title: "Monthly budget saved",
        description: `Updated limits for ${getMonthLabel(selectedYm.year, selectedYm.month)}.`,
        tone: "success",
      });
      setBudgetEditorOpen(false);
      setPreselectedBudgetCatId(null);
      await Promise.all([loadMonthlyBudget(), loadSummary(), loadAnalytics()]);
    } finally {
      setSubmittingBudget(false);
    }
  };

  const handleRemoveAllocation = async (categoryId) => {
    if (!monthlyBudget) return;
    const remainingAllocations = (monthlyBudget.category_budgets || [])
      .filter((c) => c.allocated_amount !== null && c.category_id !== categoryId)
      .map((c) => ({
        category_id: c.category_id,
        allocated_amount: String(c.allocated_amount),
      }));

    try {
      await budgetApi.upsertMonthlyBudget(selectedYm.year, selectedYm.month, {
        overall_limit: String(monthlyBudget.overall_limit),
        currency: monthlyBudget.currency,
        category_allocations: remainingAllocations,
      });
      addToast({ title: "Allocation removed", tone: "sage" });
      await Promise.all([loadMonthlyBudget(), loadSummary(), loadAnalytics()]);
    } catch (err) {
      addToast({
        title: "Could not remove allocation",
        description: err.message || "Update failed.",
        tone: "error",
      });
      throw err;
    }
  };

  const handleSubmitGoal = async (payload) => {
    setSubmittingGoal(true);
    try {
      if (editingGoal) {
        await budgetApi.updateSavingsGoal(editingGoal.id, payload);
        addToast({ title: "Savings goal updated", tone: "success" });
      } else {
        await budgetApi.createSavingsGoal(payload);
        addToast({ title: "Savings goal created", tone: "success" });
      }
      setGoalModalOpen(false);
      setEditingGoal(null);
      await loadSavingsGoals();
    } finally {
      setSubmittingGoal(false);
    }
  };

  const handleToggleArchiveGoal = async (goal) => {
    const nextStatus = goal.status === "archived" ? "active" : "archived";
    try {
      await budgetApi.updateSavingsGoal(goal.id, { status: nextStatus });
      addToast({
        title: nextStatus === "archived" ? "Goal archived" : "Goal restored",
        tone: "sage",
      });
      await loadSavingsGoals();
    } catch (err) {
      addToast({
        title: "Could not update goal",
        description: err.message || "Update failed.",
        tone: "error",
      });
    }
  };

  const handleDeleteGoal = async (goal) => {
    try {
      await budgetApi.deleteSavingsGoal(goal.id);
      addToast({
        title: "Savings goal deleted",
        description: "Monthly savings totals have been updated.",
        tone: "sage",
      });
      await Promise.all([loadSavingsGoals(), loadSummary(), loadAnalytics()]);
    } catch (err) {
      addToast({
        title: "Could not delete goal",
        description: err.message || "Delete failed.",
        tone: "error",
      });
      throw err;
    }
  };

  const handleOpenContributions = async (goal) => {
    setContribGoal(goal);
    setLoadingContribs(true);
    try {
      const rows = await budgetApi.listContributions(goal.id);
      setContributions(rows || []);
    } catch (err) {
      addToast({
        title: "Could not load contributions",
        description: err.message || "Fetch failed.",
        tone: "error",
      });
      setContributions([]);
    } finally {
      setLoadingContribs(false);
    }
  };

  const handleAddContribution = async (goalId, payload) => {
    await budgetApi.createContribution(goalId, payload);
    const [updatedGoals, updatedContribs] = await Promise.all([
      loadSavingsGoals(),
      budgetApi.listContributions(goalId),
      loadSummary(),
      loadAnalytics(),
    ]);
    setContributions(updatedContribs || []);
    const refreshedGoal = updatedGoals.find((g) => g.id === goalId);
    if (refreshedGoal) {
      setContribGoal(refreshedGoal);
      if (refreshedGoal.status === "completed") {
        addToast({
          title: "Goal milestone reached!",
          description: `"${refreshedGoal.name}" is now 100% funded.`,
          tone: "success",
          durationMs: 5000,
        });
      } else {
        addToast({ title: "Contribution recorded", tone: "success" });
      }
    }
  };

  const handleDeleteContribution = async (goalId, contributionId) => {
    await budgetApi.deleteContribution(goalId, contributionId);
    const [updatedGoals, updatedContribs] = await Promise.all([
      loadSavingsGoals(),
      budgetApi.listContributions(goalId),
      loadSummary(),
      loadAnalytics(),
    ]);
    setContributions(updatedContribs || []);
    const refreshedGoal = updatedGoals.find((g) => g.id === goalId);
    if (refreshedGoal) {
      setContribGoal(refreshedGoal);
    }
    addToast({ title: "Contribution removed", tone: "sage" });
  };

  const activeCurrency = summary?.currency || preferredCurrency;
  const currencyMeta = getCurrencyConfig(activeCurrency);
  const monthLabel = getMonthLabel(selectedYm.year, selectedYm.month);
  const isCurrentMonth =
    selectedYm.year === currentYm.year && selectedYm.month === currentYm.month;

  return (
    <motion.div {...transition} className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Budget Planner
            </h1>
            <Badge variant="sage">
              {currencyMeta.code} · {currencyMeta.symbol}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
            Calm monthly overview of your income, net expenses, budgets, and savings goals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-md border border-border-soft bg-surface p-1 shadow-card"
            role="group"
            aria-label="Month navigation"
          >
            <Button
              variant="ghost"
              size="sm"
              aria-label="Previous month"
              onClick={() =>
                handleMonthChange(shiftYearMonth(selectedYm.year, selectedYm.month, -1))
              }
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-[136px] px-2 text-center text-sm font-medium text-ink">
              {monthLabel}
            </span>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Next month"
              onClick={() =>
                handleMonthChange(shiftYearMonth(selectedYm.year, selectedYm.month, 1))
              }
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {!isCurrentMonth && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleMonthChange(currentYm)}
            >
              This month
            </Button>
          )}

          <Button variant="secondary" size="sm" onClick={handleOpenCategories}>
            <FolderCog className="h-4 w-4" />
            Categories
          </Button>

          <Button size="sm" onClick={handleOpenCreateTx}>
            <Plus className="h-4 w-4" />
            Add transaction
          </Button>
        </div>
      </div>

      {/* View Switcher */}
      <div
        className="flex flex-wrap items-center gap-2 border-b border-border-soft pb-3"
        role="tablist"
        aria-label="Budget sections"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "overview"}
          onClick={() => setActiveView("overview")}
          className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
            activeView === "overview"
              ? "bg-accent text-white shadow-sm"
              : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
          }`}
        >
          Overview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "transactions"}
          onClick={() => setActiveView("transactions")}
          className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
            activeView === "transactions"
              ? "bg-accent text-white shadow-sm"
              : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
          }`}
        >
          Transactions
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "budgets"}
          onClick={() => setActiveView("budgets")}
          className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
            activeView === "budgets"
              ? "bg-accent text-white shadow-sm"
              : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
          }`}
        >
          Monthly Budgets
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "savings"}
          onClick={() => setActiveView("savings")}
          className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
            activeView === "savings"
              ? "bg-accent text-white shadow-sm"
              : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
          }`}
        >
          Savings Goals
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "analytics"}
          onClick={() => setActiveView("analytics")}
          className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
            activeView === "analytics"
              ? "bg-accent text-white shadow-sm"
              : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
          }`}
        >
          Analytics
        </button>
      </div>

      {activeView === "transactions" ? (
        <TransactionListPanel
          transactions={transactions}
          totalCount={totalTxCount}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          filters={filters}
          onFilterChange={handleFilterChange}
          onClearFilters={handleClearFilters}
          categories={categories}
          loading={loadingTransactions}
          error={transactionsError}
          onRetry={loadTransactions}
          onAddClick={handleOpenCreateTx}
          onManageCategoriesClick={handleOpenCategories}
          onEditClick={handleOpenEditTx}
          onDeleteConfirm={handleDeleteTx}
          monthLabel={monthLabel}
        />
      ) : activeView === "budgets" ? (
        <MonthlyBudgetPanel
          monthlyBudget={monthlyBudget}
          loading={loadingMonthlyBudget}
          error={monthlyBudgetError}
          onRetry={loadMonthlyBudget}
          onOpenEditor={handleOpenBudgetEditor}
          onRemoveAllocation={handleRemoveAllocation}
          monthLabel={monthLabel}
        />
      ) : activeView === "savings" ? (
        <SavingsGoalsPanel
          goals={savingsGoals}
          currency={activeCurrency}
          loading={loadingGoals}
          error={goalsError}
          onRetry={loadSavingsGoals}
          onCreateGoalClick={() => {
            setEditingGoal(null);
            setGoalModalOpen(true);
          }}
          onEditGoalClick={(goal) => {
            setEditingGoal(goal);
            setGoalModalOpen(true);
          }}
          onToggleArchiveGoal={handleToggleArchiveGoal}
          onDeleteGoalConfirm={handleDeleteGoal}
          onOpenContributions={handleOpenContributions}
        />
      ) : activeView === "analytics" ? (
        <Suspense
          fallback={
            <Card>
              <Skeleton className="h-64 w-full" />
            </Card>
          }
        >
          <LazyBudgetAnalyticsCharts
            analytics={analytics}
            summary={summary}
            months={analyticsMonths}
            onChangeMonths={setAnalyticsMonths}
            loading={loadingAnalytics}
            error={analyticsError}
            onRetry={loadAnalytics}
          />
        </Suspense>
      ) : loadingSummary ? (
        <div className="space-y-5" aria-busy="true" aria-label="Loading budget overview">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Card key={i} padding="compact">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-3 h-7 w-28" />
                <Skeleton className="mt-2 h-3 w-full" />
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <Skeleton className="h-5 w-44" />
              <Skeleton className="mt-4 h-24 w-full" />
            </Card>
            <Card>
              <Skeleton className="h-5 w-44" />
              <Skeleton className="mt-4 h-24 w-full" />
            </Card>
          </div>
        </div>
      ) : summaryError ? (
        <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              Could not load budget overview
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">{summaryError}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={loadSummary}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </Card>
      ) : summary ? (
        <div className="space-y-6">
          <FinancialSummaryCards summary={summary} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <BudgetHealthCard
              summary={summary}
              onManageBudgets={() => setActiveView("budgets")}
            />
            <FinancialInsightsCard summary={summary} analytics={analytics} />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <CategorySpendingCard summary={summary} />
            <RecentTransactionsCard
              summary={summary}
              onManageTransactions={() => setActiveView("transactions")}
            />
          </div>
        </div>
      ) : null}

      <TransactionFormModal
        isOpen={txModalOpen}
        onClose={() => !submittingTx && setTxModalOpen(false)}
        onSubmit={handleSubmitTx}
        initialTransaction={editingTx}
        categories={categories}
        expenseTransactions={expenseHistory}
        refundTransactions={refundHistory}
        currency={activeCurrency}
        defaultDate={todayKey}
        submitting={submittingTx}
      />

      <CategoryManagerModal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        categories={categories}
        onCreateCategory={handleCreateCategory}
        onUpdateCategory={handleUpdateCategory}
        onDeleteCategory={handleDeleteCategory}
      />

      <MonthlyBudgetEditorModal
        isOpen={budgetEditorOpen}
        onClose={() => !submittingBudget && setBudgetEditorOpen(false)}
        onSubmit={handleSaveMonthlyBudget}
        monthlyBudget={monthlyBudget}
        categories={categories}
        monthLabel={monthLabel}
        preselectedCategoryId={preselectedBudgetCatId}
        submitting={submittingBudget}
      />

      <SavingsGoalFormModal
        isOpen={goalModalOpen}
        onClose={() => !submittingGoal && setGoalModalOpen(false)}
        onSubmit={handleSubmitGoal}
        initialGoal={editingGoal}
        currency={activeCurrency}
        submitting={submittingGoal}
      />

      <GoalContributionsModal
        isOpen={Boolean(contribGoal)}
        onClose={() => setContribGoal(null)}
        goal={contribGoal}
        contributions={contributions}
        loadingContributions={loadingContribs}
        onAddContribution={handleAddContribution}
        onDeleteContribution={handleDeleteContribution}
        defaultDate={todayKey}
      />
    </motion.div>
  );
}
