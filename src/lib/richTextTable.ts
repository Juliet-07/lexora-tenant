/**
 * DOM helpers for editing tables inside the contentEditable rich-text editor.
 * They work directly on the editor's HTML, so nothing else in the document is
 * touched and the result stays plain <table> markup the PDF/e-mail renderers
 * already understand.
 */

export const TABLE_STYLE = "border-collapse:collapse;width:100%;margin:8px 0;";
export const CELL_STYLE =
  "border:1px solid #999;padding:4px 8px;min-width:60px;";
export const HEADER_CELL_STYLE = `${CELL_STYLE}background:#f1f5f9;font-weight:bold;text-align:left;`;

export function makeTableHtml(
  rows: number,
  cols: number,
  header = true,
): string {
  const r = Math.min(Math.max(Math.round(rows) || 1, 1), 50);
  const c = Math.min(Math.max(Math.round(cols) || 1, 1), 12);
  let html = `<table style="${TABLE_STYLE}"><tbody>`;
  for (let i = 0; i < r; i++) {
    html += "<tr>";
    for (let j = 0; j < c; j++) {
      const isHead = header && i === 0;
      html += isHead
        ? `<th style="${HEADER_CELL_STYLE}"><br/></th>`
        : `<td style="${CELL_STYLE}"><br/></td>`;
    }
    html += "</tr>";
  }
  return `${html}</tbody></table><p><br/></p>`;
}

export interface TableContext {
  cell: HTMLTableCellElement;
  row: HTMLTableRowElement;
  table: HTMLTableElement;
}

/** The table cell containing `node`, if it is inside `root`. */
export function tableContext(
  node: Node | null,
  root: HTMLElement,
): TableContext | null {
  let el: Node | null = node;
  while (el && el !== root) {
    if (
      el instanceof HTMLElement &&
      (el.tagName === "TD" || el.tagName === "TH")
    ) {
      const row = el.parentElement as HTMLTableRowElement | null;
      const table = row?.closest("table") as HTMLTableElement | null;
      if (row && table && root.contains(table)) {
        return { cell: el as HTMLTableCellElement, row, table };
      }
      return null;
    }
    el = el.parentNode;
  }
  return null;
}

function newCell(like: HTMLTableCellElement | undefined, tag: "td" | "th") {
  const cell = document.createElement(tag);
  cell.setAttribute("style", tag === "th" ? HEADER_CELL_STYLE : CELL_STYLE);
  cell.innerHTML = "<br/>";
  if (like) {
    // keep the column's width / alignment where the neighbour set one
    const w = like.style.width;
    if (w) cell.style.width = w;
  }
  return cell;
}

export function insertRow(ctx: TableContext, where: "above" | "below") {
  const cols = ctx.row.cells.length;
  const tr = document.createElement("tr");
  for (let i = 0; i < cols; i++)
    tr.appendChild(newCell(ctx.row.cells[i], "td"));
  const section = ctx.row.parentElement!;
  // a new row above a header row is a body row, never a header
  if (where === "above") section.insertBefore(tr, ctx.row);
  else section.insertBefore(tr, ctx.row.nextSibling);
  return tr.cells[Math.min(ctx.cell.cellIndex, cols - 1)];
}

export function insertColumn(ctx: TableContext, where: "left" | "right") {
  const idx = ctx.cell.cellIndex + (where === "right" ? 1 : 0);
  let focus: HTMLTableCellElement | null = null;
  Array.from(ctx.table.rows).forEach((row) => {
    const neighbour = row.cells[Math.min(idx, row.cells.length - 1)];
    const isHead = row.cells[0]?.tagName === "TH";
    const cell = newCell(neighbour, isHead ? "th" : "td");
    row.insertBefore(cell, row.cells[idx] ?? null);
    if (row === ctx.row) focus = cell as HTMLTableCellElement;
  });
  return focus;
}

export function deleteRow(ctx: TableContext) {
  if (ctx.table.rows.length <= 1) {
    deleteTable(ctx);
    return null;
  }
  const next = ctx.row.nextElementSibling ?? ctx.row.previousElementSibling;
  ctx.row.remove();
  return (next as HTMLTableRowElement | null)?.cells[0] ?? null;
}

export function deleteColumn(ctx: TableContext) {
  const idx = ctx.cell.cellIndex;
  if (ctx.row.cells.length <= 1) {
    deleteTable(ctx);
    return null;
  }
  Array.from(ctx.table.rows).forEach((row) => row.cells[idx]?.remove());
  return ctx.row.cells[Math.min(idx, ctx.row.cells.length - 1)] ?? null;
}

export function deleteTable(ctx: TableContext) {
  ctx.table.remove();
}

/** Turn the first row into header cells (bold, shaded) or back into plain cells. */
export function toggleHeaderRow(table: HTMLTableElement): boolean {
  const first = table.rows[0];
  if (!first) return false;
  const makeHeader = first.cells[0]?.tagName !== "TH";
  Array.from(first.cells).forEach((cell) => {
    const next = document.createElement(makeHeader ? "th" : "td");
    next.innerHTML = cell.innerHTML;
    Array.from(cell.attributes).forEach((a) =>
      next.setAttribute(a.name, a.value),
    );
    next.setAttribute("style", makeHeader ? HEADER_CELL_STYLE : CELL_STYLE);
    const w = (cell as HTMLElement).style.width;
    if (w) next.style.width = w;
    cell.replaceWith(next);
  });
  return makeHeader;
}

/** Cell after / before this one in reading order; Tab at the very end adds a row. */
export function adjacentCell(
  ctx: TableContext,
  dir: 1 | -1,
): HTMLTableCellElement | null {
  const cells = Array.from(
    ctx.table.querySelectorAll("th,td"),
  ) as HTMLTableCellElement[];
  const i = cells.indexOf(ctx.cell);
  if (dir === 1 && i === cells.length - 1) {
    return insertRow(ctx, "below");
  }
  return cells[i + dir] ?? null;
}
