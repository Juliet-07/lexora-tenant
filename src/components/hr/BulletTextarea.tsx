import { useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { BULLET, toBulletLines } from "@/lib/hr/bulletText";
import { cn } from "@/lib/utils";

/**
 * A roomy textbox where every line is a bullet point. Enter starts a new
 * bullet, Backspace right after a bullet removes it, and pasted text is turned
 * into one bullet per line. The value keeps the "• " markers so it reads as
 * bullets wherever it is displayed.
 */
export function BulletTextarea({
  value,
  onChange,
  placeholder,
  className,
  rows = 5,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
  rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const setValue = (next: string, caret: number) => {
    onChange(next);
    requestAnimationFrame(() => ref.current?.setSelectionRange(caret, caret));
  };

  return (
    <Textarea
      ref={ref}
      rows={rows}
      value={value}
      placeholder={placeholder}
      className={cn("min-h-[120px] resize-y leading-relaxed", className)}
      onFocus={() => {
        if (!value) onChange(BULLET);
      }}
      onBlur={() => {
        if (value.replace(/[•\s]/g, "") === "") onChange("");
      }}
      onChange={(e) => {
        const next = toBulletLines(e.target.value);
        // keep the caret where the user is typing when bullets were added/removed before it
        const delta = next.length - e.target.value.length;
        const caret = Math.max(0, (e.target.selectionStart ?? 0) + delta);
        setValue(next, caret);
      }}
      onKeyDown={(e) => {
        const el = e.currentTarget;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          const insert = "\n" + BULLET;
          setValue(
            value.slice(0, start) + insert + value.slice(end),
            start + insert.length,
          );
        } else if (e.key === "Backspace" && start === end && start > 0) {
          // caret right after an empty bullet: remove that bullet and its line break
          const lineStart = value.lastIndexOf("\n", start - 1) + 1;
          const lineEnd = value.indexOf("\n", start);
          const atEndOfLine = lineEnd === -1 || lineEnd === start;
          if (
            lineStart > 0 &&
            atEndOfLine &&
            value.slice(lineStart, start) === BULLET
          ) {
            e.preventDefault();
            const head = value.slice(0, lineStart - 1);
            setValue(
              head + (lineEnd === -1 ? "" : value.slice(lineEnd)),
              head.length,
            );
          }
        }
      }}
    />
  );
}
