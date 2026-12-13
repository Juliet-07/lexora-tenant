import { useMemo, useState } from "react";
import { assemblePolicy } from "@/lib/grc/policy-house";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FileText,
  Download,
  CheckCircle2,
  ShieldCheck,
  BookOpen,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchPolicies,
  acknowledgePolicyAsEmployee,
  resolvePolicyFileUrl,
  isStaffPolicy,
  type Policy,
} from "@/lib/grc/policy-api";

export default function MyPolicies() {
  const { user } = useAuth();
  const email = (user?.email ?? "").toLowerCase();
  const { data: all = [], isLoading } = useQuery({
    queryKey: ["grc-policies"],
    queryFn: fetchPolicies,
  });
  const policies = useMemo(
    () =>
      all.filter((p) => {
        if (p.status !== "Published" || !isStaffPolicy(p.type)) return false;
        // Organisation-wide policies are for everyone; the audience-specific
        // types only show to the people they were addressed to.
        return (
          p.type === "organisation" || (p.audienceEmails ?? []).includes(email)
        );
      }),
    [all, email],
  );
  const [active, setActive] = useState<Policy | null>(null);
  const [reading, setReading] = useState<Policy | null>(null);

  const isAcked = (p: Policy) =>
    p.acknowledgments.some(
      (a) => a.email.toLowerCase() === email && a.version === p.version,
    );
  const pending = policies.filter((p) => !isAcked(p));
  const done = policies.filter(isAcked);

  if (isLoading)
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">
        Loading policies…
      </div>
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Company Policies</h1>
        <p className="text-sm text-muted-foreground">
          Read the policies published by your organisation and record your
          acknowledgement.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Published" value={policies.length} icon={FileText} />
        <StatCard label="Pending" value={pending.length} icon={ShieldCheck} />
        <StatCard
          label="Acknowledged"
          value={done.length}
          icon={CheckCircle2}
        />
      </div>

      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="done">Acknowledged ({done.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="pending" className="mt-4">
          <PolicyGrid
            list={pending}
            emptyText="Nothing pending — you're all caught up."
            onAck={setActive}
            onRead={setReading}
          />
        </TabsContent>
        <TabsContent value="done" className="mt-4">
          <PolicyGrid
            list={done}
            emptyText="No acknowledged policies yet."
            onRead={setReading}
            acked
          />
        </TabsContent>
      </Tabs>

      <AckDialog policy={active} onClose={() => setActive(null)} />
      <ReadPolicyDialog policy={reading} onClose={() => setReading(null)} />
    </div>
  );
}

function StatCard({ label, value, icon: Icon }: any) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="text-2xl font-bold">{value}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function PolicyGrid({
  list,
  emptyText,
  onAck,
  onRead,
  acked,
}: {
  list: Policy[];
  emptyText: string;
  onAck?: (p: Policy) => void;
  onRead?: (p: Policy) => void;
  acked?: boolean;
}) {
  if (list.length === 0)
    return (
      <Card>
        <CardContent className="p-10 text-center text-sm text-muted-foreground">
          {emptyText}
        </CardContent>
      </Card>
    );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list.map((p) => (
        <Card key={p._id}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center justify-between gap-2">
              <span className="truncate">{p.title}</span>
              {acked ? (
                <Badge className="bg-emerald-600 hover:bg-emerald-600">
                  Acknowledged
                </Badge>
              ) : (
                <Badge variant="outline">Pending</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              {p.category && <Badge variant="outline">{p.category}</Badge>}
              <Badge variant="outline">Version {p.version}</Badge>
              <span className="text-muted-foreground">
                Published {new Date(p.createdAt).toLocaleDateString()}
              </span>
            </div>
            {p.fileUrl ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">{p.fileName}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <BookOpen className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {p.sections?.length ?? 0} section
                  {p.sections?.length === 1 ? "" : "s"}
                </span>
              </div>
            )}
            <div className="flex gap-2">
              {p.fileUrl ? (
                <a
                  href={resolvePolicyFileUrl(p.fileUrl)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button variant="outline" size="sm">
                    <Download className="h-4 w-4 mr-1" /> Download
                  </Button>
                </a>
              ) : (
                onRead && (
                  <Button variant="outline" size="sm" onClick={() => onRead(p)}>
                    <BookOpen className="h-4 w-4 mr-1" /> Read policy
                  </Button>
                )
              )}
              {onAck && (
                <Button size="sm" onClick={() => onAck(p)}>
                  Acknowledge
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function AckDialog({
  policy,
  onClose,
}: {
  policy: Policy | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirmed, setConfirmed] = useState(false);
  const [signature, setSignature] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      acknowledgePolicyAsEmployee(policy!._id, signature.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["grc-policies"] });
      toast({ title: "Acknowledgement recorded" });
      setConfirmed(false);
      setSignature("");
      onClose();
    },
    onError: (err: any) =>
      toast({
        title: "Failed to acknowledge",
        description: err?.response?.data?.message,
        variant: "destructive",
      }),
  });

  if (!policy) return null;

  const submit = () => {
    if (!confirmed || !signature.trim())
      return toast({
        title: "Confirm and sign to continue",
        variant: "destructive",
      });
    mutation.mutate();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Acknowledge "{policy.title}"</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex items-start gap-2">
            <Checkbox
              checked={confirmed}
              onCheckedChange={(v) => setConfirmed(Boolean(v))}
            />
            <Label className="text-sm font-normal leading-snug">
              I confirm I have read and understood this policy and agree to
              comply with it.
            </Label>
          </div>
          <div>
            <Label>Type your full name as signature</Label>
            <Input
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={mutation.isPending}>
            {mutation.isPending ? "Submitting…" : "Submit acknowledgement"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReadPolicyDialog({
  policy,
  onClose,
}: {
  policy: Policy | null;
  onClose: () => void;
}) {
  if (!policy) return null;
  const sections = [...(policy.sections ?? [])].sort(
    (a, b) => a.order - b.order,
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{policy.title}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap gap-2 text-xs mb-2">
          {policy.category && (
            <Badge variant="outline">{policy.category}</Badge>
          )}
          <Badge variant="outline">Version {policy.version}</Badge>
          {policy.owner && (
            <span className="text-muted-foreground">Owner: {policy.owner}</span>
          )}
        </div>
        {sections.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            This policy has no content yet.
          </p>
        ) : (
          <div className="space-y-6">
            {assemblePolicy(sections).map((s) => (
              <div key={s.id}>
                {!s.house && (
                  <h3 className="font-semibold text-sm mb-2">{s.title}</h3>
                )}
                <div
                  className={`prose prose-sm max-w-none text-foreground ${s.house ? "lx-doc" : ""}`}
                  dangerouslySetInnerHTML={{ __html: s.html }}
                />
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
