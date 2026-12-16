import type { ChecklistItem, ChecklistStatus } from "../core/checklist";
import { StatusDot, type StatusDotKind } from "./marks";

type ChecklistViewProps = {
  checklist: ChecklistItem[];
};

const STATUS_META: Record<
  ChecklistStatus,
  { label: string; className: string; dotKind: StatusDotKind }
> = {
  confirmed: { label: "Confirmed", className: "badge-confirmed", dotKind: "confirmed" },
  unclear: { label: "Unclear", className: "badge-unclear", dotKind: "unclear" },
  missing: { label: "Missing", className: "badge-missing", dotKind: "missing" },
  not_checked: { label: "Not checked", className: "badge-not-checked", dotKind: "not_checked" },
};

export function ChecklistView({ checklist }: ChecklistViewProps) {
  return (
    <section
      className="card checklist-section"
      aria-labelledby="checklist-heading"
    >
      <h2 id="checklist-heading" className="pane-title">
        Scope checklist
      </h2>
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
              <span className={`badge status-label ${meta.className}`}>
                <StatusDot kind={meta.dotKind} />
                <span className="badge-label">{meta.label}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
