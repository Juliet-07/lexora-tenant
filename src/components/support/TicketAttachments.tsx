import { useRef } from "react";
import { Paperclip, X, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { TicketAttachment } from "@/lib/crm/service-desk-api";

export const MAX_TICKET_FILES = 5;

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

// Uploads are served from the API's own origin as /uploads/...
const resolveUploadUrl = (url: string) => {
  if (url.startsWith("http")) return url;
  const base = (api.defaults as any)?.baseURL ?? "/api";
  return `${new URL(base, window.location.origin).origin}${url}`;
};

// Attach button + the list of chosen files (with a remove button each).
export function AttachmentPicker({
  files,
  onChange,
  disabled,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1.5">
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        data-testid="ticket-attachment-input"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (picked.length) {
            onChange([...files, ...picked].slice(0, MAX_TICKET_FILES));
          }
        }}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || files.length >= MAX_TICKET_FILES}
        onClick={() => input.current?.click()}
      >
        <Paperclip className="mr-1.5 h-3.5 w-3.5" /> Attach
        {files.length >= MAX_TICKET_FILES ? ` (max ${MAX_TICKET_FILES})` : ""}
      </Button>
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className="flex items-center gap-2 rounded border bg-muted/30 px-2 py-1 text-xs"
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-muted-foreground">
                {formatSize(f.size)}
              </span>
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                className="text-muted-foreground hover:text-foreground"
                onClick={() => onChange(files.filter((_, j) => j !== i))}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Files already on a ticket or reply — click to open in a new tab.
export function AttachmentLinks({
  attachments,
}: {
  attachments?: TicketAttachment[];
}) {
  if (!attachments?.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-2">
      {attachments.map((a) => (
        <li key={a._id ?? a.fileUrl}>
          <a
            href={resolveUploadUrl(a.fileUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded border bg-muted/30 px-2 py-1 text-xs hover:bg-muted"
          >
            <Paperclip className="h-3 w-3" />
            <span className="max-w-[14rem] truncate">{a.name}</span>
            <span className="text-muted-foreground">{formatSize(a.size)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
