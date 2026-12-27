import { ArrowRight, Receipt } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PAYMENT_METHOD_LABELS, getTransactionBadgeMeta } from "../utils/budgetHelpers";
import { formatMoneyDisplay } from "../utils/currency";

export function RecentTransactionsCard({ summary, onManageTransactions }) {
  const items = summary.recent_transactions || [];

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="No transactions this month"
        description="Income, expenses, and refunds logged for this month will appear here."
        action={
          onManageTransactions && (
            <Button variant="secondary" size="sm" onClick={onManageTransactions}>
              Open transaction manager
            </Button>
          )
        }
      />
    );
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Recent Transactions
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Latest 5 entries recorded in this month
          </p>
        </div>
        {onManageTransactions && (
          <Button variant="ghost" size="sm" onClick={onManageTransactions}>
            Manage transactions
            <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>

      <ul className="mt-4 divide-y divide-border-soft">
        {items.map((tx) => {
          const meta = getTransactionBadgeMeta(tx.type);
          const formatted = formatMoneyDisplay(tx.amount, tx.currency);
          const paymentLabel =
            PAYMENT_METHOD_LABELS[tx.payment_method] || tx.payment_method;

          return (
            <li
              key={tx.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: tx.category_color || "#6D8B74" }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium text-ink">
                      {tx.description || tx.category_name}
                    </p>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {tx.category_name} · {tx.transaction_date} · {paymentLabel}
                  </p>
                </div>
              </div>

              <span
                className={`text-sm font-semibold tabular-nums ${
                  tx.type === "income"
                    ? "text-success"
                    : tx.type === "refund"
                      ? "text-water"
                      : "text-ink"
                }`}
              >
                {meta.prefix}
                {formatted}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
