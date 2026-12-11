import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Indent,
  Outdent,
  Undo2,
  Redo2,
  Link2,
  Minus,
  RemoveFormatting,
  Highlighter,
  Baseline,
  Table as TableIcon,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  adjacentCell,
  deleteColumn,
  deleteRow,
  deleteTable,
  insertColumn,
  insertRow,
  makeTableHtml,
  tableContext,
  toggleHeaderRow,
  type TableContext,
} from "@/lib/richTextTable";

interface Props {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: number;
  /**
   * The toolbar stays in view while the document scrolls beneath it (it sticks
   * to the top of whatever scrolls — the page, a dialog or a panel). Use this
   * to leave room when something else is pinned at the top of that scroller.
   */
  stickyTop?: number;
}

const FONT_FAMILIES = [
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Garamond", value: "Garamond, serif" },
  { label: "Courier New", value: "'Courier New', monospace" },
  { label: "Verdana", value: "Verdana, sans-serif" },
  { label: "Calibri", value: "Calibri, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', sans-serif" },
];
const FONT_SIZES = [
  "10",
  "11",
  "12",
  "14",
  "16",
  "18",
  "20",
  "24",
  "28",
  "32",
  "36",
];
const TEXT_COLORS = [
  "#000000",
  "#434343",
  "#b91c1c",
  "#c2410c",
  "#a16207",
  "#15803d",
  "#0e7490",
  "#1d4ed8",
  "#6d28d9",
  "#be185d",
];
const HIGHLIGHT_COLORS = [
  "#fef08a",
  "#bbf7d0",
  "#bae6fd",
  "#e9d5ff",
  "#fecdd3",
  "#fed7aa",
  "#e5e7eb",
];
const INDENT_STEP = 24; // px

type BlockTag = "p" | "h1" | "h2" | "h3";
interface Active {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  ul: boolean;
  ol: boolean;
  block: BlockTag;
  align: "left" | "center" | "right" | "justify";
  inTable: boolean;
}
const NOTHING_ACTIVE: Active = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  ul: false,
  ol: false,
  block: "p",
  align: "left",
  inTable: false,
};

// contentEditable rich-text editor. It edits the HTML directly (via
// document.execCommand plus a few DOM helpers), so any markup already in a
// document — merge-field markers, tracked changes, tables pasted from Word —
// comes back out exactly as it went in.
//
// The toolbar is sticky: it stays at the top of the scrolling area while the
// user drafts, wherever they are in a long document.
export function RichTextEditor({
  value,
  onChange,
  placeholder,
  className,
  minHeight = 180,
  stickyTop = 0,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range | null>(null);
  const [active, setActive] = useState<Active>(NOTHING_ACTIVE);
  const [tableOpen, setTableOpen] = useState(false);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [headerRow, setHeaderRow] = useState(true);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const wrapRef = useRef<HTMLDivElement>(null);
  const [stuckAt, setStuckAt] = useState(stickyTop);

  // A sticky bar sits inside the scrolling area's padding, so text scrolling
  // under it would show above the bar. Pull the bar up by that padding.
  useEffect(() => {
    let el: HTMLElement | null = wrapRef.current?.parentElement ?? null;
    while (el) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === "auto" || oy === "scroll") {
        const pad = parseFloat(getComputedStyle(el).paddingTop) || 0;
        setStuckAt(stickyTop - pad);
        return;
      }
      el = el.parentElement;
    }
    setStuckAt(stickyTop);
  }, [stickyTop]);

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || "";
    }
  }, [value]);

  const emit = useCallback(() => {
    if (ref.current) onChange(ref.current.innerHTML);
  }, [onChange]);

  // ── selection: remember it so toolbar controls that take focus (dropdowns,
  // dialogs) still apply to what the user had selected ──
  const readState = useCallback(() => {
    const root = ref.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    savedRange.current = range.cloneRange();
    const q = (c: string) => {
      try {
        return document.queryCommandState(c);
      } catch {
        return false;
      }
    };
    const blockRaw = (() => {
      try {
        return document.queryCommandValue("formatBlock").toLowerCase();
      } catch {
        return "";
      }
    })();
    const block: BlockTag = ["h1", "h2", "h3"].includes(blockRaw)
      ? (blockRaw as BlockTag)
      : "p";
    const align = q("justifyCenter")
      ? "center"
      : q("justifyRight")
        ? "right"
        : q("justifyFull")
          ? "justify"
          : "left";
    setActive({
      bold: q("bold"),
      italic: q("italic"),
      underline: q("underline"),
      strike: q("strikeThrough"),
      ul: q("insertUnorderedList"),
      ol: q("insertOrderedList"),
      block,
      align,
      inTable: !!tableContext(sel.anchorNode, root),
    });
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", readState);
    return () => document.removeEventListener("selectionchange", readState);
  }, [readState]);

  const restoreSelection = () => {
    const root = ref.current;
    if (!root) return;
    const sel = window.getSelection();
    if (!sel) return;
    const inside =
      sel.rangeCount > 0 &&
      root.contains(sel.getRangeAt(0).commonAncestorContainer);
    if (inside && document.activeElement === root) return;
    root.focus();
    if (savedRange.current) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
  };

  const exec = (cmd: string, arg?: string) => {
    restoreSelection();
    document.execCommand(cmd, false, arg);
    emit();
    readState();
  };

  // execCommand("fontSize") only takes the old 1–7 scale, so apply a marker
  // size and rewrite the result with a real px font-size.
  const applyFontSize = (px: string) => {
    restoreSelection();
    document.execCommand("fontSize", false, "7");
    ref.current?.querySelectorAll('font[size="7"]').forEach((el) => {
      (el as HTMLElement).removeAttribute("size");
      (el as HTMLElement).style.fontSize = `${px}px`;
    });
    emit();
  };

  // Colours are written as CSS (<span style>) instead of the old <font> tag;
  // styleWithCSS is switched off again so bold/italic stay plain <b>/<i>.
  const applyColor = (cmd: "foreColor" | "hiliteColor", color: string) => {
    restoreSelection();
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(cmd, false, color);
    document.execCommand("styleWithCSS", false, "false");
    emit();
  };

  const clearFormatting = () => {
    restoreSelection();
    document.execCommand("removeFormat");
    document.execCommand("unlink");
    emit();
  };

  // Paragraph indent: list items nest with the browser's own indent; any
  // other block is moved with a left margin.
  const changeIndent = (dir: 1 | -1) => {
    const root = ref.current;
    if (!root) return;
    restoreSelection();
    if (active.ul || active.ol) {
      document.execCommand(dir === 1 ? "indent" : "outdent");
      emit();
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const blocks = new Set<HTMLElement>();
    const blockOf = (n: Node | null) => {
      let el: Node | null = n;
      while (el && el !== root) {
        if (
          el instanceof HTMLElement &&
          /^(P|DIV|H1|H2|H3|BLOCKQUOTE|LI|TD|TH)$/.test(el.tagName)
        )
          return el;
        el = el.parentNode;
      }
      return null;
    };
    const startBlock = blockOf(range.startContainer);
    const endBlock = blockOf(range.endContainer);
    if (startBlock) blocks.add(startBlock);
    if (endBlock) blocks.add(endBlock);
    root
      .querySelectorAll<HTMLElement>("p,div,h1,h2,h3,blockquote")
      .forEach((b) => {
        if (range.intersectsNode(b) && !b.querySelector("p,div,h1,h2,h3"))
          blocks.add(b);
      });
    blocks.forEach((b) => {
      const cur = parseInt(b.style.marginLeft || "0", 10) || 0;
      const next = Math.max(0, cur + dir * INDENT_STEP);
      b.style.marginLeft = next ? `${next}px` : "";
    });
    emit();
  };

  const insertTable = () => {
    restoreSelection();
    document.execCommand(
      "insertHTML",
      false,
      makeTableHtml(rows, cols, headerRow),
    );
    emit();
    setTableOpen(false);
  };

  const withTable = (fn: (ctx: TableContext) => HTMLElement | null | void) => {
    const root = ref.current;
    if (!root) return;
    restoreSelection();
    const sel = window.getSelection();
    const ctx = tableContext(sel?.anchorNode ?? null, root);
    if (!ctx) return;
    const focusCell = fn(ctx);
    if (focusCell) placeCaret(focusCell);
    emit();
    readState();
  };

  const submitLink = () => {
    const url = linkUrl.trim();
    if (url && url !== "https://") exec("createLink", url);
    setLinkOpen(false);
    setLinkUrl("https://");
  };

  const btn = (on?: boolean) =>
    cn(
      "h-8 w-8 inline-flex shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40",
      on && "bg-muted text-foreground",
    );
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();
  const Sep = () => <div className="mx-1 h-5 w-px shrink-0 bg-border" />;

  return (
    <div
      ref={wrapRef}
      className={cn("rounded-md border bg-background", className)}
    >
      <div
        className="sticky z-20 flex flex-wrap items-center gap-0.5 rounded-t-md border-b bg-background px-1.5 py-1 shadow-sm"
        style={{ top: stuckAt }}
      >
        <button
          type="button"
          className={btn()}
          onMouseDown={keepFocus}
          onClick={() => exec("undo")}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn()}
          onMouseDown={keepFocus}
          onClick={() => exec("redo")}
          title="Redo (Ctrl+Y)"
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <Sep />
        <Select
          value={active.block}
          onValueChange={(v) => exec("formatBlock", `<${v}>`)}
        >
          <SelectTrigger
            className="h-8 w-[118px] text-xs"
            title="Paragraph style"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="p">Paragraph</SelectItem>
            <SelectItem value="h1">Heading 1</SelectItem>
            <SelectItem value="h2">Heading 2</SelectItem>
            <SelectItem value="h3">Heading 3</SelectItem>
          </SelectContent>
        </Select>
        <Select value="" onValueChange={(v) => exec("fontName", v)}>
          <SelectTrigger className="h-8 w-[130px] text-xs" title="Font">
            <SelectValue placeholder="Font" />
          </SelectTrigger>
          <SelectContent>
            {FONT_FAMILIES.map((f) => (
              <SelectItem
                key={f.value}
                value={f.value}
                style={{ fontFamily: f.value }}
              >
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value="" onValueChange={applyFontSize}>
          <SelectTrigger className="h-8 w-[72px] text-xs" title="Font size">
            <SelectValue placeholder="Size" />
          </SelectTrigger>
          <SelectContent>
            {FONT_SIZES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}px
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Sep />
        <button
          type="button"
          className={btn(active.bold)}
          onMouseDown={keepFocus}
          onClick={() => exec("bold")}
          title="Bold (Ctrl+B)"
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn(active.italic)}
          onMouseDown={keepFocus}
          onClick={() => exec("italic")}
          title="Italic (Ctrl+I)"
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn(active.underline)}
          onMouseDown={keepFocus}
          onClick={() => exec("underline")}
          title="Underline (Ctrl+U)"
        >
          <Underline className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn(active.strike)}
          onMouseDown={keepFocus}
          onClick={() => exec("strikeThrough")}
          title="Strikethrough"
        >
          <Strikethrough className="h-4 w-4" />
        </button>
        <ColorMenu
          title="Text colour"
          icon={<Baseline className="h-4 w-4" />}
          colors={TEXT_COLORS}
          onPick={(c) => applyColor("foreColor", c)}
          onClear={() => applyColor("foreColor", "#000000")}
          clearLabel="Automatic"
          btnClass={btn()}
        />
        <ColorMenu
          title="Highlight"
          icon={<Highlighter className="h-4 w-4" />}
          colors={HIGHLIGHT_COLORS}
          onPick={(c) => applyColor("hiliteColor", c)}
          onClear={() => applyColor("hiliteColor", "transparent")}
          clearLabel="No highlight"
          btnClass={btn()}
        />
        <Sep />
        {(
          [
            ["justifyLeft", "left", AlignLeft, "Align left"],
            ["justifyCenter", "center", AlignCenter, "Align centre"],
            ["justifyRight", "right", AlignRight, "Align right"],
            ["justifyFull", "justify", AlignJustify, "Justify"],
          ] as const
        ).map(([cmd, key, Icon, label]) => (
          <button
            key={cmd}
            type="button"
            className={btn(active.align === key)}
            onMouseDown={keepFocus}
            onClick={() => exec(cmd)}
            title={label}
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
        <Sep />
        <button
          type="button"
          className={btn(active.ul)}
          onMouseDown={keepFocus}
          onClick={() => exec("insertUnorderedList")}
          title="Bulleted list"
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn(active.ol)}
          onMouseDown={keepFocus}
          onClick={() => exec("insertOrderedList")}
          title="Numbered list"
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn()}
          onMouseDown={keepFocus}
          onClick={() => changeIndent(-1)}
          title="Decrease indent"
        >
          <Outdent className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn()}
          onMouseDown={keepFocus}
          onClick={() => changeIndent(1)}
          title="Increase indent"
        >
          <Indent className="h-4 w-4" />
        </button>
        <Sep />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(btn(active.inTable), "w-auto gap-0.5 px-1.5")}
              onMouseDown={keepFocus}
              title="Table"
            >
              <TableIcon className="h-4 w-4" />
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            <DropdownMenuItem onSelect={() => setTableOpen(true)}>
              Insert table…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {active.inTable
                ? "Edit this table"
                : "Click inside a table to edit it"}
            </DropdownMenuLabel>
            <DropdownMenuItem
              disabled={!active.inTable}
              onSelect={() =>
                withTable((c) => insertRow(c, "above") as HTMLElement)
              }
            >
              Insert row above
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!active.inTable}
              onSelect={() =>
                withTable((c) => insertRow(c, "below") as HTMLElement)
              }
            >
              Insert row below
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!active.inTable}
              onSelect={() => withTable((c) => insertColumn(c, "left"))}
            >
              Insert column left
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!active.inTable}
              onSelect={() => withTable((c) => insertColumn(c, "right"))}
            >
              Insert column right
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!active.inTable}
              onSelect={() => withTable((c) => void toggleHeaderRow(c.table))}
            >
              Header row on / off
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!active.inTable}
              onSelect={() => withTable((c) => deleteRow(c))}
            >
              Delete row
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!active.inTable}
              onSelect={() => withTable((c) => deleteColumn(c))}
            >
              Delete column
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!active.inTable}
              className="text-destructive focus:text-destructive"
              onSelect={() => withTable((c) => void deleteTable(c))}
            >
              Delete table
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          className={btn()}
          onMouseDown={keepFocus}
          onClick={() => {
            restoreSelection();
            setLinkOpen(true);
          }}
          title="Insert link"
        >
          <Link2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn()}
          onMouseDown={keepFocus}
          onClick={() => exec("insertHorizontalRule")}
          title="Horizontal line"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={btn()}
          onMouseDown={keepFocus}
          onClick={clearFormatting}
          title="Clear formatting"
        >
          <RemoveFormatting className="h-4 w-4" />
        </button>
      </div>

      <div
        ref={ref}
        className="prose prose-sm max-w-none px-3 py-2 focus:outline-none text-sm [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:my-2 [&_table]:border-collapse [&_td_p]:m-0 [&_th_p]:m-0 [&_a]:text-primary [&_a]:underline [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-bold [&_h3]:text-base [&_h3]:font-bold"
        style={{ minHeight }}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
        onBlur={readState}
        onKeyDown={(e) => {
          // Tab / Shift+Tab move between table cells (and add a row at the end)
          if (e.key !== "Tab" || !ref.current) return;
          const sel = window.getSelection();
          const ctx = tableContext(sel?.anchorNode ?? null, ref.current);
          if (!ctx) return;
          e.preventDefault();
          const next = adjacentCell(ctx, e.shiftKey ? -1 : 1);
          if (next) {
            placeCaret(next);
            emit();
          }
        }}
      />

      <Dialog open={tableOpen} onOpenChange={setTableOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Insert table</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Rows</Label>
              <Input
                type="number"
                min={1}
                max={50}
                value={rows}
                onChange={(e) => setRows(Number(e.target.value))}
              />
            </div>
            <div>
              <Label>Columns</Label>
              <Input
                type="number"
                min={1}
                max={12}
                value={cols}
                onChange={(e) => setCols(Number(e.target.value))}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={headerRow}
              onChange={(e) => setHeaderRow(e.target.checked)}
            />
            First row is a header
          </label>
          <DialogFooter>
            <Button onClick={insertTable}>Insert</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Insert link</DialogTitle>
          </DialogHeader>
          <div>
            <Label>Web address</Label>
            <Input
              autoFocus
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitLink()}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Select the text first, then add the link.
            </p>
          </div>
          <DialogFooter>
            <Button onClick={submitLink}>Add link</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <style>{`
        [contentEditable=true]:empty:before {
          content: attr(data-placeholder);
          color: hsl(var(--muted-foreground));
          pointer-events: none;
        }
      `}</style>
    </div>
  );
}

function placeCaret(cell: HTMLElement) {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(cell);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function ColorMenu({
  title,
  icon,
  colors,
  onPick,
  onClear,
  clearLabel,
  btnClass,
}: {
  title: string;
  icon: React.ReactNode;
  colors: string[];
  onPick: (c: string) => void;
  onClear: () => void;
  clearLabel: string;
  btnClass: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={btnClass}
          onMouseDown={(e) => e.preventDefault()}
          title={title}
        >
          {icon}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-2"
        align="start"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div className="grid grid-cols-5 gap-1.5">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`${title} ${c}`}
              className="h-6 w-6 rounded border"
              style={{ background: c }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick(c);
                setOpen(false);
              }}
            />
          ))}
        </div>
        <button
          type="button"
          className="mt-2 w-full rounded px-2 py-1 text-left text-xs hover:bg-muted"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onClear();
            setOpen(false);
          }}
        >
          {clearLabel}
        </button>
      </PopoverContent>
    </Popover>
  );
}
