const STEPS = [
  { num: 1, text: "Paste" },
  { num: 2, text: "Review what's confirmed" },
  { num: 3, text: "Ask the client" },
  { num: 4, text: "Apply their reply" },
] as const;

/**
 * Quiet four-step overview shown on the initial empty intake screen.
 */
export function HowItWorks() {
  return (
    <section className="how-it-works" aria-labelledby="how-it-works-heading">
      <h2 id="how-it-works-heading" className="how-it-works-heading">
        How it works
      </h2>
      <ol className="how-it-works-list">
        {STEPS.map((item) => (
          <li key={item.num} className="how-it-works-step">
            <span className="how-it-works-num" aria-hidden="true">
              {item.num}
            </span>{" "}
            <span className="how-it-works-text">{item.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
