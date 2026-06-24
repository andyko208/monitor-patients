import { useCallback, useState } from "react";
import { getDashboard } from "../lib/api.js";
import { mapDashboard, type DashboardViewModel } from "../lib/dashboard/mapReadModel.js";

const MISSING_SESSION = "Missing sessionId. Open this view with ?view=hospital&sessionId=<sessionId>.";

// Loads and maps the hospital dashboard read model. Error strings are preserved
// verbatim from the prototype.
export function useDashboard() {
  const [model, setModel] = useState<DashboardViewModel | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (sessionId: string | null) => {
    if (!sessionId) {
      setError(MISSING_SESSION);
      setModel(null);
      return;
    }
    try {
      const view = await getDashboard(sessionId);
      setModel(mapDashboard(view));
      setError(null);
    } catch (e) {
      setError(`Unable to load dashboard: ${(e as Error).message}`);
      setModel(null);
    }
  }, []);

  return { model, error, load };
}
