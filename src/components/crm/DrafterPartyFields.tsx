import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ContractDrafterInput } from "@/lib/crm/tools-api";

// "Is my firm one of the parties?" — and, when it is not (the firm only
// drafts the contract for two other businesses), who the second party is.
// The second party is neither a client nor a user of the platform: they get
// an emailed link to review and sign, same as the first party.

export interface DrafterDraft {
  tenantIsParty: boolean;
  secondPartyName: string;
  secondPartyEmail: string;
  secondPartyRepresentativeName: string;
  secondPartyRepresentativeTitle: string;
  secondPartyAddress: string;
  secondPartyJurisdiction: string;
  showLetterhead: boolean;
}

export const emptyDrafter: DrafterDraft = {
  tenantIsParty: true,
  secondPartyName: "",
  secondPartyEmail: "",
  secondPartyRepresentativeName: "",
  secondPartyRepresentativeTitle: "",
  secondPartyAddress: "",
  secondPartyJurisdiction: "",
  showLetterhead: true,
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const drafterReady = (d: DrafterDraft) =>
  d.tenantIsParty ||
  (!!d.secondPartyName.trim() && EMAIL.test(d.secondPartyEmail.trim()));

/** What goes to the engine. A firm that is a party sends only the logo choice. */
export const drafterPayload = (d: DrafterDraft): ContractDrafterInput => {
  if (d.tenantIsParty)
    return { tenantIsParty: true, showLetterhead: d.showLetterhead };
  return {
    tenantIsParty: false,
    secondPartyName: d.secondPartyName.trim(),
    secondPartyEmail: d.secondPartyEmail.trim(),
    secondPartyRepresentativeName: d.secondPartyRepresentativeName.trim(),
    secondPartyRepresentativeTitle: d.secondPartyRepresentativeTitle.trim(),
    secondPartyAddress: d.secondPartyAddress.trim(),
    secondPartyJurisdiction: d.secondPartyJurisdiction.trim(),
    showLetterhead: d.showLetterhead,
  };
};

const switchChoice =
  (value: DrafterDraft, onChange: (n: DrafterDraft) => void) =>
  (isParty: boolean) =>
    onChange({
      ...value,
      tenantIsParty: isParty,
      // a contract that is not the firm's own is not dressed as one
      showLetterhead: isParty,
    });

/** "Who is this contract between?" — shown before the first-party picker. */
export function DrafterChoice({
  value,
  onChange,
  disabled = false,
}: {
  value: DrafterDraft;
  onChange: (next: DrafterDraft) => void;
  disabled?: boolean;
}) {
  const pick = switchChoice(value, onChange);
  const option = (isParty: boolean, title: string, text: string) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => pick(isParty)}
      className={`rounded-lg border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        value.tenantIsParty === isParty
          ? "border-primary bg-primary/5"
          : "hover:bg-muted/50"
      }`}
    >
      <span className="block font-medium">{title}</span>
      <span className="block text-xs text-muted-foreground">{text}</span>
    </button>
  );
  return (
    <div>
      <Label>Who is this contract between?</Label>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        {option(
          true,
          "My firm and another party",
          "Your firm's details fill the second side, and you countersign.",
        )}
        {option(
          false,
          "Two other parties (I'm only drafting)",
          "Your firm is not named. Both parties get a link to review and sign.",
        )}
      </div>
    </div>
  );
}

/** Second-party details (drafter-only) and the logo switch. */
export function DrafterPartyFields({
  value,
  onChange,
  disabled = false,
  hideLogo = false,
}: {
  value: DrafterDraft;
  onChange: (next: DrafterDraft) => void;
  // locked once the contract has gone out for signature
  disabled?: boolean;
  // the setup dialog shows the logo switch in its own section
  hideLogo?: boolean;
}) {
  const set = (patch: Partial<DrafterDraft>) =>
    onChange({ ...value, ...patch });
  const field = (
    label: string,
    key: keyof DrafterDraft,
    extra: { type?: string; placeholder?: string } = {},
  ) => (
    <div>
      <Label>{label}</Label>
      <Input
        type={extra.type}
        placeholder={extra.placeholder}
        disabled={disabled}
        value={String(value[key] ?? "")}
        onChange={(e) =>
          set({ [key]: e.target.value } as Partial<DrafterDraft>)
        }
      />
    </div>
  );
  return (
    <div className="space-y-3">
      {!value.tenantIsParty && (
        <div className="space-y-3 rounded-lg border p-3">
          <div>
            <p className="text-sm font-semibold">
              Second party — receives it for signing
            </p>
            <p className="text-xs text-muted-foreground">
              The party picked above is the first party. This one does not need
              to be a client or a Lexora user — they review and sign from the
              link emailed to them.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {field("Name", "secondPartyName", {
              placeholder: "e.g. AUTRE LTD",
            })}
            {field("Email", "secondPartyEmail", {
              type: "email",
              placeholder: "signatory@company.com",
            })}
            {field("Representative", "secondPartyRepresentativeName")}
            {field("Representative's title", "secondPartyRepresentativeTitle")}
            {field("Registered address", "secondPartyAddress")}
            {field("Jurisdiction", "secondPartyJurisdiction")}
          </div>
        </div>
      )}

      {!hideLogo && (
        <div className="flex items-start gap-3 rounded-lg border p-3">
          <Switch
            checked={value.showLetterhead}
            onCheckedChange={(v) => set({ showLetterhead: v })}
          />
          <div>
            <Label>Show my firm's logo and letterhead on the PDF</Label>
            <p className="text-xs text-muted-foreground">
              Turn this off for a contract that is not yours — the PDF then has
              no logo and no firm name.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
