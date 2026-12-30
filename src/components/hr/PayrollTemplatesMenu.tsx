import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, LayoutTemplate } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  applyPayrollTemplate,
  fetchPayrollTemplates,
  type PayrollPolicy,
  type PayrollTemplate,
} from "@/lib/hr/hr-api";

/**
 * Optional starting points for a payroll policy. Any country can build its own
 * policy line by line in "Edit"; a template just pre-fills the common lines.
 * Choosing one asks for confirmation. By default it only ADDS the lines the
 * policy doesn't have yet, so nothing already configured is changed.
 */
export function PayrollTemplatesMenu({
  policy,
  locationId,
  locationLabel,
  size = "sm",
}: {
  // The location's current policy, if it has one (used to show what is kept).
  policy?: PayrollPolicy;
  // Omit for the tenant-wide default policy.
  locationId?: string;
  locationLabel: string;
  size?: "sm" | "default";
}) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<PayrollTemplate | null>(null);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const { data: templates = [] } = useQuery({
    queryKey: ["payroll-templates"],
    queryFn: fetchPayrollTemplates,
    staleTime: 10 * 60 * 1000,
  });

  const applyMutation = useMutation({
    mutationFn: (templateId: string) =>
      applyPayrollTemplate({ templateId, locationId, replaceExisting }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["payroll-policies"] });
      const parts = [
        res.added.length ? `${res.added.length} added` : "",
        res.replaced.length ? `${res.replaced.length} replaced` : "",
        res.kept.length ? `${res.kept.length} kept as they were` : "",
      ].filter(Boolean);
      toast.success(
        `${pending?.label ?? "Template"} applied${parts.length ? ` — ${parts.join(", ")}` : ""}.`,
      );
      setPending(null);
      setReplaceExisting(false);
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to apply template"),
  });

  if (templates.length === 0) return null;

  const existingKeys = new Set((policy?.deductions ?? []).map((d) => d.key));
  const willAdd = pending?.deductions.filter((d) => !existingKeys.has(d.key));
  const alreadyThere = pending?.deductions.filter((d) =>
    existingKeys.has(d.key),
  );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size={size} variant="outline">
            <LayoutTemplate className="h-3.5 w-3.5 mr-1.5" /> Templates
            <ChevronDown className="h-3.5 w-3.5 ml-1.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Start from a ready-made set of deductions
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {templates.map((t) => (
            <DropdownMenuItem
              key={t.id}
              onSelect={() => {
                setReplaceExisting(false);
                setPending(t);
              }}
            >
              {t.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={!!pending}
        onOpenChange={(o) => !o && !applyMutation.isPending && setPending(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Load {pending?.label}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm">
                <p>{pending?.note}</p>
                {!policy && (
                  <p>
                    <strong>{locationLabel}</strong> has no payroll policy yet.
                    One will be created in {pending?.currency} with these lines.
                  </p>
                )}
                {policy && (
                  <div className="rounded-md border text-xs divide-y">
                    <div className="px-3 py-1.5">
                      <span className="font-medium">Will be added: </span>
                      {willAdd && willAdd.length > 0
                        ? willAdd.map((d) => d.label).join(", ")
                        : "nothing — the policy already has all of them"}
                    </div>
                    {alreadyThere && alreadyThere.length > 0 && (
                      <div className="px-3 py-1.5">
                        <span className="font-medium">
                          {replaceExisting
                            ? "Will be replaced: "
                            : "Already in the policy (kept as they are): "}
                        </span>
                        {alreadyThere.map((d) => d.label).join(", ")}
                      </div>
                    )}
                  </div>
                )}
                {policy && alreadyThere && alreadyThere.length > 0 && (
                  <label className="flex items-start gap-2 text-xs">
                    <Checkbox
                      checked={replaceExisting}
                      onCheckedChange={(v) => setReplaceExisting(v === true)}
                      className="mt-0.5"
                    />
                    <span>
                      Replace the lines I already have with the template's
                      version (your other lines, allowances and currency stay as
                      they are).
                    </span>
                  </label>
                )}
                <p className="text-xs text-muted-foreground">
                  Payroll runs already processed are not changed; new and
                  recalculated runs use the updated policy. Everything can be
                  edited afterwards under Edit.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={applyMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={applyMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pending) applyMutation.mutate(pending.id);
              }}
            >
              {applyMutation.isPending ? "Applying…" : "Load template"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
