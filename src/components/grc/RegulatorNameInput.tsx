import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { regulatorNeedsName } from "@/lib/grc/compliance-api";

/**
 * The box shown under the Regulator dropdown when "Other" or "Sector-specific"
 * is chosen, so the user can type the regulator's name.
 */
export function RegulatorNameInput({
  regulator,
  value,
  onChange,
}: {
  regulator: string;
  value: string;
  onChange: (v: string) => void;
}) {
  if (!regulatorNeedsName(regulator)) return null;
  return (
    <div>
      <Label>
        {regulator === "Other" ? "Regulator name" : "Sector regulator name"}
      </Label>
      <Input
        autoFocus
        maxLength={120}
        placeholder={
          regulator === "Other"
            ? "Type the regulator's name"
            : "Type the sector regulator's name"
        }
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
