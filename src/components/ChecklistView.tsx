import type { ChecklistItem, ChecklistStatus } from "../core/checklist";

type ChecklistViewProps = {
  checklist: ChecklistItem[];
};

const STATUS_META: Record<
  ChecklistStatus,
  { label: string; className: string }
> = {
  confirmed: { label: "Confirmed", className: "badge-confirmed" },
  unclear: { label: "Unclear", className: "badge-unclear" },
  missing: { label: "Missing", className: "badge-missing" },
  not_checked: { label: "Not checked", className: "badge-not-checked" },
};

export function ChecklistView({ checklist }: ChecklistViewProps) {
  return (
    <section className="card" aria-labelledby="checklist-heading">
      <h2 id="checklist-heading">Scope checklist</h2>
      <ul className="checklist">
        {checklist.map((item) => {
          const meta = STATUS_META[item.status];
          const values = item.points.map((p) => p.value).join("; ");

          return (
            <li key={item.decision} className="checklist-row">
              <div className="checklist-main">
                <span className="checklist-title">{item.title}</span>
                {values && <span className="checklist-values">{values}</span>}
              </div>
              <span className={`badge ${meta.className}`}>{meta.label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
