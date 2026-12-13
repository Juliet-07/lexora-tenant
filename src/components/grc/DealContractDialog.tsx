import { useEffect, useMemo, useRef, useState } from "react";
import { displayGroup, OTHER_FIELDS_GROUP } from "@/lib/crm/merge-fields";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  MessageSquare,
  PanelRight,
  PenSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/RichTextEditor";
import { ContentsPanel } from "@/components/ContentsPanel";
import { useAuth } from "@/contexts/AuthContext";
import ContractVariations from "@/components/crm/ContractVariations";
import DealContractRedline from "@/components/grc/DealContractRedline";
import {
  CommentThread,
  ContractTrackerPanel,
  useCommentActions,
} from "@/components/grc/DealContractTracker";
import {
  ContractReviewTab,
  SendForReviewDialog,
} from "@/components/grc/DealContractReviewTab";
import {
  collectThreads,
  commentCounts,
  reviewerRows,
} from "@/lib/grc/contract-tracking";
import {
  addRedline,
  deleteContract,
  downloadContractPdf,
  dealVariationApi,
  downloadRedlinedContractPdf,
  fetchContractPdfBlob,
  removeContractSection,
  setContractVariable,
  submitDealContractApproval,
  decideDealContractApproval,
  updateContractSectionBody,
  type Contract,
  type ContractField,
  type ContractSection,
  type Deal,
} from "@/lib/grc/deals-api";
import { DOC_CLASSES } from "@/components/grc/DealDocumentPreview";
import {
  ApprovalBadge,
  ApprovalTracker,
} from "@/components/approvals/ApprovalTracker";
import {
  approvalBlockReason,
  fetchApprovalWorkflow,
  runOf,
} from "@/lib/approvals-api";

// ═══════════════════════════════════════════════════════════════
// A deal contract, opened in a pop-up. It is generated from a template and
// lives in the deal — editing, redlining, review and execution all happen
// here, with no hop to Contract Management.
//
//   Preview — the document as a reader sees it, merge fields filled in
//   Edit    — the sections: edit the text, comment, redline
//   Fields  — every merge field the contract uses, common ones first
//   Review  — what the parties said when it was sent for review
// ═══════════════════════════════════════════════════════════════

// Groups every module shares — listed first on the Fields tab.
const COMMON_GROUP_ORDER = [
  "Agreement",
  "Parties",
  "Our company",
  "Dates",
  "Value",
];

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Fields with no value yet stay as {{token}} in the text; show them
// highlighted so the gap is obvious rather than looking like real wording.
function highlightMissing(html: string, labels: Map<string, string>): string {
  return html.replace(
    /\{\{(\w+)\}\}/g,
    (_, t: string) =>
      `<mark data-missing="${t}" title="${esc(labels.get(t) ?? t)} — not filled in yet">{{${t}}}</mark>`,
  );
}

export function DealContractDialog({
  deal,
  contractId,
  open,
  onOpenChange,
}: {
  deal: Deal;
  contractId: string | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const contract = (deal.contracts ?? []).find((c) => c._id === contractId);
  // A term sheet opens in the same editor as a contract; only the wording
  // (and which document it is) differs.
  const isTermSheet = contract?.kind === "term_sheet";
  const docName = isTermSheet ? "term sheet" : "contract";
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("preview");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  // Jumping to a clause from the tracker or the Review tab: the Edit tab
  // opens that clause. `nonce` makes jumping to the same clause twice work.
  const [focus, setFocus] = useState<{ sIndex: number; nonce: number } | null>(
    null,
  );
  const jumpToClause = (sIndex: number) => {
    setFocus({ sIndex, nonce: Date.now() });
    setTab("edit");
  };

  // A freshly generated term sheet is mostly terms still to be agreed, so it
  // opens on the Fields tab; a contract opens on its preview.
  useEffect(() => {
    if (!open) return;
    const unfilled = (contract?.fields ?? []).some((f) => !f.filled);
    const fresh = !(contract?.reviewLoop?.tokens?.length ?? 0);
    setTab(isTermSheet && unfilled && fresh ? "fields" : "preview");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contractId]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["deal", deal._id] });

  // The owner's approval chain for deal contracts. Term sheets are not part
  // of it.
  const { data: workflow } = useQuery({
    queryKey: ["approval-workflow", "grc_deals"],
    queryFn: () => fetchApprovalWorkflow("grc_deals"),
    enabled: open && !isTermSheet,
    retry: false,
  });
  const run = runOf(contract ?? {});
  const approvalBlock =
    isTermSheet || !contract ? null : approvalBlockReason(workflow, run);
  // Frozen while it is with the approvers, and for team members who are only
  // reviewers / approvers (they follow along but cannot change it).
  const approvalLock: "approval" | "viewer" | null =
    isTermSheet || !workflow
      ? null
      : run.status === "In approval"
        ? "approval"
        : !workflow.me?.canDraft
          ? "viewer"
          : null;
  const requestSend = () => {
    if (approvalBlock) {
      toast.error(approvalBlock);
      setTab("approval");
      return;
    }
    setSendOpen(true);
  };
  const submitMut = useMutation({
    mutationFn: (note: string) =>
      submitDealContractApproval(deal._id, contract!._id, note),
    onSuccess: () => {
      invalidate();
      toast.success("Submitted for approval");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Could not submit"),
  });
  const decideMut = useMutation({
    mutationFn: (v: { decision: "Approved" | "Sent back"; note: string }) =>
      decideDealContractApproval(deal._id, contract!._id, v.decision, v.note),
    onSuccess: (_d, v) => {
      invalidate();
      toast.success(
        v.decision === "Approved" ? "Approved" : "Sent back for changes",
      );
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Could not record decision"),
  });

  const deleteMut = useMutation({
    mutationFn: () => deleteContract(deal._id, contract!._id),
    onSuccess: () => {
      invalidate();
      setConfirmDelete(false);
      onOpenChange(false);
      toast.success(isTermSheet ? "Term sheet deleted" : "Contract deleted");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to delete"),
  });
  const pdfMut = useMutation({
    mutationFn: () => fetchContractPdfBlob(deal._id, contract!._id),
    onSuccess: (blob) => {
      window.open(URL.createObjectURL(blob), "_blank", "noopener");
    },
    onError: () => toast.error("Failed to load the PDF preview"),
  });

  const reviewedCount = contract
    ? reviewerRows(contract).filter((r) => r.status !== "pending").length
    : 0;
  const pendingChanges = (contract?.sections ?? []).reduce(
    (n, s) =>
      n + (s.changes ?? []).filter((c) => c.status === "pending").length,
    0,
  );
  // The amendments screen is shared with Contract Management; a deal's two
  // sides are Party A and Party B.
  const variationApi = useMemo(
    () => (contract ? dealVariationApi(deal._id, contract._id) : null),
    [deal._id, contract?._id], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const variationSubject = useMemo(
    () => ({
      _id: contract?._id ?? "",
      title: contract?.name ?? "",
      ref: contract?.reference ?? "",
      counterparty: "Party B",
      tenantBusinessName: "Party A",
      variations: contract?.variations ?? [],
      amendments: [],
    }),
    [contract?._id, contract?.name, contract?.reference, contract?.variations],
  );
  const fields = useMemo(() => contract?.fields ?? [], [contract?.fields]);
  const missing = fields.filter((f) => !f.filled);
  const labels = useMemo(
    () => new Map(fields.map((f) => [f.token, f.label])),
    [fields],
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex h-[92vh] max-w-6xl flex-col gap-0 p-0">
          {!contract ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              <DialogTitle className="sr-only">Document</DialogTitle>
              This document is no longer available.
            </div>
          ) : (
            <Tabs
              value={tab}
              onValueChange={setTab}
              className="flex min-h-0 flex-1 flex-col"
            >
              <DialogHeader className="shrink-0 space-y-3 border-b px-6 pb-3 pt-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
                  <div className="min-w-0">
                    <DialogTitle className="flex items-center gap-2 text-lg">
                      <FileText className="h-5 w-5 shrink-0 text-primary" />
                      <span className="truncate">{contract.name}</span>
                    </DialogTitle>
                    <DialogDescription asChild>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        {contract.reference && (
                          <span className="font-mono text-xs">
                            {contract.reference}
                          </span>
                        )}
                        {contract.templateName && (
                          <span>From “{contract.templateName}”</span>
                        )}
                        {!isTermSheet && workflow?.configured && (
                          <ApprovalBadge run={run} />
                        )}
                        {fields.length > 0 &&
                          (missing.length ? (
                            <Badge
                              variant="outline"
                              className="gap-1 border-warning/50 text-warning"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {missing.length} of {fields.length} fields to fill
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="gap-1 border-success/50 text-success"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              All {fields.length} fields filled
                            </Badge>
                          ))}
                      </div>
                    </DialogDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {approvalLock !== "viewer" && (
                      <Button
                        size="sm"
                        variant="outline"
                        title={approvalBlock ?? undefined}
                        onClick={requestSend}
                      >
                        <Send className="mr-1 h-3.5 w-3.5" />
                        Send for review
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() =>
                        downloadContractPdf(deal._id, contract._id)
                      }
                    >
                      {isTermSheet
                        ? "Export Term Sheet"
                        : "Export Execution Version"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        downloadRedlinedContractPdf(deal._id, contract._id)
                      }
                    >
                      Export Redlined
                    </Button>
                    {approvalLock !== "viewer" && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${docName}`}
                        onClick={() => setConfirmDelete(true)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
                <TabsList className="w-fit">
                  <TabsTrigger value="preview">
                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                    Preview
                  </TabsTrigger>
                  <TabsTrigger value="edit">
                    <PenSquare className="mr-1.5 h-3.5 w-3.5" />
                    Edit ({contract.sections.length})
                  </TabsTrigger>
                  <TabsTrigger value="redline">
                    Redline
                    {pendingChanges > 0 && (
                      <span className="ml-1.5 rounded-full bg-rose-500/15 px-1.5 text-[11px] text-rose-600">
                        {pendingChanges}
                      </span>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="fields">
                    Fields
                    {missing.length > 0 && (
                      <span className="ml-1.5 rounded-full bg-warning/20 px-1.5 text-[11px] text-warning">
                        {missing.length}
                      </span>
                    )}
                  </TabsTrigger>
                  {!isTermSheet && (
                    <TabsTrigger value="approval">
                      <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                      Approval
                      {run.status === "In approval" && (
                        <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </TabsTrigger>
                  )}
                  <TabsTrigger value="review">
                    Review
                    {(contract.reviewLoop?.tokens?.length ?? 0) > 0 && (
                      <span className="ml-1.5 rounded-full bg-sky-500/15 px-1.5 text-[11px] text-sky-700">
                        {reviewedCount}/{contract.reviewLoop?.tokens?.length}
                      </span>
                    )}
                  </TabsTrigger>
                  {!isTermSheet && (
                    <TabsTrigger value="amendments">
                      Amendments ({contract.variations?.length ?? 0})
                    </TabsTrigger>
                  )}
                </TabsList>
              </DialogHeader>

              <div className="min-h-0 flex-1 overflow-y-auto bg-muted/20">
                <TabsContent value="preview" className="m-0 p-6">
                  <PreviewTab
                    contract={contract}
                    labels={labels}
                    missing={missing.length}
                    onFill={() => setTab("fields")}
                    onPdf={() => pdfMut.mutate()}
                    pdfLoading={pdfMut.isPending}
                  />
                </TabsContent>
                <TabsContent value="edit" className="m-0 p-6">
                  <EditTab
                    deal={deal}
                    contract={contract}
                    labels={labels}
                    onChanged={invalidate}
                    focus={focus}
                    onOpenRedline={() => setTab("redline")}
                    approvalLock={approvalLock}
                  />
                </TabsContent>
                <TabsContent value="redline" className="m-0 p-6">
                  <DealContractRedline
                    deal={deal}
                    contract={contract}
                    onChanged={invalidate}
                  />
                </TabsContent>
                <TabsContent value="fields" className="m-0 p-6">
                  <FieldsTab
                    deal={deal}
                    contract={contract}
                    onChanged={invalidate}
                    approvalLock={approvalLock}
                  />
                </TabsContent>
                {!isTermSheet && (
                  <TabsContent value="approval" className="m-0 p-6">
                    <div className="mx-auto max-w-3xl">
                      <ApprovalTracker
                        area="grc_deals"
                        noun="contract"
                        run={run}
                        workflow={workflow}
                        canSubmitNow={contract.sections.length > 0}
                        cannotSubmitReason="Add the contract text first."
                        busy={submitMut.isPending || decideMut.isPending}
                        onSubmit={(note) => submitMut.mutateAsync(note)}
                        onDecide={(decision, note) =>
                          decideMut.mutateAsync({ decision, note })
                        }
                      />
                    </div>
                  </TabsContent>
                )}
                <TabsContent value="review" className="m-0 p-6">
                  <ContractReviewTab
                    deal={deal}
                    contract={contract}
                    docName={docName}
                    onChanged={invalidate}
                    onJump={jumpToClause}
                    onSend={requestSend}
                  />
                </TabsContent>
                {!isTermSheet && (
                  <TabsContent value="amendments" className="m-0 p-6">
                    <ContractVariations
                      contract={variationSubject}
                      api={variationApi ?? undefined}
                      canVary={!!contract.executed}
                      blockedReason="Amendments and other variations apply once the contract has been executed — when every signatory has signed on the Signing tab, or the deal has moved past Signing. Until then, edit the contract itself."
                      onChanged={invalidate}
                    />
                  </TabsContent>
                )}
              </div>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this {docName}?</AlertDialogTitle>
            <AlertDialogDescription>
              “{contract?.name}” and its comments, redlines and review responses
              will be removed from the deal. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteMut.mutate()}
              disabled={deleteMut.isPending}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {contract && (
        <SendForReviewDialog
          deal={deal}
          contract={contract}
          open={sendOpen}
          onOpenChange={setSendOpen}
          onSent={invalidate}
        />
      )}
    </>
  );
}

// ── Preview ─────────────────────────────────────────────────

function PreviewTab({
  contract,
  labels,
  missing,
  onFill,
  onPdf,
  pdfLoading,
}: {
  contract: Contract;
  labels: Map<string, string>;
  missing: number;
  onFill: () => void;
  onPdf: () => void;
  pdfLoading: boolean;
}) {
  // A contract made from a template with a cover page and/or a contents page
  // reads in that order: cover, contents, then the body — each on its own page.
  const hasCover = !!contract.cover?.replace(/<[^>]*>/g, "").trim();
  const tocEntries = contract.toc?.enabled ? contract.toc.entries : [];
  const structured = hasCover || tocEntries.length > 0;
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {missing > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-4 py-2.5 text-sm">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning" />
            {missing} field{missing === 1 ? "" : "s"} still need a value — they
            show highlighted below.
          </span>
          <Button size="sm" variant="outline" onClick={onFill}>
            Fill in fields
          </Button>
        </div>
      )}
      <div className="flex justify-end">
        <Button size="sm" variant="ghost" onClick={onPdf} disabled={pdfLoading}>
          {pdfLoading ? (
            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileText className="mr-1 h-3.5 w-3.5" />
          )}
          Open PDF preview
        </Button>
      </div>
      {hasCover && (
        <article
          aria-label="Cover page"
          className="flex min-h-[460px] flex-col items-center justify-center rounded-lg border bg-background px-10 py-10 text-center shadow-sm"
        >
          <div
            className={DOC_CLASSES}
            dangerouslySetInnerHTML={{
              __html: highlightMissing(contract.cover ?? "", labels),
            }}
          />
        </article>
      )}
      {tocEntries.length > 0 && (
        <article
          aria-label="Table of contents"
          className="min-h-[460px] rounded-lg border bg-background px-10 py-10 shadow-sm"
        >
          <h2 className="mb-5 text-xl font-semibold">
            {contract.toc?.title || "Table of Contents"}
          </h2>
          <ul className="space-y-1.5 text-sm">
            {tocEntries.map((e, i) => (
              <li
                key={i}
                style={{ paddingLeft: `${(e.level - 1) * 20}px` }}
                className={e.level === 1 ? "font-semibold" : ""}
              >
                {e.title}
              </li>
            ))}
          </ul>
        </article>
      )}
      <article
        aria-label="Body"
        className="space-y-6 rounded-lg border bg-background px-10 py-10 shadow-sm"
      >
        {!structured && (
          <h2 className="text-center text-xl font-semibold uppercase tracking-wide">
            {contract.name}
          </h2>
        )}
        {contract.sections.map((s, i) => (
          <section key={i} className="space-y-1">
            <h3 className="text-sm font-semibold">{s.title}</h3>
            <div
              className={DOC_CLASSES}
              dangerouslySetInnerHTML={{
                __html: highlightMissing(s.renderedBody ?? s.body, labels),
              }}
            />
          </section>
        ))}
        {contract.sections.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            This document has no sections.
          </p>
        )}
      </article>
    </div>
  );
}

// ── Edit ────────────────────────────────────────────────────

// A section's text editor. Typing is saved after a short pause (and when
// the editor loses focus or is closed) rather than on every keystroke.
function SectionBody({
  value,
  onSave,
}: {
  value: string;
  onSave: (html: string) => Promise<unknown> | void;
}) {
  const [html, setHtml] = useState(value);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const dirty = useRef(false);
  const latest = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const save = useRef(onSave);
  save.current = onSave;

  // Take the server's text unless the user has unsaved typing.
  useEffect(() => {
    if (!dirty.current) {
      setHtml(value);
      latest.current = value;
    }
  }, [value]);

  const flush = async () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    setState("saving");
    try {
      await save.current(latest.current);
      setState("saved");
    } catch {
      dirty.current = true;
      setState("idle");
    }
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => void flushRef.current(), []);

  return (
    <div onBlur={flush}>
      <RichTextEditor
        houseStyle
        value={html}
        onChange={(h) => {
          latest.current = h;
          dirty.current = true;
          setHtml(h);
          setState("idle");
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, 900);
        }}
        minHeight={120}
      />
      <p className="mt-1 h-4 text-right text-[11px] text-muted-foreground">
        {state === "saving" && "Saving…"}
        {state === "saved" && "Saved"}
      </p>
    </div>
  );
}

function EditTab({
  deal,
  contract,
  labels,
  onChanged,
  focus,
  onOpenRedline,
  approvalLock,
}: {
  deal: Deal;
  contract: Contract;
  labels: Map<string, string>;
  onChanged: () => void;
  focus: { sIndex: number; nonce: number } | null;
  onOpenRedline: () => void;
  approvalLock: "approval" | "viewer" | null;
}) {
  const { user } = useAuth();
  const defaultAuthor = user
    ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim()
    : "";
  const [openComments, setOpenComments] = useState<number | null>(null);
  const [openRedlines, setOpenRedlines] = useState<number | null>(null);
  const [commentText, setCommentText] = useState("");
  const [commentAuthor, setCommentAuthor] = useState(defaultAuthor);
  const [commentParty, setCommentParty] = useState<"" | "Party A" | "Party B">(
    "",
  );
  const [commentInternal, setCommentInternal] = useState(false);
  const [showTracker, setShowTracker] = useState(true);
  const [flash, setFlash] = useState<number | null>(null);
  // the clauses of a house-style contract are listed beside the text
  const docRef = useRef<HTMLDivElement>(null);
  const hasHouse = contract.sections.some((s) => /data-lx="/.test(s.body));
  const actions = useCommentActions(deal, contract, onChanged);
  const { open: openComments_n } = commentCounts(contract);

  // Opened from the tracker or the Review tab: show that clause's comments
  // and bring it into view.
  useEffect(() => {
    if (!focus) return;
    setOpenComments(focus.sIndex);
    setFlash(focus.sIndex);
    const t = setTimeout(() => {
      document
        .getElementById(`clause-${focus.sIndex}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
    const off = setTimeout(() => setFlash(null), 2200);
    return () => {
      clearTimeout(t);
      clearTimeout(off);
    };
  }, [focus]);
  const [redlineLine, setRedlineLine] = useState<number | null>(null);
  const [redlineText, setRedlineText] = useState("");
  const [removeIdx, setRemoveIdx] = useState<number | null>(null);
  // Once executed, the text is changed only by a variation.
  // …and while it is with the approvers, or for a non-drafter.
  const locked = !!contract.executed || !!contract.signed || !!approvalLock;

  const bodyMut = useMutation({
    mutationFn: ({ index, body }: { index: number; body: string }) =>
      updateContractSectionBody(deal._id, contract._id, index, body),
    onSuccess: onChanged,
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to save the text"),
  });
  const removeMut = useMutation({
    mutationFn: (index: number) =>
      removeContractSection(deal._id, contract._id, index),
    onSuccess: () => {
      onChanged();
      setRemoveIdx(null);
      setOpenComments(null);
      setOpenRedlines(null);
    },
  });
  const redlineMut = useMutation({
    mutationFn: ({
      sIndex,
      lineIndex,
      comment,
    }: {
      sIndex: number;
      lineIndex: number;
      comment: string;
    }) => addRedline(deal._id, contract._id, sIndex, lineIndex, comment),
    onSuccess: () => {
      onChanged();
      setRedlineText("");
      setRedlineLine(null);
      toast.success("Redline added");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to add redline"),
  });

  return (
    <div
      className={`mx-auto grid gap-4 ${
        hasHouse
          ? showTracker
            ? "max-w-7xl lg:grid-cols-[210px_minmax(0,1fr)_340px]"
            : "max-w-5xl lg:grid-cols-[210px_minmax(0,1fr)]"
          : showTracker
            ? "max-w-6xl lg:grid-cols-[minmax(0,1fr)_340px]"
            : "max-w-4xl"
      }`}
    >
      {hasHouse && (
        <aside className="lg:sticky lg:top-0 lg:max-h-[calc(100vh-12rem)] lg:self-start lg:overflow-y-auto">
          <ContentsPanel rootRef={docRef} watch={contract.sections.length} />
        </aside>
      )}
      <div ref={docRef} className="min-w-0 space-y-3">
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="outline"
            aria-pressed={showTracker}
            onClick={() => setShowTracker((v) => !v)}
          >
            <PanelRight className="mr-1.5 h-3.5 w-3.5" />
            Comments &amp; changes
            {openComments_n > 0 && (
              <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 text-[11px] text-primary">
                {openComments_n}
              </span>
            )}
          </Button>
        </div>
        {locked && (
          <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
            {contract.signed ? (
              <>
                This term sheet has been signed, so its text can no longer be
                edited.
              </>
            ) : !contract.executed && approvalLock === "approval" ? (
              <>
                This contract is with the approvers, so its text is frozen. If
                it needs changing, a reviewer can send it back from the{" "}
                <b>Approval</b> tab.
              </>
            ) : !contract.executed && approvalLock === "viewer" ? (
              <>
                You can read this contract, but only a drafter set up by the
                account owner can change it.
              </>
            ) : (
              <>
                This contract has been executed, so its text can no longer be
                edited directly. Use the <b>Amendments</b> tab to vary it.
              </>
            )}
          </p>
        )}
        <p className="rounded-md border bg-background px-3 py-2 text-xs text-muted-foreground">
          Merge fields appear as <code>{"{{field}}"}</code> while you edit and
          are filled in from the <b>Fields</b> tab — change a value there and it
          updates everywhere it appears.
        </p>
        {contract.sections.map((s: ContractSection, i: number) => (
          <div
            key={i}
            id={`clause-${i}`}
            className={`rounded-lg border bg-background p-4 transition-shadow ${flash === i ? "ring-2 ring-primary/50" : ""}`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{s.title}</h3>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setOpenRedlines(openRedlines === i ? null : i)}
                >
                  <PenSquare className="mr-1 h-3.5 w-3.5 text-rose-600" />
                  {s.redlines?.length ?? 0}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setOpenComments(openComments === i ? null : i)}
                >
                  <MessageSquare className="mr-1 h-3.5 w-3.5" />
                  {s.comments.length}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={locked}
                  aria-label={`Remove section ${s.title}`}
                  onClick={() => setRemoveIdx(i)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {locked ? (
              <div
                className={DOC_CLASSES}
                dangerouslySetInnerHTML={{ __html: s.renderedBody ?? s.body }}
              />
            ) : (
              <SectionBody
                value={s.body}
                onSave={(body) => bodyMut.mutateAsync({ index: i, body })}
              />
            )}

            <div className="mt-1 border-t pt-2">
              <p className="mb-1 text-xs font-medium text-muted-foreground">
                With fields filled in
              </p>
              <div
                data-contents-skip
                className={`${DOC_CLASSES} text-muted-foreground`}
                dangerouslySetInnerHTML={{
                  __html: highlightMissing(s.renderedBody ?? s.body, labels),
                }}
              />
            </div>

            {openRedlines === i && (
              <div className="mt-3 space-y-1.5 border-t pt-2">
                <div className="mb-1 text-xs font-medium text-rose-700">
                  Line-by-line redline
                </div>
                {(s.lines ?? []).map((line: string, lineIdx: number) => {
                  const lineRedlines = (s.redlines ?? []).filter(
                    (r) => r.lineIndex === lineIdx,
                  );
                  return (
                    <div key={lineIdx} className="rounded border p-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex-1">{line}</span>
                        <button
                          className="shrink-0 text-rose-600 hover:text-rose-700"
                          aria-label="Add a redline to this line"
                          onClick={() => {
                            setRedlineLine(
                              redlineLine === lineIdx ? null : lineIdx,
                            );
                            setRedlineText("");
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {lineRedlines.map((r, ri) => (
                        <div
                          key={ri}
                          className="mt-1.5 border-l-2 border-rose-300 pl-2 text-[11px]"
                        >
                          <span className="font-medium">{r.authorName}</span>{" "}
                          <span className="text-muted-foreground">
                            ({r.source} ·{" "}
                            {new Date(r.createdAt).toLocaleDateString()})
                          </span>
                          <div>{r.comment}</div>
                        </div>
                      ))}
                      {redlineLine === lineIdx && (
                        <div className="mt-2 flex gap-2">
                          <Input
                            placeholder="Redline comment…"
                            value={redlineText}
                            onChange={(e) => setRedlineText(e.target.value)}
                            className="h-7 text-xs"
                          />
                          <Button
                            size="sm"
                            disabled={
                              !redlineText.trim() || redlineMut.isPending
                            }
                            onClick={() =>
                              redlineMut.mutate({
                                sIndex: i,
                                lineIndex: lineIdx,
                                comment: redlineText,
                              })
                            }
                          >
                            Add
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {openComments === i && (
              <div className="mt-3 space-y-2 border-t pt-2">
                {s.comments.map((c, ci) => (
                  <CommentThread
                    key={ci}
                    thread={{
                      sIndex: i,
                      cIndex: ci,
                      sectionTitle: s.title,
                      comment: c,
                    }}
                    actions={actions}
                  />
                ))}
                <div className="space-y-1.5 rounded-md bg-muted/30 p-2">
                  <div className="flex flex-wrap gap-2">
                    <Input
                      placeholder="Your name"
                      value={commentAuthor}
                      onChange={(e) => setCommentAuthor(e.target.value)}
                      className="h-8 w-36 text-xs"
                      aria-label="Your name"
                    />
                    <select
                      aria-label="Comment from"
                      value={commentParty}
                      onChange={(e) =>
                        setCommentParty(
                          e.target.value as "" | "Party A" | "Party B",
                        )
                      }
                      className="h-8 rounded-md border bg-background px-1.5 text-xs"
                    >
                      <option value="">From the team</option>
                      <option value="Party A">From Party A</option>
                      <option value="Party B">From Party B</option>
                    </select>
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={commentInternal}
                        onChange={(e) => setCommentInternal(e.target.checked)}
                      />
                      Internal note
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add a comment…"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      className="h-8 text-xs"
                      aria-label="Add a comment"
                    />
                    <Button
                      size="sm"
                      disabled={!commentText.trim() || actions.add.isPending}
                      onClick={() =>
                        actions.add.mutate(
                          {
                            sIndex: i,
                            author: commentAuthor.trim() || "You",
                            text: commentText.trim(),
                            party: commentParty || undefined,
                            internal: commentInternal,
                          },
                          {
                            onSuccess: () => {
                              setCommentText("");
                              setCommentInternal(false);
                            },
                          },
                        )
                      }
                    >
                      Add
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
        {contract.sections.length === 0 && (
          <div className="py-10 text-center text-sm text-muted-foreground">
            This document has no sections.
          </div>
        )}

        <AlertDialog
          open={removeIdx !== null}
          onOpenChange={(o) => !o && setRemoveIdx(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove this section?</AlertDialogTitle>
              <AlertDialogDescription>
                “{removeIdx !== null ? contract.sections[removeIdx]?.title : ""}
                ” and its comments and redlines will be removed from this
                contract.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  removeIdx !== null && removeMut.mutate(removeIdx)
                }
              >
                Remove
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {showTracker && (
        <div className="min-w-0">
          <div className="lg:sticky lg:top-0">
            <ContractTrackerPanel
              deal={deal}
              contract={contract}
              onChanged={onChanged}
              onJump={(sIndex) => {
                setOpenComments(sIndex);
                setFlash(sIndex);
                document
                  .getElementById(`clause-${sIndex}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "center" });
                setTimeout(() => setFlash(null), 2200);
              }}
              onOpenRedline={onOpenRedline}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Fields ──────────────────────────────────────────────────

function FieldRow({
  field,
  onSave,
}: {
  field: ContractField;
  onSave: (token: string, value: string) => Promise<unknown>;
}) {
  const [val, setVal] = useState(field.value);
  const [saving, setSaving] = useState(false);
  useEffect(() => setVal(field.value), [field.value]);

  const commit = async () => {
    if (val.trim() === field.value.trim()) return;
    setSaving(true);
    try {
      await onSave(field.token, val);
    } catch {
      setVal(field.value);
    } finally {
      setSaving(false);
    }
  };

  const common = {
    id: `f-${field.token}`,
    value: val,
    disabled: !field.editable,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setVal(e.target.value),
    onBlur: commit,
  };

  return (
    <div className="grid items-start gap-2 py-2 sm:grid-cols-[220px_1fr]">
      <Label htmlFor={common.id} className="pt-2 text-sm">
        <span className="flex items-center gap-1.5">
          {field.filled ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />
          )}
          {field.label}
        </span>
        <code className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
          {`{{${field.token}}}`}
        </code>
      </Label>
      <div>
        {field.input === "textarea" ? (
          <Textarea
            {...common}
            rows={field.token === "scopeOfWork" ? 4 : 3}
            placeholder={
              field.token === "scopeOfWork"
                ? "One item per line — becomes a numbered list"
                : "Not filled in yet"
            }
          />
        ) : (
          <Input
            {...common}
            type={field.input === "date" ? "date" : "text"}
            inputMode={field.input === "number" ? "decimal" : undefined}
            placeholder="Not filled in yet"
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        )}
        <p className="mt-1 h-4 text-[11px] text-muted-foreground">
          {saving
            ? "Saving…"
            : !field.editable
              ? "Comes from the deal — change it there"
              : field.unknown
                ? "A custom field of this template"
                : ""}
        </p>
      </div>
    </div>
  );
}

function FieldsTab({
  deal,
  contract,
  onChanged,
  approvalLock,
}: {
  deal: Deal;
  contract: Contract;
  onChanged: () => void;
  approvalLock: "approval" | "viewer" | null;
}) {
  const [q, setQ] = useState("");
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const fields = useMemo(() => contract.fields ?? [], [contract.fields]);

  const mut = useMutation({
    mutationFn: ({ token, value }: { token: string; value: string }) =>
      setContractVariable(deal._id, contract._id, token, value),
    onSuccess: onChanged,
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to save the field"),
  });

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const shown = fields.filter(
      (f) =>
        (!onlyEmpty || !f.filled) &&
        (!needle ||
          f.label.toLowerCase().includes(needle) ||
          f.token.toLowerCase().includes(needle)),
    );
    const byGroup = new Map<string, ContractField[]>();
    for (const f of shown) {
      const g = displayGroup(f.group);
      byGroup.set(g, [...(byGroup.get(g) ?? []), f]);
    }
    const names = Array.from(byGroup.keys());
    const common = COMMON_GROUP_ORDER.filter((g) => byGroup.has(g));
    const rest = names
      .filter((g) => !COMMON_GROUP_ORDER.includes(g))
      .sort(
        (a, b) =>
          Number(a === OTHER_FIELDS_GROUP) - Number(b === OTHER_FIELDS_GROUP),
      );
    return {
      common: common.map((g) => ({ name: g, items: byGroup.get(g)! })),
      rest: rest.map((g) => ({ name: g, items: byGroup.get(g)! })),
    };
  }, [fields, q, onlyEmpty]);

  if (!fields.length) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        This document's text has no merge fields.
      </p>
    );
  }

  const section = (
    title: string,
    list: { name: string; items: ContractField[] }[],
  ) =>
    list.length > 0 && (
      <div className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h3>
        {list.map((g) => (
          <div key={g.name} className="rounded-lg border bg-background px-4">
            <p className="border-b py-2 text-sm font-medium">{g.name}</p>
            <div className="divide-y">
              {g.items.map((f) => (
                <FieldRow
                  key={f.token}
                  field={f}
                  onSave={(token, value) => mut.mutateAsync({ token, value })}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search fields…"
            className="pl-8"
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={onlyEmpty} onCheckedChange={setOnlyEmpty} />
          Only fields to fill
        </label>
      </div>
      {approvalLock && (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
          {approvalLock === "approval"
            ? "This contract is with the approvers, so its fields are frozen."
            : "You can read this contract, but only a drafter can change its fields."}
        </p>
      )}
      <fieldset
        disabled={!!approvalLock}
        className="m-0 min-w-0 space-y-5 border-0 p-0"
      >
        {section("Common fields", groups.common)}
        {section("This document's fields", groups.rest)}
      </fieldset>
      {!groups.common.length && !groups.rest.length && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {onlyEmpty && !q
            ? "Every field has a value."
            : "No fields match your search."}
        </p>
      )}
    </div>
  );
}

// ── Review ──────────────────────────────────────────────────
