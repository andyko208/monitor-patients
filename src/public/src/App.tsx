import { useCallback, useEffect, useState } from "react";
import { PortalSwitch, type Portal } from "./components/PortalSwitch.js";
import { PatientView } from "./components/patient/PatientView.js";
import { HospitalView } from "./components/hospital/HospitalView.js";
import { useDashboard } from "./hooks/useDashboard.js";

function initialPortal(): Portal {
  if (typeof window === "undefined") return "patient";
  return new URLSearchParams(window.location.search).get("view") === "hospital" ? "hospital" : "patient";
}

function resolveSessionId(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("sessionId") || localStorage.getItem("latestSessionId");
}

export function App() {
  const [portal, setPortal] = useState<Portal>(initialPortal);
  const dashboard = useDashboard();

  // PatientView stays mounted across toggles so an in-progress check-in survives a
  // portal switch; visibility is driven by the `hidden` attribute (CSS hides it).
  useEffect(() => {
    document.body.classList.toggle("hospital-mode", portal === "hospital");
  }, [portal]);

  const showHospital = useCallback(() => {
    setPortal("hospital");
    void dashboard.load(resolveSessionId());
  }, [dashboard]);

  const onSelect = useCallback(
    (next: Portal) => {
      if (next === "hospital") showHospital();
      else setPortal("patient");
    },
    [showHospital],
  );

  // Deep-link: ?view=hospital loads the dashboard on first mount.
  useEffect(() => {
    if (initialPortal() === "hospital") void dashboard.load(resolveSessionId());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="ambient-glow" />
      <PortalSwitch active={portal} onSelect={onSelect} />
      <PatientView hidden={portal !== "patient"} />
      <HospitalView model={dashboard.model} error={dashboard.error} hidden={portal !== "hospital"} />
    </>
  );
}
