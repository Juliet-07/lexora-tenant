import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/RichTextEditor";
import { useToast } from "@/hooks/use-toast";
import {
  updateContractSetup,
  updateContractStructure,
  type ContractStructureInput,
} from "@/lib/crm/tools-api";

const hasPart = (html: string, part: "cover" | "toc") =>
  new RegExp(`data-contract-part="${part}"`).test(html ?? "");

/** The inside of the cover section, to edit it on its own. */
const coverInner = (html: string): string => {
  const doc = new DOMParser().parseFromString(html ?? "", "text/html");
  return (
    doc.querySelector('section[data-contract-part="cover"]')?.innerHTML ?? ""
  );
};

// How the document is laid out: cover page, contents page, and whether the
// editor holds the text to the Lexora house style. Works on the saved
// document, so it waits while there are unsaved edits.
export function DocumentStructurePanel({
  contractId,
  html,
  styleMode,
  editable,
  busyEditing,
  onChanged,
}: {
  contractId: string;
  html: string;
  styleMode: "house" | "free";
  // false once the contract is signed, declined or with approvers
  editable: boolean;
  // true while the editor has unsaved changes
  busyEditing: boolean;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [coverOpen, setCoverOpen] = useState(false);
  const [coverDraft, setCoverDraft] = useState("");
  const cover = hasPart(html, "cover");
  const toc = hasPart(html, "toc");
  // A document numbered in house style can't go back to free text: the
  // numbering would be left behind as loose text.
  const numbered = /data-lx="/.test(html ?? "");
  const off = !editable || busyEditing;

  const fail = (title: string) => (err: any) =>
    toast({
      title,
      description: err?.response?.data?.message,
      variant: "destructive",
    });
  const structure = useMutation({
    mutationFn: (dto: ContractStructureInput) =>
      updateContractStructure(contractId, dto),
    onSuccess: () => {
      setCoverOpen(false);
      onChanged();
    },
    onError: fail("Could not change the layout"),
  });
  const style = useMutation({
    mutationFn: (mode: "house" | "free") =>
      updateContractSetup(contractId, { styleMode: mode }),
    onSuccess: onChanged,
    onError: fail("Could not change the style"),
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <FileText className="h-4 w-4 text-primary" /> Layout &amp; style
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-0 text-sm">
        {busyEditing && (
          <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
            Save or cancel your edits first — the layout applies to the saved
            document.
          </p>
        )}
        {!editable && !busyEditing && (
          <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
            The document is locked, so its layout can't be changed.
          </p>
        )}

        <label className="flex items-start gap-3">
          <Switch
            checked={cover}
            disabled={off || structure.isPending}
            onCheckedChange={(v) => structure.mutate({ cover: v })}
          />
          <span>
            Cover page
            <span className="block text-xs text-muted-foreground">
              Title and parties, on a page of its own.
            </span>
          </span>
        </label>
        {cover && (
          <div className="flex gap-2 pl-10">
            <Button
              size="sm"
              variant="outline"
              disabled={off || structure.isPending}
              onClick={() => {
                setCoverDraft(coverInner(html));
                setCoverOpen(true);
              }}
            >
              Edit cover
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={off || structure.isPending}
              onClick={() => structure.mutate({ resetCover: true })}
            >
              Rebuild
            </Button>
          </div>
        )}

        <label className="flex items-start gap-3">
          <Switch
            checked={toc}
            disabled={off || structure.isPending}
            onCheckedChange={(v) => structure.mutate({ contents: v })}
          />
          <span>
            Table of contents
            <span className="block text-xs text-muted-foreground">
              On its own page, built from your headings. The PDF adds dotted
              leaders and page numbers.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-3">
          <Switch
            checked={styleMode === "house"}
            disabled={
              !editable ||
              style.isPending ||
              (styleMode === "house" && numbered)
            }
            onCheckedChange={(v) => style.mutate(v ? "house" : "free")}
          />
          <span>
            Lexora house style
            <span className="block text-xs text-muted-foreground">
              {styleMode === "house" && numbered
                ? "This document is numbered in house style, so it stays in house style."
                : "Off = free drafting: no numbering rules or style warnings."}
            </span>
          </span>
        </label>
        {(structure.isPending || style.isPending) && (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        )}
      </CardContent>

      <Dialog open={coverOpen} onOpenChange={setCoverOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit cover page</DialogTitle>
          </DialogHeader>
          <RichTextEditor
            value={coverDraft}
            onChange={setCoverDraft}
            minHeight={260}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCoverOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={structure.isPending}
              onClick={() => structure.mutate({ coverHtml: coverDraft })}
            >
              Save cover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
