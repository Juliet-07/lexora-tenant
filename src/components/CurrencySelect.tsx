import { useState } from "react";
import { Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { defaultCurrency } from "@/lib/currency";
import {
  CURRENCY_CODE,
  CURRENCY_GROUPS,
  currencyLabel,
  normaliseCurrency,
} from "@/lib/currencies";

const OTHER = "__other__";

// A currency picker that never leaves a tenant stuck: every African currency
// and the usual international ones are listed (the account's own first), and
// "Other currency…" takes any 3-letter ISO code, which the backend accepts.
// A value saved earlier that isn't in the list still shows and stays chosen.
export function CurrencySelect({
  value,
  onChange,
  disabled,
  className,
  placeholder = "Select currency",
}: {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}) {
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState("");
  const base = defaultCurrency();
  const listed = new Set(
    CURRENCY_GROUPS.flatMap((g) => g.items.map(([c]) => c)),
  );
  const extras = [value, base].filter(
    (c, i, a) => !!c && !listed.has(c) && a.indexOf(c) === i,
  );
  const ok = CURRENCY_CODE.test(normaliseCurrency(draft));

  const commit = () => {
    if (!ok) return;
    onChange(normaliseCurrency(draft));
    setCustom(false);
    setDraft("");
  };

  if (custom) {
    return (
      <div className={`flex gap-2 ${className ?? ""}`}>
        <Input
          autoFocus
          value={draft}
          maxLength={3}
          placeholder="e.g. TZS"
          onChange={(e) => setDraft(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Escape") setCustom(false);
          }}
        />
        <Button type="button" size="icon" disabled={!ok} onClick={commit}>
          <Check className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" onClick={() => setCustom(false)}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <Select
      value={value || undefined}
      disabled={disabled}
      onValueChange={(v) => (v === OTHER ? setCustom(true) : onChange(v))}
    >
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {/* The account's own currency, and anything already saved, first. */}
        {base && listed.has(base) && (
          <>
            <SelectItem value={base}>{currencyLabel(base)}</SelectItem>
            <SelectSeparator />
          </>
        )}
        {extras.map((c) => (
          <SelectItem key={c} value={c}>
            {currencyLabel(c)}
          </SelectItem>
        ))}
        {CURRENCY_GROUPS.map((g) => (
          <SelectGroup key={g.label}>
            <SelectLabel>{g.label}</SelectLabel>
            {g.items
              .filter(([c]) => c !== base)
              .map(([c]) => (
                <SelectItem key={c} value={c}>
                  {currencyLabel(c)}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
        <SelectSeparator />
        <SelectItem value={OTHER}>Other currency…</SelectItem>
      </SelectContent>
    </Select>
  );
}
