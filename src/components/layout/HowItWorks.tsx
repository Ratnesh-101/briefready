import {
  Check,
  ClipboardPaste,
  ListChecks,
  MessageCircle,
  Reply,
} from "../icons";

const STEPS = [
  {
    num: 1,
    title: "Paste",
    description:
      "Drop in a WhatsApp or email request. Contact masking runs locally and is best-effort.",
    Icon: ClipboardPaste,
  },
  {
    num: 2,
    title: "See what's confirmed",
    description:
      "Spot verified scope, vague wording, conflicts, and missing details.",
    Icon: ListChecks,
  },
  {
    num: 3,
    title: "Ask the client",
    description: "Copy numbered questions formatted cleanly for WhatsApp.",
    Icon: MessageCircle,
  },
  {
    num: 4,
    title: "Apply their reply",
    description: "Paste short codes like 1b 2a to update the brief to v2.",
    Icon: Reply,
  },
] as const;

const TRUST_ITEMS = [
  "Every confirmed point quotes the client",
  "Drafts stay in this browser; the preview text is sent for analysis",
  "Works without AI (rules fallback)",
] as const;

/**
 * Four-step workflow overview and verification trust row shown on the landing screen.
 */
export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="how-it-works"
      aria-labelledby="how-it-works-heading"
    >
      <div className="how-it-works-header">
        <h2 id="how-it-works-heading" className="text-h2 how-it-works-heading">
          How it works
        </h2>
      </div>

      <ol className="how-it-works-list">
        {STEPS.map(({ num, title, description, Icon }) => (
          <li key={num} className="card how-it-works-step">
            <div className="how-it-works-icon" aria-hidden="true">
              <Icon size={20} />
            </div>
            <h3 className="text-h3 how-it-works-title">{title}</h3>
            <p className="how-it-works-desc">{description}</p>
          </li>
        ))}
      </ol>

      <ul className="trust-row" aria-label="Trust guarantees">
        {TRUST_ITEMS.map((item) => (
          <li key={item} className="trust-item">
            <Check size={15} className="trust-check" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
