import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Folder,
  FolderOpen,
  ChevronLeft,
  Upload,
  Inbox,
  FileText,
  Lock,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  fetchFolders,
  addFolder,
  fetchDocuments,
  fetchReceivedDocuments,
  uploadDocument,
  fileClientDocument,
  resolveMandateFileUrl,
  isInternalFolder,
  INTERNAL_FOLDER,
  type Mandate,
} from "@/lib/crm/mandates-api";
import {
  DocumentPreviewDialog,
  type PreviewDocument,
} from "@/components/DocumentPreviewDialog";

export function DocumentsTab({ mandate }: { mandate: Mandate }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [folder, setFolder] = useState<string | null>(null);
  const [openNewFolder, setOpenNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [openUpload, setOpenUpload] = useState(false);
  const [uploadFolder, setUploadFolder] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocument | null>(null);

  const { data: folders = [] } = useQuery({
    queryKey: ["mandateFolders", mandate._id],
    queryFn: () => fetchFolders(mandate._id),
  });
  const { data: received = [] } = useQuery({
    queryKey: ["mandateReceived", mandate._id],
    queryFn: () => fetchReceivedDocuments(mandate._id),
  });
  const { data: filesInFolder = [] } = useQuery({
    queryKey: ["mandateDocuments", mandate._id, folder],
    queryFn: () => fetchDocuments(mandate._id, folder ?? undefined),
    enabled: !!folder,
  });
  const { data: allDocs = [] } = useQuery({
    queryKey: ["mandateDocuments", mandate._id, "all"],
    queryFn: () => fetchDocuments(mandate._id),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({
      queryKey: ["mandateFolders", mandate._id],
    });
    queryClient.invalidateQueries({
      queryKey: ["mandateReceived", mandate._id],
    });
    queryClient.invalidateQueries({
      queryKey: ["mandateDocuments", mandate._id],
    });
  };

  const folderMut = useMutation({
    mutationFn: () => addFolder(mandate._id, newFolderName.trim()),
    onSuccess: () => {
      invalidateAll();
      setNewFolderName("");
      setOpenNewFolder(false);
      toast({ title: "Folder created" });
    },
  });
  const uploadMut = useMutation({
    mutationFn: () =>
      uploadDocument(mandate._id, uploadFolder, uploadFile as File),
    onSuccess: () => {
      invalidateAll();
      setUploadFile(null);
      setUploadFolder("");
      setOpenUpload(false);
      toast({ title: "Document uploaded" });
    },
    onError: (err: any) =>
      toast({
        title: "Upload failed",
        description: err?.response?.data?.message,
        variant: "destructive",
      }),
  });
  const fileMut = useMutation({
    mutationFn: ({ docId, to }: { docId: string; to: string }) =>
      fileClientDocument(mandate._id, docId, to),
    onSuccess: (doc) => {
      invalidateAll();
      toast({
        title: "Filed",
        description: isInternalFolder(doc.folder)
          ? `${doc.name} filed into Internal filing — the client can no longer see it.`
          : `${doc.name} filed into ${doc.folder}.`,
      });
    },
  });

  const countIn = (f: string) =>
    allDocs.filter((d) =>
      isInternalFolder(f) ? isInternalFolder(d.folder) : d.folder === f,
    ).length;
  // the internal folder is pinned first so it is always easy to find
  const orderedFolders = [...folders].sort(
    (a, b) => Number(isInternalFolder(b)) - Number(isInternalFolder(a)),
  );

  if (folder) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={() => setFolder(null)}>
          <ChevronLeft className="mr-1 h-4 w-4" /> All folders
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium">{folder}</p>
          {isInternalFolder(folder) && (
            <Badge variant="secondary" className="gap-1 text-[10px]">
              <Lock className="h-3 w-3" /> Internal — not visible to the client
            </Badge>
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Size</TableHead>
              <TableHead>Uploaded by</TableHead>
              <TableHead>Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filesInFolder.map((d) => (
              <TableRow key={d._id}>
                <TableCell className="flex items-center gap-2 text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <button
                    type="button"
                    className="hover:underline text-left"
                    onClick={() =>
                      setPreviewDoc({
                        url: resolveMandateFileUrl(d.fileUrl)!,
                        name: d.name,
                      })
                    }
                  >
                    {d.name}
                  </button>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {(d.size / 1024).toFixed(0)} KB
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {d.uploadedBy}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {d.createdAt?.slice(0, 10)}
                </TableCell>
              </TableRow>
            ))}
            {!filesInFolder.length && (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-center text-sm text-muted-foreground"
                >
                  No documents in this folder yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <DocumentPreviewDialog
          doc={previewDoc}
          onOpenChange={(open) => !open && setPreviewDoc(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => setOpenNewFolder(true)}
        >
          <Folder className="mr-2 h-4 w-4" /> New folder
        </Button>
        <Button size="sm" onClick={() => setOpenUpload(true)}>
          <Upload className="mr-2 h-4 w-4" /> Upload document
        </Button>
      </div>

      {received.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Inbox className="h-4 w-4" /> Received from client
              <Badge className="bg-primary/10 text-primary">
                {received.length} pending
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {received.map((d) => (
              <div
                key={d._id}
                className="flex items-center justify-between rounded border p-2 text-sm"
              >
                <div>
                  <p className="font-medium">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.uploadedBy} · {d.createdAt?.slice(0, 10)} ·{" "}
                    {(d.size / 1024).toFixed(0)} KB
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={fileMut.isPending}
                    onClick={() =>
                      fileMut.mutate({
                        docId: d._id,
                        to: "Client submissions",
                      })
                    }
                  >
                    Accept &amp; file
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={fileMut.isPending}
                    title="File it privately — the client will no longer see it"
                    onClick={() =>
                      fileMut.mutate({ docId: d._id, to: INTERNAL_FOLDER })
                    }
                  >
                    <Lock className="mr-1 h-3.5 w-3.5" /> File internally
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {orderedFolders.map((f) => {
          const internal = isInternalFolder(f);
          return (
            <Card
              key={f}
              className={`cursor-pointer transition hover:shadow-md ${
                internal ? "border-dashed border-primary/50 bg-primary/5" : ""
              }`}
              onClick={() => setFolder(f)}
            >
              <CardContent className="flex items-center gap-3 p-4">
                {internal ? (
                  <Lock className="h-6 w-6 text-primary" />
                ) : (
                  <FolderOpen className="h-6 w-6 text-primary" />
                )}
                <div>
                  <p className="text-sm font-medium">{f}</p>
                  <p className="text-xs text-muted-foreground">
                    {countIn(f)} document{countIn(f) === 1 ? "" : "s"}
                    {internal && " · hidden from client"}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={openNewFolder} onOpenChange={setOpenNewFolder}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Folder name"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            New folders are visible to the client. For private filing use the “
            {INTERNAL_FOLDER}” folder.
          </p>
          <DialogFooter>
            <Button
              disabled={folderMut.isPending || !newFolderName.trim()}
              onClick={() => folderMut.mutate()}
            >
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openUpload} onOpenChange={setOpenUpload}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Upload document</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>File</Label>
              <Input
                type="file"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div>
              <Label>Folder</Label>
              <Select value={uploadFolder} onValueChange={setUploadFolder}>
                <SelectTrigger>
                  <SelectValue placeholder="Select folder..." />
                </SelectTrigger>
                <SelectContent>
                  {orderedFolders.map((f) => (
                    <SelectItem key={f} value={f}>
                      {isInternalFolder(f) ? `${f} (hidden from client)` : f}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {isInternalFolder(uploadFolder) && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> Only your team will see this
              document.
            </p>
          )}
          <DialogFooter>
            <Button
              disabled={uploadMut.isPending || !uploadFile || !uploadFolder}
              onClick={() => uploadMut.mutate()}
            >
              {uploadMut.isPending ? "Uploading…" : "Upload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
