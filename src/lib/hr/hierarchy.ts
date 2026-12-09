// Lean organisations have no separate Head of Department. For them a Manager
// can be marked "acts as Head of Department": they stay a Manager (their own
// team still reports to them) but sit at the top of the team, and wherever
// the app asks "is this person the HOD?" they count. Mirrors the engine's
// isHeadOfDepartment — keep every such check going through here.

type HierarchyLike =
  | {
      hierarchyRole?: string | null;
      actsAsHod?: boolean | null;
    }
  | null
  | undefined;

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

type TeamLeaderLike =
  | {
      hierarchyRole?: string | null;
      teamId?: { _id: string } | string | null;
      additionalTeamIds?: Array<{ _id: string } | string> | null;
    }
  | null
  | undefined;

const idOf = (v: { _id: string } | string): string =>
  typeof v === "string" ? v : v._id;

/**
 * Every team this person leads: their own team plus the extra teams a Manager
 * or Head of Department can also lead. Mirrors the engine's ledTeamIds.
 */
export function ledTeamIds(e: TeamLeaderLike): string[] {
  if (!e) return [];
  const ids: string[] = [];
  if (e.teamId) ids.push(idOf(e.teamId));
  if (
    e.hierarchyRole === "manager" ||
    e.hierarchyRole === "head_of_department"
  ) {
    for (const t of e.additionalTeamIds ?? []) if (t) ids.push(idOf(t));
  }
  return [...new Set(ids)];
}

export function leadsTeam(
  e: TeamLeaderLike,
  teamId: string | null | undefined,
): boolean {
  return !!teamId && ledTeamIds(e).includes(teamId);
}
