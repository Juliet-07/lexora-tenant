import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { defaultCurrency } from "@/lib/currency";
import { fetchClients, displayName } from "@/lib/client/clients-api";
import {
  ContractPartyFields,
  partyPayload,
  partyReady,
  type PartyDraft,
} from "@/components/crm/ContractPartyFields";
import {
  DrafterPartyFields,
  type DrafterDraft,
} from "@/components/crm/DrafterPartyFields";
import { effectiveStyleMode } from "@/lib/crm/contract-structure";
import {
  deleteContract,
  fetchContractDeleteImpact,
  updateContractSetup,
  type ContractSetupInput,
  type SignableContract,
} from "@/lib/crm/tools-api";

const dateOnly = (d?: string | null) => (d ? String(d).slice(0, 10) : "");

const partyOf = (c: SignableContract): PartyDraft => ({
  partyMode: c.vendorId ? "vendor" : c.clientId ? "client" : "consultant",
  clientId: c.clientId ?? "",
  vendorId: c.vendorId ?? "",
  mandateId: "",
  counterparty: c.counterparty ?? "",
  counterpartyEmail: c.counterpartyEmail ?? "",
});

const drafterOf = (c: SignableContract): DrafterDraft => ({
  tenantIsParty: c.tenantIsParty !== false,
  secondPartyName: c.secondParty?.name ?? "",
  secondPartyEmail: c.secondParty?.email ?? "",
  secondPartyRepresentativeName: c.secondParty?.representativeName ?? "",
  secondPartyRepresentativeTitle: c.secondParty?.representativeTitle ?? "",
  secondPartyAddress: c.secondParty?.address ?? "",
  secondPartyJurisdiction: c.secondParty?.jurisdiction ?? "",
  showLetterhead: c.showLetterhead !== false,
});

export const draftOf = (c: SignableContract) => ({
  title: c.title ?? "",
  party: partyOf(c),
  clientRepresentativeName: c.clientRepresentativeName ?? "",
  clientRepresentativeTitle: c.clientRepresentativeTitle ?? "",
  clientRegisteredAddress: c.clientRegisteredAddress ?? "",
  clientJurisdiction: c.clientJurisdiction ?? "",
  leadProfessionalName: c.leadProfessionalName ?? "",
  leadProfessionalTitle: c.leadProfessionalTitle ?? "",
  tenantRegisteredAddress: c.tenantRegisteredAddress ?? "",
  tenantCompanyJurisdiction: c.tenantCompanyJurisdiction ?? "",
  value: String(c.value ?? 0),
  currency: c.currency || defaultCurrency(),
  effectiveOn: dateOnly(c.effectiveOn),
  expiresOn: dateOnly(c.expiresOn),
  autoRenew: !!c.autoRenew,
  noticeDays: String(c.noticeDays ?? 60),
  owner: c.owner ?? "",
  drafter: drafterOf(c),
  styleMode: effectiveStyleMode(c),
});
type Draft = ReturnType<typeof draftOf>;

const TEXT_KEYS = [
  "clientRepresentativeName",
  "clientRepresentativeTitle",
  "clientRegisteredAddress",
  "clientJurisdiction",
  "leadProfessionalName",
  "leadProfessionalTitle",
  "tenantRegisteredAddress",
  "tenantCompanyJurisdiction",
  "owner",
] as const;

/** Only what the person actually changed — the engine locks some fields once
 *  a contract is signed, so untouched ones must not be sent. */
export const setupChanges = (
  c: SignableContract,
  d: Draft,
): ContractSetupInput => {
  const before = draftOf(c);
  const out: ContractSetupInput = {};
  if (d.title.trim() !== before.title) out.title = d.title.trim();
  for (const k of TEXT_KEYS) {
    if (d[k].trim() !== before[k]) out[k] = d[k].trim();
  }
  const valueNum = Number(d.value || 0);
  if (valueNum !== Number(before.value)) out.value = valueNum;
  if (d.currency.trim().toUpperCase() !== before.currency.toUpperCase())
    out.currency = d.currency.trim().toUpperCase();
  if (d.effectiveOn !== before.effectiveOn) out.effectiveOn = d.effectiveOn;
  if (d.expiresOn !== before.expiresOn) out.expiresOn = d.expiresOn;
  if (d.autoRenew !== before.autoRenew) out.autoRenew = d.autoRenew;
  if (Number(d.noticeDays || 0) !== Number(before.noticeDays))
    out.noticeDays = Number(d.noticeDays || 0);

  // who the second side is, and how the PDF is dressed
  const dr = d.drafter;
  const br = before.drafter;
  if (dr.showLetterhead !== br.showLetterhead)
    out.showLetterhead = dr.showLetterhead;
  if (d.styleMode !== before.styleMode) out.styleMode = d.styleMode;
  const secondChanged =
    dr.tenantIsParty !== br.tenantIsParty ||
    (!dr.tenantIsParty &&
      (
        [
          "secondPartyName",
          "secondPartyEmail",
          "secondPartyRepresentativeName",
          "secondPartyRepresentativeTitle",
          "secondPartyAddress",
          "secondPartyJurisdiction",
        ] as const
      ).some((k) => dr[k].trim() !== br[k]));
  if (secondChanged) {
    out.tenantIsParty = dr.tenantIsParty;
    if (!dr.tenantIsParty) {
      out.secondPartyName = dr.secondPartyName.trim();
      out.secondPartyEmail = dr.secondPartyEmail.trim();
      out.secondPartyRepresentativeName =
        dr.secondPartyRepresentativeName.trim();
      out.secondPartyRepresentativeTitle =
        dr.secondPartyRepresentativeTitle.trim();
      out.secondPartyAddress = dr.secondPartyAddress.trim();
      out.secondPartyJurisdiction = dr.secondPartyJurisdiction.trim();
    }
  }

  const p = d.party;
  const b = before.party;
  const partyChanged =
    p.partyMode !== b.partyMode ||
    (p.partyMode === "client" && p.clientId !== b.clientId) ||
    (p.partyMode === "vendor" && p.vendorId !== b.vendorId) ||
    (p.partyMode === "consultant" &&
      (p.counterparty.trim() !== b.counterparty ||
        p.counterpartyEmail.trim().toLowerCase() !==
          b.counterpartyEmail.toLowerCase()));
  if (partyChanged) {
    const pay = partyPayload(p);
    out.partyType = p.partyMode === "consultant" ? "external" : p.partyMode;
    if ("clientId" in pay) out.clientId = pay.clientId;
    if ("vendorId" in pay) out.vendorId = pay.vendorId;
    if ("counterparty" in pay) {
      out.counterparty = pay.counterparty;
      out.counterpartyEmail = pay.counterpartyEmail;
    }
  }
  return out;
};

export function EditContractSetupDialog({
  contract,
  open,
  onOpenChange,
  onSaved,
}: {
  contract: SignableContract;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<Draft>(() => draftOf(contract));
  useEffect(() => {
    if (open) setDraft(draftOf(contract));
    // reset whenever the dialog is opened, not on every background refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { data: clients = [] } = useQuery({
    queryKey: ["clients-for-contracts"],
    queryFn: fetchClients,
    enabled: open,
  });
  const clientOptions = useMemo(
    () => clients.map((c) => ({ id: c._id, label: displayName(c) })),
    [clients],
  );

  const signedOff =
    contract.signatureStatus === "signed" ||
    contract.signatureStatus === "countersigned";
  const partyLocked =
    (contract.signatureStatus !== "not_sent" &&
      contract.signatureStatus !== "declined") ||
    contract.origin === "kyc_onboarding" ||
    (contract.origin as string) === "board_onboarding";

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const changes = setupChanges(contract, draft);
  const dirty = Object.keys(changes).length > 0;
  const drafting = !draft.drafter.tenantIsParty;
  const identityLocked =
    contract.signatureStatus !== "not_sent" &&
    contract.signatureStatus !== "declined";
  const onboardingLinked =
    contract.origin === "kyc_onboarding" ||
    (contract.origin as string) === "board_onboarding";
  const secondLocked = identityLocked || onboardingLinked;
  const secondOk =
    !drafting ||
    (!!draft.drafter.secondPartyName.trim() &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.drafter.secondPartyEmail.trim()));
  // a house-numbered document cannot be switched back to free text
  const numbered = /data-lx="/.test(contract.renderedBody ?? "");
  const partyOk = (partyLocked || partyReady(draft.party)) && secondOk;

  const save = useMutation({
    mutationFn: () => updateContractSetup(contract._id, changes),
    onSuccess: () => {
      toast({
        title: "Contract setup updated",
        description:
          "Wording already written into the document is not rewritten — change it in the Editor if needed.",
      });
      onOpenChange(false);
      onSaved();
    },
    onError: (err: any) =>
      toast({
        title: "Could not update the contract setup",
        description: err?.response?.data?.message,
        variant: "destructive",
      }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit contract setup</DialogTitle>
          <DialogDescription>
            Change who the contract is with, its value, dates and party details.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div>
            <Label>Title</Label>
            <Input
              value={draft.title}
              disabled={signedOff}
              onChange={(e) => set({ title: e.target.value })}
            />
          </div>

          <section className="space-y-3 rounded-lg border p-3">
            <p className="text-sm font-semibold">
              First party (the other side)
            </p>
            {partyLocked ? (
              <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
                {contract.origin === "kyc_onboarding" ||
                (contract.origin as string) === "board_onboarding"
                  ? "This contract belongs to an onboarding, so who it is with comes from the onboarding record."
                  : "This contract has already been sent for signature, so who it is with is locked. Decline or recall it first to change it."}{" "}
                Current party: <b>{contract.counterparty}</b>
                {contract.counterpartyEmail
                  ? ` (${contract.counterpartyEmail})`
                  : ""}
                .
              </p>
            ) : (
              <ContractPartyFields
                value={draft.party}
                onChange={(party) => set({ party })}
                clients={clientOptions}
                mandates={[]}
                hideMandate
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Representative name</Label>
                <Input
                  value={draft.clientRepresentativeName}
                  onChange={(e) =>
                    set({ clientRepresentativeName: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Representative title</Label>
                <Input
                  value={draft.clientRepresentativeTitle}
                  onChange={(e) =>
                    set({ clientRepresentativeTitle: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Registered address</Label>
                <Input
                  value={draft.clientRegisteredAddress}
                  onChange={(e) =>
                    set({ clientRegisteredAddress: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Jurisdiction</Label>
                <Input
                  value={draft.clientJurisdiction}
                  onChange={(e) => set({ clientJurisdiction: e.target.value })}
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                Second party (
                {drafting
                  ? draft.drafter.secondPartyName || "the other signatory"
                  : contract.tenantBusinessName || "your firm"}
                )
              </p>
              <label className="flex items-center gap-2 text-xs">
                <Switch
                  checked={drafting}
                  disabled={secondLocked}
                  onCheckedChange={(v) =>
                    set({
                      drafter: {
                        ...draft.drafter,
                        tenantIsParty: !v,
                        showLetterhead: !v,
                      },
                    })
                  }
                />
                I'm only drafting — my firm is not a party
              </label>
            </div>
            {secondLocked && (
              <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
                {onboardingLinked
                  ? "This contract belongs to an onboarding, so its parties come from the onboarding record."
                  : "This contract has been sent for signature, so who the parties are is locked. Decline or recall it first to change it."}
              </p>
            )}
            {drafting ? (
              <DrafterPartyFields
                value={draft.drafter}
                onChange={(drafter) => set({ drafter })}
                disabled={secondLocked}
                hideLogo
              />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Signatory / lead professional</Label>
                  <Input
                    value={draft.leadProfessionalName}
                    onChange={(e) =>
                      set({ leadProfessionalName: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Title</Label>
                  <Input
                    value={draft.leadProfessionalTitle}
                    onChange={(e) =>
                      set({ leadProfessionalTitle: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Registered address</Label>
                  <Input
                    value={draft.tenantRegisteredAddress}
                    onChange={(e) =>
                      set({ tenantRegisteredAddress: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Jurisdiction</Label>
                  <Input
                    value={draft.tenantCompanyJurisdiction}
                    onChange={(e) =>
                      set({ tenantCompanyJurisdiction: e.target.value })
                    }
                  />
                </div>
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-lg border p-3">
            <p className="text-sm font-semibold">Look of the document</p>
            <label className="flex items-start gap-3">
              <Switch
                checked={draft.drafter.showLetterhead}
                onCheckedChange={(v) =>
                  set({ drafter: { ...draft.drafter, showLetterhead: v } })
                }
              />
              <span className="text-sm">
                Show my firm's logo and letterhead on the PDF
                <span className="block text-xs text-muted-foreground">
                  Turn off for a contract that is not yours: no logo and no firm
                  name on the pages or footers.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3">
              <Switch
                checked={draft.styleMode === "house"}
                disabled={draft.styleMode === "free" ? false : numbered}
                onCheckedChange={(v) =>
                  set({ styleMode: v ? "house" : "free" })
                }
              />
              <span className="text-sm">
                Lexora house style in the editor
                <span className="block text-xs text-muted-foreground">
                  {numbered && draft.styleMode === "house"
                    ? "This document is already numbered in house style, so it stays in house style."
                    : "Off means free drafting: no numbering rules or style warnings."}
                </span>
              </span>
            </label>
          </section>

          <section className="space-y-3 rounded-lg border p-3">
            <p className="text-sm font-semibold">Value and dates</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Contract value</Label>
                <Input
                  type="number"
                  min={0}
                  value={draft.value}
                  disabled={signedOff}
                  onChange={(e) => set({ value: e.target.value })}
                />
              </div>
              <div>
                <Label>Currency</Label>
                <Input
                  value={draft.currency}
                  maxLength={3}
                  disabled={signedOff}
                  onChange={(e) =>
                    set({ currency: e.target.value.toUpperCase() })
                  }
                />
              </div>
              <div>
                <Label>Effective from</Label>
                <Input
                  type="date"
                  value={draft.effectiveOn}
                  onChange={(e) => set({ effectiveOn: e.target.value })}
                />
              </div>
              <div>
                <Label>Expiry</Label>
                <Input
                  type="date"
                  value={draft.expiresOn}
                  onChange={(e) => set({ expiresOn: e.target.value })}
                />
              </div>
              <div>
                <Label>Renewal notice (days)</Label>
                <Input
                  type="number"
                  min={0}
                  value={draft.noticeDays}
                  onChange={(e) => set({ noticeDays: e.target.value })}
                />
              </div>
              <div className="flex items-end gap-2 pb-2">
                <Switch
                  checked={draft.autoRenew}
                  onCheckedChange={(v) => set({ autoRenew: v })}
                />
                <Label>Auto-renew</Label>
              </div>
              <div className="col-span-2">
                <Label>Contract owner</Label>
                <Input
                  value={draft.owner}
                  onChange={(e) => set({ owner: e.target.value })}
                />
              </div>
            </div>
            {signedOff && (
              <p className="text-xs text-muted-foreground">
                The contract is signed, so its title and value are locked. Use
                an amendment to change the terms.
              </p>
            )}
          </section>

          <p className="text-xs text-muted-foreground">
            Changing these details updates the contract record. Text that was
            already filled into the document is not rewritten automatically —
            adjust the wording in the Editor tab if it needs to match.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!dirty || !partyOk || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Owner-only. Shows what goes with the contract and asks for confirmation. */
export function DeleteContractDialog({
  contractId,
  open,
  onOpenChange,
  redirectTo,
}: {
  contractId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  // when deleting from the contract's own page, go back to the register
  redirectTo?: string;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (open) setTyped("");
  }, [open]);

  const {
    data: impact,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["contract-delete-impact", contractId],
    queryFn: () => fetchContractDeleteImpact(contractId),
    enabled: open && !!contractId,
    gcTime: 0,
  });

  const del = useMutation({
    mutationFn: () => deleteContract(contractId),
    onSuccess: () => {
      for (const k of [
        "contracts",
        "contracts-expiring",
        "obligations-due",
        "onboarding-contracts",
        "vendor-contracts",
      ])
        qc.invalidateQueries({ queryKey: [k] });
      qc.removeQueries({ queryKey: ["contract", contractId] });
      toast({ title: "Contract deleted" });
      onOpenChange(false);
      if (redirectTo) navigate(redirectTo);
    },
    onError: (err: any) =>
      toast({
        title: "Could not delete the contract",
        description: err?.response?.data?.message,
        variant: "destructive",
      }),
  });

  const r = impact?.removes;
  const rows: [string, number | undefined][] = [
    ["Obligations", r?.obligations],
    ["Negotiation rounds", r?.negotiationRounds],
    ["Variations", r?.variations],
    ["Signing links", r?.signingLinks],
    ["Comments", r?.comments],
    ["Notifications", r?.notifications],
  ];
  const confirmWord = impact?.ref ?? "DELETE";
  const confirmed = typed.trim().toUpperCase() === confirmWord.toUpperCase();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" /> Delete this contract?
          </DialogTitle>
          <DialogDescription>
            This permanently deletes the contract and everything that belongs to
            it. It cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {isLoading && (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
        {isError && (
          <p className="text-sm text-destructive">
            Could not load what this contract is linked to. Close and try again.
          </p>
        )}
        {impact && (
          <div className="space-y-3 text-sm">
            <p>
              <b>{impact.ref}</b> · {impact.title}
            </p>
            {(impact.signed || impact.active) && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                {impact.signed
                  ? "This contract has been signed. Deleting it also removes the signed record, signatures and signing certificate."
                  : "This contract is currently active."}{" "}
                Make sure you have kept any copy you need.
              </p>
            )}
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">
                Removed with it
              </p>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
                <li className="col-span-2">
                  The contract, its document, versions and history
                </li>
                {rows.map(([label, n]) => (
                  <li key={label} className="flex justify-between">
                    <span>{label}</span>
                    <b>{n ?? 0}</b>
                  </li>
                ))}
              </ul>
            </div>
            {impact.detaches.boardMembers > 0 && (
              <p className="text-xs text-muted-foreground">
                {impact.detaches.boardMembers} board appointment
                {impact.detaches.boardMembers === 1 ? " is" : "s are"} linked to
                this contract. They are kept, but no longer point to it.
              </p>
            )}
            <div>
              <Label>
                Type <b>{confirmWord}</b> to confirm
              </Label>
              <Input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!impact || !confirmed || del.isPending}
            onClick={() => del.mutate()}
          >
            {del.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete permanently
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
