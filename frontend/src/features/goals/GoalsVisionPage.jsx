import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Archive, ChevronLeft, ChevronRight, Plus, Search, Sparkles, Target } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Skeleton } from "../../components/ui/Skeleton";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { getPageTransition } from "../../lib/motion";
import { GoalCard } from "./GoalCard";
import { GoalDetailDrawer } from "./GoalDetailDrawer";
import { GoalFormModal } from "./GoalFormModal";
import { GoalsOverview } from "./GoalsOverview";
import { VisionBoard } from "./VisionBoard";
import { VisionBoardFormModal } from "./VisionBoardFormModal";
import { goalsApi } from "./goalsApi";
import { GOAL_HORIZONS, GOAL_SORTS } from "./goalsHelpers";

const PAGE_SIZE = 9;

export function GoalsVisionPage() {
  const { reducedMotion } = useTheme();
  const { addToast, notifyGardenAward } = useToast();
  const transition = getPageTransition(reducedMotion);

  const [activeTab, setActiveTab] = useState("goals");

  // Summary
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  // Goals listing & filters
  const [goals, setGoals] = useState([]);
  const [goalsTotal, setGoalsTotal] = useState(0);
  const [goalsTotalPages, setGoalsTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [goalsLoading, setGoalsLoading] = useState(true);
  const [goalsError, setGoalsError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [horizonFilter, setHorizonFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sort, setSort] = useState("updated_desc");
  const [archivedView, setArchivedView] = useState(false);

  // All user goals (for Vision Board linking)
  const [allGoalsForSelect, setAllGoalsForSelect] = useState([]);

  // Goal Form Modal
  const [goalFormOpen, setGoalFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const action = searchParams.get("action");
    const tab = searchParams.get("tab");
    if (!action && !tab) return;
    const next = new URLSearchParams(searchParams);
    let changed = false;
    if (action === "create") {
      setActiveTab("goals");
      setEditingGoal(null);
      setGoalFormOpen(true);
      next.delete("action");
      changed = true;
    }
    if (tab === "goals" || tab === "vision") {
      setActiveTab(tab);
      next.delete("tab");
      changed = true;
    }
    if (changed) {
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Goal Detail Drawer
  const [detailGoalId, setDetailGoalId] = useState(null);
  const [detailGoal, setDetailGoal] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyGoalId, setBusyGoalId] = useState(null);
  const [milestoneBusy, setMilestoneBusy] = useState(false);

  // Vision Board
  const [visionItems, setVisionItems] = useState([]);
  const [visionLoading, setVisionLoading] = useState(true);
  const [visionError, setVisionError] = useState("");
  const [visionBusy, setVisionBusy] = useState(false);
  const [vbGoalFilter, setVbGoalFilter] = useState("");
  const [vbThemeFilter, setVbThemeFilter] = useState("");
  const [vbSort, setVbSort] = useState("position_asc");
  const [visionFormOpen, setVisionFormOpen] = useState(false);
  const [editingVisionItem, setEditingVisionItem] = useState(null);
  const [savingVision, setSavingVision] = useState(false);

  // Confirmations
  const [completingGoal, setCompletingGoal] = useState(null);
  const [deletingGoal, setDeletingGoal] = useState(null);
  const [deletingMilestone, setDeletingMilestone] = useState(null);
  const [deletingVisionItem, setDeletingVisionItem] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Stale-request guards
  const goalsRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);
  const visionRequestIdRef = useRef(0);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const data = await goalsApi.getSummary();
      setSummary(data);
    } catch {
      // Summary error is non-blocking; list error surfaces primary retry
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadAllGoalsForSelect = useCallback(async () => {
    try {
      const res = await goalsApi.listGoals({ includeArchived: true, pageSize: 100 });
      setAllGoalsForSelect(res?.items || []);
    } catch {
      // Non-blocking
    }
  }, []);

  const loadGoals = useCallback(async () => {
    const reqId = ++goalsRequestIdRef.current;
    setGoalsLoading(true);
    setGoalsError("");
    try {
      const res = await goalsApi.listGoals({
        status: statusFilter || undefined,
        horizon: horizonFilter || undefined,
        category: categoryFilter.trim() || undefined,
        q: search.trim() || undefined,
        archivedOnly: archivedView,
        sort,
        page,
        pageSize: PAGE_SIZE,
      });
      if (reqId !== goalsRequestIdRef.current) return;
      setGoals(res?.items || []);
      setGoalsTotal(res?.total ?? 0);
      setGoalsTotalPages(res?.total_pages ?? 1);
    } catch (err) {
      if (reqId !== goalsRequestIdRef.current) return;
      setGoalsError(err.message || "Unable to load goals.");
    } finally {
      if (reqId === goalsRequestIdRef.current) {
        setGoalsLoading(false);
      }
    }
  }, [statusFilter, horizonFilter, categoryFilter, search, archivedView, sort, page]);

  const loadGoalDetail = useCallback(async (goalId) => {
    if (!goalId) return;
    const reqId = ++detailRequestIdRef.current;
    setDetailLoading(true);
    try {
      const data = await goalsApi.getGoal(goalId);
      if (reqId !== detailRequestIdRef.current) return;
      setDetailGoal(data);
    } catch (err) {
      if (reqId !== detailRequestIdRef.current) return;
      addToast({ title: err.message || "Unable to load goal details.", tone: "danger" });
      setDetailGoalId(null);
      setDetailGoal(null);
    } finally {
      if (reqId === detailRequestIdRef.current) {
        setDetailLoading(false);
      }
    }
  }, [addToast]);

  const loadVisionBoard = useCallback(async () => {
    const reqId = ++visionRequestIdRef.current;
    setVisionLoading(true);
    setVisionError("");
    try {
      const res = await goalsApi.listVisionBoard({
        goalId: vbGoalFilter || undefined,
        themeGroup: vbThemeFilter.trim() || undefined,
        sort: vbSort,
      });
      if (reqId !== visionRequestIdRef.current) return;
      setVisionItems(res?.items || []);
    } catch (err) {
      if (reqId !== visionRequestIdRef.current) return;
      setVisionError(err.message || "Unable to load vision board.");
    } finally {
      if (reqId === visionRequestIdRef.current) {
        setVisionLoading(false);
      }
    }
  }, [vbGoalFilter, vbThemeFilter, vbSort]);

  useEffect(() => {
    loadSummary();
    loadAllGoalsForSelect();
  }, [loadSummary, loadAllGoalsForSelect]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  useEffect(() => {
    loadVisionBoard();
  }, [loadVisionBoard]);

  const refreshAllGoalViews = useCallback(
    async (refreshDetailId = detailGoalId) => {
      await Promise.all([
        loadGoals(),
        loadSummary(),
        loadAllGoalsForSelect(),
        refreshDetailId ? loadGoalDetail(refreshDetailId) : Promise.resolve(),
      ]);
    },
    [detailGoalId, loadGoals, loadSummary, loadAllGoalsForSelect, loadGoalDetail]
  );

  const handleOpenDetail = (goal) => {
    setDetailGoalId(goal.id);
    setDetailGoal(null);
    loadGoalDetail(goal.id);
  };

  const handleSaveGoal = async (payload) => {
    setSavingGoal(true);
    try {
      if (editingGoal) {
        const updated = await goalsApi.updateGoal(editingGoal.id, payload);
        notifyGardenAward(updated.garden_award);
        addToast({ title: "Goal updated", tone: "sage" });
      } else {
        const created = await goalsApi.createGoal(payload);
        notifyGardenAward(created.garden_award);
        addToast({ title: "Goal created", tone: "sage" });
      }
      setGoalFormOpen(false);
      setEditingGoal(null);
      await refreshAllGoalViews();
    } finally {
      setSavingGoal(false);
    }
  };

  const handleConfirmCompleteGoal = async () => {
    if (!completingGoal || confirmBusy) return;
    setConfirmBusy(true);
    setBusyGoalId(completingGoal.id);
    try {
      const updated = await goalsApi.completeGoal(completingGoal.id);
      notifyGardenAward(updated.garden_award);
      addToast({ title: `"${completingGoal.title}" completed`, tone: "sage" });
      setCompletingGoal(null);
      await refreshAllGoalViews();
    } catch (err) {
      addToast({ title: err.message || "Unable to complete goal.", tone: "danger" });
    } finally {
      setConfirmBusy(false);
      setBusyGoalId(null);
    }
  };

  const handleReopenGoal = async (goal) => {
    if (busyGoalId === goal.id) return;
    setBusyGoalId(goal.id);
    try {
      await goalsApi.reopenGoal(goal.id);
      addToast({ title: `"${goal.title}" reopened`, tone: "sage" });
      await refreshAllGoalViews();
    } catch (err) {
      addToast({ title: err.message || "Unable to reopen goal.", tone: "danger" });
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleArchiveToggle = async (goal) => {
    if (busyGoalId === goal.id) return;
    setBusyGoalId(goal.id);
    try {
      if (goal.is_archived) {
        await goalsApi.restoreGoal(goal.id);
        addToast({ title: `"${goal.title}" restored`, tone: "sage" });
      } else {
        await goalsApi.archiveGoal(goal.id);
        addToast({ title: `"${goal.title}" archived`, tone: "sage" });
      }
      await refreshAllGoalViews();
    } catch (err) {
      addToast({ title: err.message || "Unable to update archive state.", tone: "danger" });
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleConfirmDeleteGoal = async () => {
    if (!deletingGoal || confirmBusy) return;
    const deletedId = deletingGoal.id;
    setConfirmBusy(true);
    setBusyGoalId(deletedId);
    try {
      await goalsApi.deleteGoal(deletedId);
      addToast({ title: "Goal deleted", tone: "sage" });
      setDeletingGoal(null);
      if (detailGoalId === deletedId) {
        setDetailGoalId(null);
        setDetailGoal(null);
      }
      await Promise.all([refreshAllGoalViews(null), loadVisionBoard()]);
    } catch (err) {
      addToast({ title: err.message || "Unable to delete goal.", tone: "danger" });
    } finally {
      setConfirmBusy(false);
      setBusyGoalId(null);
    }
  };

  // Milestones
  const handleCreateMilestone = async (payload) => {
    if (!detailGoalId) return;
    setMilestoneBusy(true);
    try {
      await goalsApi.createMilestone(detailGoalId, payload);
      await refreshAllGoalViews(detailGoalId);
    } finally {
      setMilestoneBusy(false);
    }
  };

  const handleUpdateMilestone = async (milestoneId, payload) => {
    if (!detailGoalId) return;
    setMilestoneBusy(true);
    try {
      await goalsApi.updateMilestone(detailGoalId, milestoneId, payload);
      await refreshAllGoalViews(detailGoalId);
    } catch (err) {
      addToast({ title: err.message || "Unable to update milestone.", tone: "danger" });
      throw err;
    } finally {
      setMilestoneBusy(false);
    }
  };

  const handleReorderMilestones = async (milestoneIds) => {
    if (!detailGoalId) return;
    setMilestoneBusy(true);
    try {
      await goalsApi.reorderMilestones(detailGoalId, milestoneIds);
      await refreshAllGoalViews(detailGoalId);
    } catch (err) {
      addToast({ title: err.message || "Unable to reorder milestones.", tone: "danger" });
    } finally {
      setMilestoneBusy(false);
    }
  };

  const handleConfirmDeleteMilestone = async () => {
    if (!deletingMilestone || !detailGoalId || confirmBusy) return;
    setConfirmBusy(true);
    setMilestoneBusy(true);
    try {
      await goalsApi.deleteMilestone(detailGoalId, deletingMilestone.id);
      setDeletingMilestone(null);
      await refreshAllGoalViews(detailGoalId);
    } catch (err) {
      addToast({ title: err.message || "Unable to delete milestone.", tone: "danger" });
    } finally {
      setConfirmBusy(false);
      setMilestoneBusy(false);
    }
  };

  // Vision Board
  const handleSaveVisionItem = async (payload) => {
    setSavingVision(true);
    try {
      if (editingVisionItem) {
        await goalsApi.updateVisionItem(editingVisionItem.id, payload);
        addToast({ title: "Vision card updated", tone: "sage" });
      } else {
        await goalsApi.createVisionItem(payload);
        addToast({ title: "Vision card added", tone: "sage" });
      }
      setVisionFormOpen(false);
      setEditingVisionItem(null);
      await Promise.all([loadVisionBoard(), loadSummary()]);
    } finally {
      setSavingVision(false);
    }
  };

  const handleReorderVision = async (itemIds) => {
    setVisionBusy(true);
    try {
      const updated = await goalsApi.reorderVisionItems(itemIds);
      setVisionItems(updated);
    } catch (err) {
      addToast({ title: err.message || "Unable to reorder vision board.", tone: "danger" });
    } finally {
      setVisionBusy(false);
    }
  };

  const handleConfirmDeleteVision = async () => {
    if (!deletingVisionItem || confirmBusy) return;
    setConfirmBusy(true);
    setVisionBusy(true);
    try {
      await goalsApi.deleteVisionItem(deletingVisionItem.id);
      addToast({ title: "Vision card removed", tone: "sage" });
      setDeletingVisionItem(null);
      await Promise.all([loadVisionBoard(), loadSummary()]);
    } catch (err) {
      addToast({ title: err.message || "Unable to delete vision card.", tone: "danger" });
    } finally {
      setConfirmBusy(false);
      setVisionBusy(false);
    }
  };

  return (
    <motion.div {...transition} className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink sm:text-[28px]">
            Goals &amp; Vision Board
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Shape long-term intentions with calm milestones and visual anchors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Goals and Vision Board sections"
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                setActiveTab((prev) => (prev === "goals" ? "vision" : "goals"));
              }
            }}
            className="inline-flex rounded-md border border-border-soft bg-surface p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "goals"}
              onClick={() => setActiveTab("goals")}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "goals"
                  ? "bg-accent text-white"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span>Goals</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "vision"}
              onClick={() => setActiveTab("vision")}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "vision"
                  ? "bg-accent text-white"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Vision Board</span>
            </button>
          </div>

          {activeTab === "goals" ? (
            <Button
              type="button"
              onClick={() => {
                setEditingGoal(null);
                setGoalFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              <span>New Goal</span>
            </Button>
          ) : null}
        </div>
      </div>

      <GoalsOverview summary={summary} loading={summaryLoading} />

      {activeTab === "goals" ? (
        <div className="space-y-4">
          <Card padding="compact" className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-9 h-4 w-4 text-ink-muted" />
                <Input
                  id="goals-search"
                  label="Search"
                  placeholder="Search goals..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="pl-9"
                />
              </div>

              <Select
                id="goals-status-filter"
                label="Status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </Select>

              <Select
                id="goals-horizon-filter"
                label="Horizon"
                value={horizonFilter}
                onChange={(e) => {
                  setHorizonFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All horizons</option>
                {GOAL_HORIZONS.map((h) => (
                  <option key={h.value} value={h.value}>
                    {h.label}
                  </option>
                ))}
              </Select>

              <Input
                id="goals-category-filter"
                label="Category"
                placeholder="e.g., Health"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
              />

              <Select
                id="goals-sort"
                label="Sort"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                {GOAL_SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={!archivedView ? "primary" : "secondary"}
                  onClick={() => {
                    setArchivedView(false);
                    setPage(1);
                  }}
                >
                  Active Shelf
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={archivedView ? "primary" : "secondary"}
                  onClick={() => {
                    setArchivedView(true);
                    setPage(1);
                  }}
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>Archived</span>
                </Button>
              </div>
              <p className="text-xs text-ink-muted">
                {goalsTotal} {goalsTotal === 1 ? "goal" : "goals"}
              </p>
            </div>
          </Card>

          {goalsError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
            >
              <span>{goalsError}</span>
              <Button type="button" size="sm" variant="secondary" onClick={loadGoals}>
                Retry
              </Button>
            </div>
          )}

          {goalsLoading && goals.length === 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-52 w-full" />
              ))}
            </div>
          ) : goals.length === 0 ? (
            <EmptyState
              icon={Target}
              title={archivedView ? "No archived goals" : "No goals match this view"}
              description={
                archivedView
                  ? "Archived goals stay tucked away here with their active or completed status preserved."
                  : "Create your first goal to track milestones, link tasks and habits, and grow your garden."
              }
              action={
                archivedView ? undefined : (
                  <Button
                    type="button"
                    onClick={() => {
                      setEditingGoal(null);
                      setGoalFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create First Goal</span>
                  </Button>
                )
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {goals.map((goal) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    busy={busyGoalId === goal.id}
                    onOpenDetail={handleOpenDetail}
                    onEdit={(g) => {
                      setEditingGoal(g);
                      setGoalFormOpen(true);
                    }}
                    onRequestComplete={(g) => setCompletingGoal(g)}
                    onRequestReopen={handleReopenGoal}
                    onArchiveToggle={handleArchiveToggle}
                    onRequestDelete={(g) => setDeletingGoal(g)}
                  />
                ))}
              </div>

              {goalsTotalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Previous</span>
                  </Button>
                  <span className="text-xs text-ink-muted">
                    Page {page} of {goalsTotalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={page >= goalsTotalPages}
                    onClick={() => setPage((p) => Math.min(goalsTotalPages, p + 1))}
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <VisionBoard
          items={visionItems}
          goals={allGoalsForSelect}
          loading={visionLoading}
          error={visionError}
          busy={visionBusy}
          goalFilter={vbGoalFilter}
          themeFilter={vbThemeFilter}
          sort={vbSort}
          onGoalFilterChange={setVbGoalFilter}
          onThemeFilterChange={setVbThemeFilter}
          onSortChange={setVbSort}
          onRetry={loadVisionBoard}
          onOpenCreate={() => {
            setEditingVisionItem(null);
            setVisionFormOpen(true);
          }}
          onEdit={(item) => {
            setEditingVisionItem(item);
            setVisionFormOpen(true);
          }}
          onRequestDelete={(item) => setDeletingVisionItem(item)}
          onReorder={handleReorderVision}
        />
      )}

      <GoalFormModal
        isOpen={goalFormOpen}
        onClose={() => {
          setGoalFormOpen(false);
          setEditingGoal(null);
        }}
        onSubmit={handleSaveGoal}
        initialGoal={editingGoal}
        submitting={savingGoal}
      />

      <GoalDetailDrawer
        goal={detailGoal}
        isOpen={Boolean(detailGoalId)}
        loading={detailLoading}
        busy={busyGoalId === detailGoalId || milestoneBusy}
        onClose={() => {
          setDetailGoalId(null);
          setDetailGoal(null);
        }}
        onEdit={(g) => {
          setEditingGoal(g);
          setGoalFormOpen(true);
        }}
        onRequestComplete={(g) => setCompletingGoal(g)}
        onRequestReopen={handleReopenGoal}
        onArchiveToggle={handleArchiveToggle}
        onRequestDelete={(g) => setDeletingGoal(g)}
        onCreateMilestone={handleCreateMilestone}
        onUpdateMilestone={handleUpdateMilestone}
        onReorderMilestones={handleReorderMilestones}
        onRequestDeleteMilestone={(ms) => setDeletingMilestone(ms)}
      />

      <VisionBoardFormModal
        isOpen={visionFormOpen}
        onClose={() => {
          setVisionFormOpen(false);
          setEditingVisionItem(null);
        }}
        onSubmit={handleSaveVisionItem}
        initialItem={editingVisionItem}
        goals={allGoalsForSelect}
        submitting={savingVision}
      />

      <ConfirmDialog
        isOpen={Boolean(completingGoal)}
        onClose={() => setCompletingGoal(null)}
        onConfirm={handleConfirmCompleteGoal}
        title="Complete Goal"
        message={`Mark "${completingGoal?.title}" as completed? Your first completion of a goal awards +30 Garden Points.`}
        confirmLabel="Mark Completed"
        confirmVariant="primary"
        loading={confirmBusy}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingGoal)}
        onClose={() => setDeletingGoal(null)}
        onConfirm={handleConfirmDeleteGoal}
        title="Delete Goal"
        message={`Permanently delete "${deletingGoal?.title}" and its milestones? Linked tasks, habits, and vision board cards will be preserved without a goal link.`}
        confirmLabel="Delete Goal"
        loading={confirmBusy}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingMilestone)}
        onClose={() => setDeletingMilestone(null)}
        onConfirm={handleConfirmDeleteMilestone}
        title="Delete Milestone"
        message={`Delete milestone "${deletingMilestone?.title}"? Goal progress will be recalculated.`}
        confirmLabel="Delete Milestone"
        loading={confirmBusy}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingVisionItem)}
        onClose={() => setDeletingVisionItem(null)}
        onConfirm={handleConfirmDeleteVision}
        title="Remove Vision Card"
        message={`Remove "${deletingVisionItem?.title}" from your Vision Board?`}
        confirmLabel="Remove Card"
        loading={confirmBusy}
      />
    </motion.div>
  );
}
