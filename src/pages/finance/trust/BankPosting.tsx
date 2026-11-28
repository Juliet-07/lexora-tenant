import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Landmark } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  fetchTrustBankPending,
  isBankPostable,
  postAllTrustToBank,
  postTrustMovementToBank,
  type TrustMovement,
} from "@/lib/crm/finance-api";
import { money } from "./trustShared";

// Everything that changes when money is posted to the trust bank account.
const useRefreshAfterPost = () => {
  const qc = useQueryClient();
  return () => {
    for (const k of [
      "trustMovements",
      "trustIntegrity",
      "trustBankPending",
      "trustLedgers",
      "trustAudit",
      "bankAccounts",
      "bankTransactions",
    ])
      qc.invalidateQueries({ queryKey: [k] });
  };
};

// "Posted" badge, or a one-click "Post to bank" for a movement that is not on
// the trust bank account yet. Renders nothing for movements that never go
// through the bank (drafts, awaiting drawdowns, interest the firm keeps).
export function BankPostCell({ m }: { m: TrustMovement }) {
  const { toast } = useToast();
  const refresh = useRefreshAfterPost();
  const post = useMutation({
    mutationFn: () => postTrustMovementToBank(m._id),
    onSuccess: () => {
      refresh();
      toast({
        title: "Posted to the trust bank account",
        description: `${m.ref} is now on the bank feed.`,
      });
    },
    onError: (err: any) =>
      toast({
        title: "Could not post to the bank account",
        description: err?.response?.data?.message,
        variant: "destructive",
      }),
  });
  if (m.bankPostedAt)
    return (
      <Badge
        variant="outline"
        className="gap-1 border-success/30 bg-success/10 text-success"
        title={`Posted ${new Date(m.bankPostedAt).toLocaleString()}${m.bankPostedBy ? ` by ${m.bankPostedBy}` : ""}`}
      >
        <CheckCircle2 className="h-3 w-3" /> Posted
      </Badge>
    );
  if (!isBankPostable(m))
    return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={post.isPending}
      onClick={(e) => {
        e.stopPropagation();
        post.mutate();
      }}
    >
      {post.isPending ? "Posting…" : "Post to bank"}
    </Button>
  );
}

// "N movements are in the client ledgers but not on the bank account" with a
// single button that posts them all. Hidden when nothing is waiting.
export function BankPostingBanner({
  bankAccountId,
  currency,
  explainsVariance,
}: {
  bankAccountId?: string;
  currency?: string;
  explainsVariance?: boolean;
}) {
  const { toast } = useToast();
  const refresh = useRefreshAfterPost();
  const { data } = useQuery({
    queryKey: ["trustBankPending", bankAccountId ?? "all"],
    queryFn: () => fetchTrustBankPending(bankAccountId),
  });
  const run = useMutation({
    mutationFn: () => postAllTrustToBank(bankAccountId),
    onSuccess: (r) => {
      refresh();
      toast(
        r.failed.length
          ? {
              title: `Posted ${r.posted}, ${r.failed.length} could not be posted`,
              description: r.failed
                .slice(0, 3)
                .map((f) => `${f.ref}: ${f.error}`)
                .join(" · "),
              variant: "destructive",
            }
          : {
              title: `Posted ${r.posted} movement${r.posted === 1 ? "" : "s"} to the trust bank account`,
              description: `Net ${money(r.net, currency)} added to the bank balance.`,
            },
      );
    },
    onError: (err: any) =>
      toast({
        title: "Posting failed",
        description: err?.response?.data?.message,
        variant: "destructive",
      }),
  });
  if (!data?.count) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-primary/30 bg-primary/5 p-4">
      <Landmark className="h-5 w-5 text-primary" />
      <div className="min-w-[240px] flex-1">
        <p className="text-sm font-medium">
          {data.count} movement{data.count === 1 ? " is" : "s are"} in the
          client ledgers but not on the trust bank account
        </p>
        <p className="text-xs text-muted-foreground">
          Net {money(data.net, currency)}.{" "}
          {explainsVariance
            ? "Posting them closes the variance exactly."
            : "Posting adds deposits and interest to the bank balance and takes approved drawdowns off it."}
        </p>
      </div>
      <Button onClick={() => run.mutate()} disabled={run.isPending}>
        {run.isPending ? "Posting…" : `Post all ${data.count} to bank account`}
      </Button>
    </div>
  );
}
