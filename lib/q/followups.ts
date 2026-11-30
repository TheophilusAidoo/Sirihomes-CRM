import "server-only";
import type { Tx } from "../db";

export const FU_TABS: Record<string, string> = { today: "Today's", upcoming: "Upcoming", overdue: "Overdue", completed: "Completed", missed: "Missed", history: "All History" };

export function fuTabWhere(tx: Tx, tab: string) {
  switch (tab) {
    case "today": return tx`f.status = 'pending' and f.due_at >= now() and f.due_at < (current_date + interval 1 day)`;
    case "upcoming": return tx`f.status = 'pending' and f.due_at >= (current_date + interval 1 day)`;
    case "overdue": return tx`f.status = 'pending' and f.due_at < now()`;
    case "completed": return tx`f.status = 'completed'`;
    case "missed": return tx`f.status = 'missed'`;
    default: return tx`true`;
  }
}

