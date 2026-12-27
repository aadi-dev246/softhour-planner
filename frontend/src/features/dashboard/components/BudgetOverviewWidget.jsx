import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, EyeOff, RefreshCw, Wallet } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useAuth } from "../../../context/AuthContext";
import { useToast } from "../../../context/ToastContext";
import { budgetApi } from "../../budget/api/budgetApi";
import { usersApi } from "../../settings/usersApi";
import {
  fetchOptInBudgetSummary,
  getBudgetWidgetDisplayModel,
  hideBudgetOverviewWithRollback,
} from "../dashboardHelpers";

export function BudgetOverviewWidget({ dateKey }) {
  const { user, setPreferencesOnUser } = useAuth();
  const { addToast } = useToast();

  const showBudget = Boolean(user?.preferences?.show_budget_on_dashboard);
  const [budgetSummary, setBudgetSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hiding, setHiding] = useState(false);

  const loadBudget = useCallback(async () => {
    if (!showBudget) {
      setBudgetSummary(null);
      setError("");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const result = await fetchOptInBudgetSummary({
        showBudgetOnDashboard: true,
        dateKey,
        getBudgetSummary: budgetApi.getSummary,
      });
      setBudgetSummary(result.data);
    } catch (err) {
      setError(err.message || "Unable to load monthly budget summary.");
    } finally {
      setLoading(false);
    }
  }, [showBudget, dateKey]);

  useEffect(() => {
    if (!showBudget) {
      setBudgetSummary(null);
      setError("");
      setLoading(false);
      return;
    }
    loadBudget();
  }, [showBudget, loadBudget]);

  const handleHide = async () => {
    if (hiding) return;
    setHiding(true);
    try {
      const result = await hideBudgetOverviewWithRollback({
        currentPreferences: user?.preferences,
        applyPreferences: setPreferencesOnUser,
        clearBudgetState: () => {
          setBudgetSummary(null);
          setError("");
        },
        updatePreferencesApi: usersApi.updatePreferences,
      });
      if (!result.ok) {
        addToast({
          title: "Could not hide budget overview",
          description: result.error?.message || "Preference update failed.",
          tone: "error",
        });
      } else {
        addToast({
          title: "Budget overview hidden",
          description: "You can re-enable it anytime in Settings.",
          tone: "sage",
        });
      }
    } finally {
      setHiding(false);
    }
  };

  if (!showBudget) {
    return (
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-accent" strokeWidth={1.75} />
            <h2 className="font-display text-lg font-semibold text-ink">
              Budget Planner
            </h2>
          </div>
          <Badge variant="neutral">Private</Badge>
        </div>
        <p className="text-xs leading-relaxed text-ink-secondary">
          Keep your financial details private by default, or enable a high-level monthly
          summary on your Home Dashboard in{" "}
          <Link to="/settings" className="font-medium text-accent hover:underline">
            Settings
          </Link>
          .
        </p>
        <Link
          to="/budget"
          className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
        >
          <span>Open Budget Planner</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Card>
    );
  }

  const model = getBudgetWidgetDisplayModel(budgetSummary);

  return (
    <Card className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-accent" strokeWidth={1.75} />
          <h2 className="font-display text-lg font-semibold text-ink">
            Budget Snapshot
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={hiding}
          aria-label="Hide budget overview from dashboard"
          onClick={handleHide}
        >
          <EyeOff className="h-3.5 w-3.5" />
          <span>Hide</span>
        </Button>
      </div>

      {loading && !budgetSummary ? (
        <div className="space-y-2.5" aria-busy="true" aria-label="Loading budget snapshot">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="space-y-2 rounded-md border border-danger/25 bg-danger/10 p-3"
        >
          <p className="text-xs text-danger">{error}</p>
          <Button variant="secondary" size="sm" onClick={loadBudget}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      ) : model && !model.hasActivity ? (
        <p className="rounded-md bg-surface-muted/50 px-3 py-3 text-xs text-ink-secondary">
          No income, expenses, or budgets recorded for this month yet.
        </p>
      ) : model ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-md bg-surface-muted/45 p-2.5">
              <p className="text-[11px] text-ink-muted">Income</p>
              <p className="mt-0.5 text-sm font-semibold text-success">
                {model.incomeDisplay}
              </p>
            </div>
            <div className="rounded-md bg-surface-muted/45 p-2.5">
              <p className="text-[11px] text-ink-muted">
                {model.netExpenseCredit ? "Net Credit" : "Net Expenses"}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-ink">
                {model.expensesDisplay}
              </p>
            </div>
            <div className="rounded-md bg-surface-muted/45 p-2.5">
              <p className="text-[11px] text-ink-muted">Savings</p>
              <p className="mt-0.5 text-sm font-semibold text-water">
                {model.savingsDisplay}
              </p>
            </div>
            <div className="rounded-md bg-surface-muted/45 p-2.5">
              <p className="text-[11px] text-ink-muted">Available</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">
                {model.availableDisplay}
              </p>
            </div>
          </div>

          {model.hasConfiguredLimit && model.utilizationPercent !== null && (
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-ink-secondary">
                <span>Monthly budget used</span>
                <span className="font-medium text-ink">
                  {model.utilizationPercent}%
                </span>
              </div>
              <ProgressBar
                value={model.utilizationBarValue}
                max={100}
                height="sm"
                tone={model.isOverBudget ? "danger" : "accent"}
                ariaLabel="Dashboard monthly budget utilization"
              />
            </div>
          )}
        </div>
      ) : null}

      <Link
        to="/budget"
        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
      >
        <span>Open Budget Planner</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </Card>
  );
}
