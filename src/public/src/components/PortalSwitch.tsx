export type Portal = "patient" | "hospital";

export function PortalSwitch({ active, onSelect }: { active: Portal; onSelect: (portal: Portal) => void }) {
  return (
    <nav className="portal-switch" aria-label="Portal switch">
      <button type="button" aria-selected={active === "patient"} onClick={() => onSelect("patient")}>
        Patient
      </button>
      <button type="button" aria-selected={active === "hospital"} onClick={() => onSelect("hospital")}>
        Hospital
      </button>
    </nav>
  );
}
