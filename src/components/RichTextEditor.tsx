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
  IndentIncrease,
  IndentDecrease,
  Sparkles,
  ListTree,
  ClipboardPaste,
  Hash,
  Quote as QuoteIcon,
} from "lucide-react";
import { toast } from "sonner";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  DEMOTE,
  HOUSE,
  KIND_LABEL,
  LX_KINDS,
  PROMOTE,
  annotate,
  checkHouseStyle,
  documentSummary,
  formatDocument,
  kindOf,
  makeHouseTableHtml,
  outline,
  parseImport,
  referenceHtml,
  setKind,
  type LxKind,
  type OutlineEntry,
  type StyleIssue,
} from "@/lib/houseStyle";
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
  /**
   * The contract house style: paragraph types (clause, sub-clause, (a), (i),
   * schedule…) with automatic numbering, Format document, a contents list,
   * cross-references and style checks. Documents without house-style
   * paragraphs are untouched. Use for contracts and other numbered legal text.
   */
  houseStyle?: boolean;
}

const FONT_FAMILIES = [
  { label: "Aptos", value: "Aptos, Calibri, Arial, sans-serif" },
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Garamond", value: "Garamond, serif" },
  { label: "Courier New", value: "'Courier New', monospace" },
  { label: "Verdana", value: "Verdana, sans-serif" },
  { label: "Calibri", value: "Calibri, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', sans-serif" },
  { label: "Tahoma", value: "Tahoma, sans-serif" },
  { label: "Cambria", value: "Cambria, serif" },
  { label: "Book Antiqua", value: "'Book Antiqua', Palatino, serif" },
];
// the house style sets sizes in points (11 pt is the house size)
const HOUSE_FONT_SIZES = [
  "8",
  "9",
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
  "48",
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
  "#7f7f7f",
  "#b91c1c",
  "#c2410c",
  "#a16207",
  "#15803d",
  "#0e7490",
  "#1d4ed8",
  "#6d28d9",
  "#be185d",
  "#0f766e",
  "#6C5CE7",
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
  /** the house-style type of the paragraph under the caret, if any */
  lx: LxKind | "";
  inList: boolean;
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
  lx: "",
  inList: false,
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
  houseStyle = false,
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
  const [entries, setEntries] = useState<OutlineEntry[]>([]);
  const [issues, setIssues] = useState<StyleIssue[]>([]);
  const [summary, setSummary] = useState("");
  const [subClauses, setSubClauses] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const refreshTimer = useRef<ReturnType<typeof setTimeout>>();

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

  // The contents list and style checks follow the text, a moment after typing
  // stops (they walk the whole document, so not on every keystroke).
  const refreshHouse = useCallback(() => {
    const root = ref.current;
    if (!houseStyle || !root) return;
    setEntries(annotate(root));
    setIssues(checkHouseStyle(root));
    setSummary(documentSummary(root));
  }, [houseStyle]);
  const refreshSoon = useCallback(() => {
    if (!houseStyle) return;
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(refreshHouse, 350);
  }, [houseStyle, refreshHouse]);
  useEffect(() => () => clearTimeout(refreshTimer.current), []);

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || "";
    }
    // numbers on a document that arrives without them (or stale ones) are
    // drawn right at once; nothing is saved until the person edits
    if (houseStyle) refreshHouse();
  }, [value, houseStyle, refreshHouse]);

  const emit = useCallback(() => {
    if (!ref.current) return;
    if (houseStyle) {
      annotate(ref.current);
      refreshSoon();
    }
    onChange(ref.current.innerHTML);
  }, [onChange, houseStyle, refreshSoon]);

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
    const anchorEl =
      sel.anchorNode instanceof HTMLElement
        ? sel.anchorNode
        : (sel.anchorNode?.parentElement ?? null);
    setActive({
      lx: houseStyle ? (kindOf(anchorEl?.closest("[data-lx]")) ?? "") : "",
      inList: !!anchorEl?.closest("li"),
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
  }, [houseStyle]);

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
  const applyFontSize = (size: string, unit: "px" | "pt" = "px") => {
    restoreSelection();
    document.execCommand("fontSize", false, "7");
    ref.current?.querySelectorAll('font[size="7"]').forEach((el) => {
      (el as HTMLElement).removeAttribute("size");
      (el as HTMLElement).style.fontSize = `${size}${unit}`;
    });
    emit();
  };

  // "Default" font / size: take the choice off the selection, so the text goes
  // back to the house typeface and size.
  const resetFont = (what: "font-family" | "font-size") => {
    const root = ref.current;
    restoreSelection();
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    root.querySelectorAll<HTMLElement>("[style],font").forEach((el) => {
      if (!range.intersectsNode(el) || !root.contains(el)) return;
      if (what === "font-family" && el.tagName === "FONT")
        el.removeAttribute("face");
      el.style.removeProperty(what);
      if (el.tagName === "FONT" && !el.attributes.length)
        el.replaceWith(...Array.from(el.childNodes));
      else if (el.tagName === "SPAN" && !el.getAttribute("style"))
        el.replaceWith(...Array.from(el.childNodes));
    });
    emit();
  };

  // ── house style: paragraph types ──
  // The paragraphs the selection touches (a caret counts as one).
  const selectedBlocks = (): HTMLElement[] => {
    const root = ref.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0) return [];
    const range = sel.getRangeAt(0);
    return Array.from(root.querySelectorAll<HTMLElement>("p")).filter(
      (b) =>
        !b.closest("td,th,li,blockquote") &&
        !b.querySelector("p,div,table") &&
        range.intersectsNode(b),
    );
  };

  // Gives every selected paragraph a type (or a way to compute one from its
  // current type). Headings and <div> lines the browser made are turned into
  // paragraphs first.
  const applyKind = (
    kind: LxKind | "p" | ((cur: LxKind | "p") => LxKind | "p"),
  ) => {
    const root = ref.current;
    if (!root) return;
    restoreSelection();
    if (
      window.getSelection()?.anchorNode &&
      (window.getSelection()!.anchorNode as Node).parentElement?.closest("li")
    )
      return;
    document.execCommand("formatBlock", false, "p");
    const blocks = selectedBlocks();
    blocks.forEach((b) => {
      const cur = kindOf(b) ?? "p";
      setKind(b, typeof kind === "function" ? kind(cur) : kind);
    });
    emit();
    readState();
  };

  const moveLevel = (dir: 1 | -1) =>
    applyKind((cur) => (dir === 1 ? DEMOTE : PROMOTE)[cur]);

  const chooseBlock = (v: string) => {
    if ((LX_KINDS as string[]).includes(v)) return applyKind(v as LxKind);
    if (v === "p") return applyKind("p");
    // a heading, or a quote: not a house-style type
    applyKind("p");
    exec("formatBlock", `<${v}>`);
  };

  // ── house style: Format document, import, references ──
  const lastDoc = useRef<string | null>(null);
  const withUndo = (label: string, html: string) => {
    lastDoc.current = html;
    toast.success(label, {
      duration: 9000,
      action: {
        label: "Undo",
        onClick: () => {
          if (ref.current && lastDoc.current !== null) {
            ref.current.innerHTML = lastDoc.current;
            emit();
          }
        },
      },
    });
  };

  const runFormatDocument = () => {
    const root = ref.current;
    if (!root) return;
    const before = root.innerHTML;
    const st = formatDocument(root, { houseFonts: true });
    emit();
    const bits = [
      st.renumbered &&
        `${st.renumbered} typed number${st.renumbered === 1 ? "" : "s"} now automatic`,
      st.terms &&
        `${st.terms} defined term${st.terms === 1 ? "" : "s"} in bold`,
      st.spacing && `${st.spacing} spacing fix${st.spacing === 1 ? "" : "es"}`,
      st.fonts && `${st.fonts} font or size reset`,
    ].filter(Boolean);
    if (root.innerHTML === before)
      toast.info("Already in the house style — nothing to change.");
    else
      withUndo(`House style applied: ${bits.join(", ") || "tidied"}.`, before);
  };

  // Puts imported paragraphs after the paragraph the caret is in (or in place
  // of it, when it is empty) — the browser's own insert would run the first
  // pasted line into the paragraph under the caret.
  const insertBlocks = (html: string) => {
    const root = ref.current;
    if (!root) return;
    restoreSelection();
    const sel = window.getSelection();
    const node = sel?.anchorNode;
    const start = node instanceof HTMLElement ? node : node?.parentElement;
    if (start?.closest("td,th,li")) {
      document.execCommand("insertHTML", false, html);
      return;
    }
    let block: HTMLElement | null =
      start && root.contains(start) ? start : null;
    while (
      block &&
      block.parentElement !== root &&
      !/^(P|H1|H2|H3|DIV|BLOCKQUOTE|UL|OL|TABLE)$/.test(block.tagName)
    ) {
      block = block.parentElement;
    }
    if (block && block !== root) {
      // climb to the paragraph that is a direct child of a section or the root
      while (
        block.parentElement &&
        block.parentElement !== root &&
        !/^(SECTION|ARTICLE)$/.test(block.parentElement.tagName)
      ) {
        block = block.parentElement;
      }
    }
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const last = tpl.content.lastElementChild;
    if (!block || block === root) root.appendChild(tpl.content);
    else if (!block.textContent?.trim() && !block.querySelector("img,table"))
      block.replaceWith(tpl.content);
    else block.after(tpl.content);
    if (last) {
      const r = document.createRange();
      r.selectNodeContents(last);
      r.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
  };

  const insertParsed = (mode: "cursor" | "replace") => {
    const root = ref.current;
    if (!root || !importText.trim()) return;
    const res = parseImport(importText);
    const before = root.innerHTML;
    if (mode === "replace") {
      root.innerHTML = res.html;
      emit();
    } else {
      insertBlocks(res.html);
      emit();
    }
    setImportOpen(false);
    setImportText("");
    const s = res.stats;
    withUndo(
      `Added ${s.clauses} clause${s.clauses === 1 ? "" : "s"}, ${s.schedules} schedule${s.schedules === 1 ? "" : "s"}` +
        (s.references
          ? `, ${s.references} cross-reference${s.references === 1 ? "" : "s"} linked`
          : "") +
        ".",
      before,
    );
  };

  const loadImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImportText(await file.text());
  };

  const insertReference = (entry: OutlineEntry) => {
    restoreSelection();
    const label = entry.ref || entry.num;
    document.execCommand(
      "insertHTML",
      false,
      referenceHtml(entry.el, label) + "&nbsp;",
    );
    emit();
  };

  const goTo = (el: HTMLElement) => {
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove("lx-flash");
    void el.offsetWidth;
    el.classList.add("lx-flash");
    setTimeout(() => el.classList.remove("lx-flash"), 1500);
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
      houseStyle
        ? makeHouseTableHtml(rows, cols, headerRow)
        : makeTableHtml(rows, cols, headerRow),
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
        {houseStyle ? (
          <Select value={active.lx || active.block} onValueChange={chooseBlock}>
            <SelectTrigger
              className="h-8 w-[150px] text-xs"
              title="Paragraph type. Clause numbers are added automatically."
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Contract structure (house style)</SelectLabel>
                {LX_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {KIND_LABEL[k]}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>General</SelectLabel>
                <SelectItem value="p">Paragraph</SelectItem>
                <SelectItem value="h1">Heading 1</SelectItem>
                <SelectItem value="h2">Heading 2</SelectItem>
                <SelectItem value="h3">Heading 3</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        ) : (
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
        )}
        <Select
          value=""
          onValueChange={(v) =>
            v === "__default" ? resetFont("font-family") : exec("fontName", v)
          }
        >
          <SelectTrigger className="h-8 w-[130px] text-xs" title="Font">
            <SelectValue placeholder="Font" />
          </SelectTrigger>
          <SelectContent>
            {houseStyle && (
              <SelectItem value="__default">
                Default ({HOUSE.font}, house style)
              </SelectItem>
            )}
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
        <Select
          value=""
          onValueChange={(v) =>
            v === "__default"
              ? resetFont("font-size")
              : applyFontSize(v, houseStyle ? "pt" : "px")
          }
        >
          <SelectTrigger className="h-8 w-[72px] text-xs" title="Font size">
            <SelectValue placeholder="Size" />
          </SelectTrigger>
          <SelectContent>
            {houseStyle && (
              <SelectItem value="__default">
                Default ({HOUSE.fontSizePt} pt)
              </SelectItem>
            )}
            {(houseStyle ? HOUSE_FONT_SIZES : FONT_SIZES).map((s) => (
              <SelectItem key={s} value={s}>
                {s}
                {houseStyle ? " pt" : "px"}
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
          className={btn(houseStyle ? active.lx === "a" : active.ol)}
          onMouseDown={keepFocus}
          onClick={() =>
            houseStyle
              ? applyKind(active.lx === "a" ? "p" : "a")
              : exec("insertOrderedList")
          }
          title={
            houseStyle ? "Lettered paragraphs (a), (b), (c)" : "Numbered list"
          }
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        {houseStyle && !active.inList ? (
          <>
            <button
              type="button"
              className={btn()}
              onMouseDown={keepFocus}
              onClick={() => moveLevel(-1)}
              title="Up one numbering level (Shift+Tab)"
            >
              <IndentDecrease className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={btn()}
              onMouseDown={keepFocus}
              onClick={() => moveLevel(1)}
              title="Down one numbering level (Tab)"
            >
              <IndentIncrease className="h-4 w-4" />
            </button>
          </>
        ) : (
          <>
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
          </>
        )}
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
        {houseStyle && (
          <>
            <Sep />
            <ContentsMenu
              entries={entries}
              subClauses={subClauses}
              setSubClauses={setSubClauses}
              onGo={goTo}
              btnClass={btn()}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={cn(btn(), "w-auto gap-0.5 px-1.5")}
                  onMouseDown={keepFocus}
                  title="Cross-reference: insert a clause number that updates itself"
                >
                  <Hash className="h-4 w-4" />
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="max-h-72 w-72 overflow-auto"
                onCloseAutoFocus={(e) => e.preventDefault()}
              >
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  Insert a cross-reference
                </DropdownMenuLabel>
                {entries.filter((e) => e.kind !== "cont").length === 0 && (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    Give paragraphs a type first (clause, sub-clause…).
                  </div>
                )}
                {entries
                  .filter((e) => e.kind !== "cont")
                  .map((e, i) => (
                    <DropdownMenuItem
                      key={i}
                      onSelect={() => insertReference(e)}
                    >
                      <span className="mr-2 w-16 shrink-0 font-medium">
                        {e.kind === "sch" ? e.ref : `Clause ${e.ref}`}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {e.text.slice(0, 40)}
                      </span>
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              type="button"
              className={btn()}
              onMouseDown={keepFocus}
              onClick={() => {
                restoreSelection();
                setImportOpen(true);
              }}
              title="Import or paste a contract: the house style is applied"
            >
              <ClipboardPaste className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="ml-1 inline-flex h-8 shrink-0 items-center gap-1.5 rounded bg-[#6C5CE7] px-2.5 text-xs font-medium text-white hover:bg-[#5b4bd6]"
              onMouseDown={keepFocus}
              onClick={runFormatDocument}
              title="Turns typed numbers into automatic numbering, bolds defined terms, fixes spacing and resets fonts to the house style"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Format document
            </button>
          </>
        )}
      </div>

      <div
        ref={ref}
        className={cn(
          "prose prose-sm max-w-none px-3 py-2 focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:my-2 [&_table]:border-collapse [&_td_p]:m-0 [&_th_p]:m-0 [&_a]:text-primary [&_a]:underline [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-bold [&_h3]:text-base [&_h3]:font-bold",
          houseStyle ? "lx-doc" : "text-sm",
        )}
        style={{ minHeight }}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={
          placeholder ??
          (houseStyle
            ? "Start with a clause heading: choose “Clause heading” in the paragraph menu, press Enter for 1.1, and Tab to go a level down. Or paste a contract and press Format document."
            : undefined)
        }
        onFocus={() => {
          // a new line is a <p> (not a <div>), so it can carry a type
          if (houseStyle)
            document.execCommand("defaultParagraphSeparator", false, "p");
        }}
        onInput={(e) => {
          const root = ref.current;
          if (!houseStyle || !root) {
            onChange((e.target as HTMLDivElement).innerHTML);
            return;
          }
          // Enter copies the paragraph's type onto the new line: a heading is
          // followed by a clause, a schedule heading by ordinary text
          if ((e.nativeEvent as InputEvent).inputType === "insertParagraph") {
            const sel = window.getSelection();
            const node = sel?.anchorNode;
            const cur = (
              node instanceof HTMLElement ? node : node?.parentElement
            )?.closest<HTMLElement>("[data-lx]");
            const prev = cur?.previousElementSibling as HTMLElement | null;
            if (cur && prev && kindOf(cur) === kindOf(prev)) {
              if (kindOf(cur) === "h") setKind(cur, "c1");
              else if (kindOf(cur) === "sch") setKind(cur, "p");
              cur.removeAttribute("data-lx-id");
            }
          }
          annotate(root);
          refreshSoon();
          onChange(root.innerHTML);
        }}
        onPaste={(e) => {
          const root = ref.current;
          if (!houseStyle || !root) return;
          const text = e.clipboardData.getData("text/plain");
          const html = e.clipboardData.getData("text/html");
          const source = /<table/i.test(html) ? html : text;
          if (!source.trim()) return;
          e.preventDefault();
          // a single line goes in as it is; several lines are laid out in the
          // house style (clauses, sub-clauses, (a), (i)…)
          const lines = text.split(/\r?\n/).filter((l) => l.trim());
          if (lines.length > 1 || /<table/i.test(html)) {
            const before = root.innerHTML;
            insertBlocks(parseImport(source).html);
            emit();
            withUndo("Pasted in the house style.", before);
          } else {
            document.execCommand("insertText", false, text);
            emit();
          }
        }}
        onBlur={readState}
        onKeyDown={(e) => {
          const root = ref.current;
          if (!root) return;
          const sel = window.getSelection();
          const ctx = tableContext(sel?.anchorNode ?? null, root);
          // Tab / Shift+Tab move between table cells (and add a row at the end)
          if (e.key === "Tab" && ctx) {
            e.preventDefault();
            const next = adjacentCell(ctx, e.shiftKey ? -1 : 1);
            if (next) {
              placeCaret(next);
              emit();
            }
            return;
          }
          if (!houseStyle || ctx) return;
          const node = sel?.anchorNode;
          const el = node instanceof HTMLElement ? node : node?.parentElement;
          if (el?.closest("li")) return;
          // Tab / Shift+Tab: one numbering level down / up
          if (e.key === "Tab") {
            e.preventDefault();
            moveLevel(e.shiftKey ? -1 : 1);
            return;
          }
          // Backspace at the start of (a), (i) or 1.1.1 lifts it one level
          if (e.key === "Backspace" && sel?.isCollapsed && sel.rangeCount) {
            const block = el?.closest<HTMLElement>("[data-lx]");
            const kind = kindOf(block);
            if (block && (kind === "a" || kind === "r" || kind === "c2")) {
              const range = sel.getRangeAt(0);
              const before = document.createRange();
              before.selectNodeContents(block);
              before.setEnd(range.startContainer, range.startOffset);
              if (!before.toString().length) {
                e.preventDefault();
                moveLevel(-1);
              }
            }
          }
        }}
      />

      {houseStyle && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-b-md border-t bg-muted/30 px-3 py-1.5 text-xs">
          {issues.length === 0 ? (
            <>
              <span className="font-medium text-emerald-600">
                House style: no issues
              </span>
              <span className="text-muted-foreground">
                Numbering, indents, spacing and headings are generated
                automatically.
              </span>
            </>
          ) : (
            <>
              <span className="font-medium text-amber-600">
                House style: {issues.length} issue
                {issues.length === 1 ? "" : "s"}
              </span>
              {issues.slice(0, 4).map((i, k) => (
                <button
                  key={k}
                  type="button"
                  className="text-primary underline-offset-2 hover:underline"
                  onClick={() => goTo(i.el)}
                >
                  {i.message}
                </button>
              ))}
              {issues.length > 4 && (
                <span className="text-muted-foreground">
                  and {issues.length - 4} more
                </span>
              )}
            </>
          )}
          <span className="ml-auto text-muted-foreground">{summary}</span>
        </div>
      )}

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import or paste a contract</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Paste the text of a contract, or open a .txt or .html file. Clause
            numbers typed in the text (1.1, (a), (i)) become automatic
            numbering, schedules start on a new page, defined terms are put in
            bold and "Clause 4.2" becomes a cross-reference that follows the
            clause.
          </p>
          <Textarea
            rows={12}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Paste the contract text here…"
            className="font-mono text-xs"
          />
          <input
            type="file"
            accept=".txt,.html,.htm,text/plain,text/html"
            className="text-xs"
            onChange={(e) => loadImportFile(e.target.files?.[0])}
          />
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              disabled={!importText.trim()}
              onClick={() => insertParsed("cursor")}
            >
              Insert at the cursor
            </Button>
            <Button
              disabled={!importText.trim()}
              onClick={() => insertParsed("replace")}
            >
              Replace the document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

// The document's clause headings and schedules, to jump around a long contract.
function ContentsMenu({
  entries,
  subClauses,
  setSubClauses,
  onGo,
  btnClass,
}: {
  entries: OutlineEntry[];
  subClauses: boolean;
  setSubClauses: (v: boolean) => void;
  onGo: (el: HTMLElement) => void;
  btnClass: string;
}) {
  const list = outline(entries, subClauses);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={btnClass}
          onMouseDown={(e) => e.preventDefault()}
          title="Contents: jump to a clause or schedule"
        >
          <ListTree className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 p-0"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-medium">Contents</span>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Show sub-clauses
            <Switch checked={subClauses} onCheckedChange={setSubClauses} />
          </label>
        </div>
        <div className="max-h-72 overflow-auto py-1">
          {list.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              No clause headings yet. Choose "Clause heading" in the paragraph
              type menu, or use Format document on a pasted contract.
            </p>
          )}
          {list.map((e, i) => (
            <button
              key={i}
              type="button"
              className={cn(
                "flex w-full gap-2 px-3 py-1 text-left text-xs hover:bg-muted",
                e.kind === "c1" && "pl-7 text-muted-foreground",
                (e.kind === "h" || e.kind === "sch") && "font-medium",
              )}
              onClick={() => onGo(e.el)}
            >
              <span className="shrink-0">{e.num}</span>
              <span className="truncate ">
                {e.kind === "c1" ? e.text.slice(0, 60) : e.text.toUpperCase()}
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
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
  const custom = useRef("");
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
        <label className="mt-2 flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-muted">
          <input
            type="color"
            defaultValue="#6C5CE7"
            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
            onChange={(e) => {
              custom.current = e.currentTarget.value;
            }}
            onBlur={() => {
              if (!custom.current) return;
              onPick(custom.current);
              custom.current = "";
              setOpen(false);
            }}
          />
          Custom colour…
        </label>
        <button
          type="button"
          className="w-full rounded px-2 py-1 text-left text-xs hover:bg-muted"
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
