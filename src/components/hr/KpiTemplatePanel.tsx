import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BulletTextarea } from "@/components/hr/BulletTextarea";
import { bulletsForEditing, cleanBullets } from "@/lib/hr/bulletText";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Plus,
  Trash2,
  Loader2,
  Target,
  Pencil,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  fetchAllKpiTemplates,
  upsertKpiTemplate,
  deleteKpiTemplate,
  type KpiTemplate,
  type KpiDefinition,
} from "@/lib/hr/hr-performance-api";

export function KpiTemplatesPanel() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<KpiTemplate | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  // Which templates are open. With a long list everything starts folded so
  // the page stays short; a short list starts open.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<"all" | "draft" | "complete">("all");

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ["kpi-templates"],
    queryFn: fetchAllKpiTemplates,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteKpiTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kpi-templates"] });
      toast.success("Template removed.");
    },
  });

  const upsertMutation = useMutation({
    mutationFn: upsertKpiTemplate,
    onSuccess: (_saved, vars) => {
      queryClient.invalidateQueries({ queryKey: ["kpi-templates"] });
      setEditing(null);
      setCreatingNew(false);
      toast.success(
        vars.saveAsDraft
          ? "Draft saved. You can continue it later from this list."
          : "KPI template saved.",
      );
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to save template"),
  });

  const needle = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      templates.filter(
        (t) =>
          (show === "all" ||
            (show === "draft" ? t.status === "draft" : t.status !== "draft")) &&
          (!needle ||
            t.jobTitle.toLowerCase().includes(needle) ||
            t.kpis.some((k) => (k.title ?? "").toLowerCase().includes(needle))),
      ),
    [templates, show, needle],
  );
  const isOpenFn = (id: string) => open[id] ?? templates.length <= 3;
  const toggle = (id: string) =>
    setOpen((o) => ({ ...o, [id]: !isOpenFn(id) }));
  const setAll = (value: boolean) =>
    setOpen(Object.fromEntries(visible.map((t) => [t._id, value])));

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-muted-foreground">
          One KPI set per job title. Weights must sum to 100% to save a
          template; until then you can save it as a draft and finish it later.
          Drafts are not used by review cycles. New review cycles snapshot these
          onto each employee's review — later edits here don't change reviews
          already created.
        </p>
        <Button variant="outline" onClick={() => setCreatingNew(true)}>
          <Plus className="h-3.5 w-3.5 mr-2" /> New Template
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-10 gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm">Loading templates…</span>
        </div>
      ) : templates.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            No KPI templates configured yet. Create one per job title before
            launching a review cycle.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search job titles or KPIs"
                className="h-9 pl-8"
              />
            </div>
            <div className="flex rounded-md border p-0.5 text-xs">
              {(
                [
                  ["all", "All"],
                  ["complete", "Complete"],
                  ["draft", "Drafts"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => setShow(k)}
                  className={`rounded px-2.5 py-1.5 font-medium ${
                    show === k
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              {visible.length} of {templates.length} template
              {templates.length === 1 ? "" : "s"}
            </span>
            <div className="ml-auto flex gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setAll(true)}
                disabled={!visible.length}
              >
                <ChevronsUpDown className="mr-1.5 h-3.5 w-3.5" /> Expand all
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setAll(false)}
                disabled={!visible.length}
              >
                <ChevronsDownUp className="mr-1.5 h-3.5 w-3.5" /> Collapse all
              </Button>
            </div>
          </div>

          {!visible.length && (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No templates match your search.
              </CardContent>
            </Card>
          )}

          {visible.map((t) => {
            const totalWeight = t.kpis.reduce((s, k) => s + k.weight, 0);
            const isDraft = t.status === "draft";
            const isOpen = isOpenFn(t._id);
            return (
              <Card key={t._id}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggle(t._id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <Target className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <h3 className="truncate font-semibold">{t.jobTitle}</h3>
                      {isDraft && (
                        <Badge
                          variant="outline"
                          className="bg-muted text-muted-foreground"
                        >
                          Draft
                        </Badge>
                      )}
                      <Badge
                        variant="outline"
                        className={
                          Math.abs(totalWeight - 1) < 0.01
                            ? "bg-success/10 text-success border-success/20"
                            : "bg-warning/10 text-warning border-warning/20"
                        }
                      >
                        {(totalWeight * 100).toFixed(0)}% total
                      </Badge>
                      <span className="hidden whitespace-nowrap text-xs text-muted-foreground sm:inline">
                        {t.kpis.length} KPI{t.kpis.length === 1 ? "" : "s"}
                      </span>
                    </button>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditing(t)}
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />{" "}
                        {isDraft ? "Continue" : "Edit"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${t.jobTitle}`}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete the "${t.jobTitle}" KPI template? Reviews already created are not affected.`,
                            )
                          )
                            deleteMutation.mutate(t._id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>

                  {!isOpen ? (
                    // Folded: enough to recognise the template at a glance.
                    <p className="mt-2 truncate pl-6 text-xs text-muted-foreground">
                      {t.kpis.length
                        ? t.kpis
                            .map(
                              (k) =>
                                `${k.title || "Untitled KPI"} ${(k.weight * 100).toFixed(0)}%`,
                            )
                            .join(" · ")
                        : "No KPIs yet"}
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                      {t.kpis.map((k) => (
                        <div
                          key={k.key}
                          className="rounded-md border p-3 text-xs"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <span className="text-sm font-medium">
                              {k.title || "Untitled KPI"}
                            </span>
                            <span className="shrink-0 text-muted-foreground">
                              {(k.weight * 100).toFixed(0)}%
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-line text-muted-foreground">
                            {k.performanceStandard}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </>
      )}

      {(editing || creatingNew) && (
        <KpiTemplateEditorDialog
          template={editing}
          onClose={() => {
            setEditing(null);
            setCreatingNew(false);
          }}
          onSave={(dto) => upsertMutation.mutate(dto)}
          saving={upsertMutation.isPending}
        />
      )}
    </div>
  );
}

function KpiTemplateEditorDialog({
  template,
  onClose,
  onSave,
  saving,
}: {
  template: KpiTemplate | null;
  onClose: () => void;
  onSave: (dto: {
    jobTitle: string;
    kpis: KpiDefinition[];
    saveAsDraft?: boolean;
    templateId?: string;
  }) => void;
  saving: boolean;
}) {
  const isDraft = template?.status === "draft";
  // a published template can't go back to being a draft (review cycles may rely on it)
  const canSaveDraft = !template || isDraft;
  const [jobTitle, setJobTitle] = useState(template?.jobTitle ?? "");
  const [kpis, setKpis] = useState<KpiDefinition[]>(
    (template?.kpis ?? []).map((k) => ({
      ...k,
      performanceStandard: bulletsForEditing(k.performanceStandard),
    })),
  );

  const addKpi = () =>
    setKpis((prev) => [
      ...prev,
      {
        key: `kpi_${Date.now()}`,
        title: "",
        performanceStandard: "",
        weight: 0,
      },
    ]);

  const updateKpi = (key: string, patch: Partial<KpiDefinition>) =>
    setKpis((prev) =>
      prev.map((k) => (k.key === key ? { ...k, ...patch } : k)),
    );

  const removeKpi = (key: string) =>
    setKpis((prev) => prev.filter((k) => k.key !== key));

  const totalWeight = kpis.reduce((s, k) => s + (k.weight || 0), 0);
  const weightValid = Math.abs(totalWeight - 1) < 0.01;

  const cleanedKpis = () =>
    kpis.map((k) => ({
      ...k,
      title: k.title.trim(),
      performanceStandard: cleanBullets(k.performanceStandard),
    }));
  const complete = cleanedKpis().every((k) => k.title && k.performanceStandard);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isDraft
              ? "Continue KPI Template Draft"
              : template
                ? "Edit KPI Template"
                : "New KPI Template"}
          </DialogTitle>
          <DialogDescription>
            Define the KPIs for this job title. Weights are entered as
            percentages and must sum to 100% to save the template.
            {canSaveDraft &&
              " Not ready yet? Save it as a draft and come back to it later."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label>Job title</Label>
            <Input
              placeholder="e.g. Packhouse Manager"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              disabled={!!template && !isDraft}
            />
            {template && !isDraft && (
              <p className="text-xs text-muted-foreground">
                Job title can't be changed after creation — delete and recreate
                if needed.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t">
            <Label>
              KPIs{" "}
              <span className={weightValid ? "text-success" : "text-warning"}>
                ({(totalWeight * 100).toFixed(0)}% of 100%)
              </span>
            </Label>
            <Button size="sm" variant="outline" onClick={addKpi}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Add KPI
            </Button>
          </div>

          {kpis.map((k) => (
            <div
              key={k.key}
              className="border rounded-lg p-3 space-y-2 bg-muted/20"
            >
              <div className="flex items-center gap-2">
                <Input
                  placeholder="KPI title"
                  value={k.title}
                  onChange={(e) => updateKpi(k.key, { title: e.target.value })}
                  className="flex-1"
                />
                <Input
                  type="number"
                  placeholder="Weight %"
                  className="w-28"
                  value={k.weight ? Math.round(k.weight * 100) : ""}
                  onChange={(e) =>
                    updateKpi(k.key, {
                      weight: (parseFloat(e.target.value) || 0) / 100,
                    })
                  }
                />
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => removeKpi(k.key)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
              <BulletTextarea
                placeholder="Performance standard — what's expected for this KPI (one bullet point per line)"
                value={k.performanceStandard}
                onChange={(v) => updateKpi(k.key, { performanceStandard: v })}
              />
            </div>
          ))}

          {kpis.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">
              No KPIs added yet.
            </p>
          )}

          {kpis.length > 0 && !complete && (
            <p className="text-xs text-muted-foreground">
              Every KPI needs a title and a performance standard before the
              template can be saved.{" "}
              {canSaveDraft && "A draft can be saved as it is."}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {canSaveDraft && (
            <Button
              variant="secondary"
              disabled={!jobTitle.trim() || saving}
              onClick={() =>
                onSave({
                  jobTitle: jobTitle.trim(),
                  kpis: cleanedKpis(),
                  saveAsDraft: true,
                  templateId: isDraft ? template?._id : undefined,
                })
              }
            >
              Save Draft
            </Button>
          )}
          <Button
            disabled={
              !jobTitle.trim() ||
              kpis.length === 0 ||
              !weightValid ||
              !complete ||
              saving
            }
            onClick={() =>
              onSave({
                jobTitle: jobTitle.trim(),
                kpis: cleanedKpis(),
                templateId: isDraft ? template?._id : undefined,
              })
            }
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Save Template"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
