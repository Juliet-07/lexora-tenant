import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { resolveFileUrl } from "@/lib/files";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_PICTURE_BYTES = 10 * 1024 * 1024; // matches the server
const MAX_EDGE = 800; // a profile picture never needs more pixels than this

// Phone photos are often several MB. Shrink big ones before upload so the
// picture is quick to send and light to show; small files and GIFs (which
// would lose their animation) go as they are.
async function prepare(file: File): Promise<File> {
  if (file.type === "image/gif" || file.size <= 1024 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, "image/jpeg", 0.88),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

/**
 * Profile picture with change / remove. Works for every kind of user: the
 * picture is saved on the account and shows in the header and on profiles.
 */
export default function AvatarUploader({
  src,
  initials,
  className,
  fallbackClassName,
  onChanged,
}: {
  src?: string | null;
  initials: string;
  className?: string;
  fallbackClassName?: string;
  onChanged?: (avatarUrl: string | null) => void;
}) {
  const { updateAvatar } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const refresh = (url: string | null) => {
    updateAvatar(url);
    qc.invalidateQueries({ queryKey: ["tenant-profile"] });
    qc.invalidateQueries({ queryKey: ["my-profile"] });
    onChanged?.(url);
  };

  const fail = (err: any, fallback: string) =>
    toast({
      title: "Picture not saved",
      description: err?.response?.data?.message ?? fallback,
      variant: "destructive",
    });

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const original = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same file again
    if (!original) return;
    if (!ALLOWED.includes(original.type)) {
      toast({
        title: "Unsupported file",
        description: "Please choose a JPG, PNG, WEBP or GIF picture.",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const file = await prepare(original);
      if (file.size > MAX_PICTURE_BYTES) {
        toast({
          title: "Picture is too large",
          description: "Please choose a picture under 10 MB.",
          variant: "destructive",
        });
        return;
      }
      const form = new FormData();
      form.append("file", file);
      const res = await api.post("/auth/profile/avatar", form);
      const url = (res.data?.data ?? res.data)?.avatarUrl ?? null;
      refresh(url);
      toast({ title: "Profile picture updated" });
    } catch (err) {
      fail(err, "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete("/auth/profile/avatar");
      refresh(null);
      toast({ title: "Profile picture removed" });
    } catch (err) {
      fail(err, "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2 shrink-0">
      <div className="relative">
        <Avatar className={cn("h-20 w-20", className)}>
          <AvatarImage
            src={resolveFileUrl(src)}
            alt="Profile picture"
            className="object-cover"
          />
          <AvatarFallback
            className={cn(
              "bg-gradient-to-br from-primary to-secondary text-white text-xl font-semibold",
              fallbackClassName,
            )}
          >
            {initials}
          </AvatarFallback>
        </Avatar>
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          title={src ? "Change picture" : "Add a picture"}
          aria-label={src ? "Change picture" : "Add a picture"}
          className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-background text-foreground border shadow flex items-center justify-center hover:bg-muted disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={pick}
        />
      </div>
      {src && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
          onClick={remove}
          disabled={busy}
        >
          <Trash2 className="h-3 w-3 mr-1" /> Remove
        </Button>
      )}
    </div>
  );
}
