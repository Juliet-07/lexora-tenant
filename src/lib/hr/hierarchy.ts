// Lean organisations have no separate Head of Department. For them a Manager
// can be marked "acts as Head of Department": they stay a Manager (their own
// team still reports to them) but sit at the top of the team, and wherever
// the app asks "is this person the HOD?" they count. Mirrors the engine's
// isHeadOfDepartment — keep every such check going through here.

type HierarchyLike = {
  hierarchyRole?: string | null;
  actsAsHod?: boolean | null;
} | null | undefined;

export function isHeadOfDepartment(e: HierarchyLike): boolean {
  if (!e) return false;
  return (
    e.hierarchyRole === "head_of_department" ||
    (e.hierarchyRole === "manager" && !!e.actsAsHod)
  );
}

/** Short label for badges: "HOD", "Manager · acts as HOD", "Manager"… */
export function hierarchyLabel(e: HierarchyLike): string {
  if (!e) return "Team Member";
  if (e.hierarchyRole === "head_of_department") return "HOD";
  if (e.hierarchyRole === "manager")
    return e.actsAsHod ? "Manager · acts as HOD" : "Manager";
  return "Team Member";
}
