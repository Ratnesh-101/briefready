import { Github } from "../icons";

export type SiteFooterProps = {
  buildHash?: string;
  buildDate?: string;
};

/**
 * Footer stating the privacy and verification model plus repository, section links,
 * and build version stamp.
 */
export function SiteFooter({ buildHash, buildDate }: SiteFooterProps) {
  const rawHash =
    buildHash ??
    (typeof __APP_BUILD_HASH__ !== "undefined" ? __APP_BUILD_HASH__ : "");
  const rawDate =
    buildDate ??
    (typeof __APP_BUILD_DATE__ !== "undefined" ? __APP_BUILD_DATE__ : "");

  const hash = rawHash.trim() || "dev";
  const date = rawDate.trim() || new Date().toISOString().slice(0, 10);
  const buildStamp = `build ${hash} - ${date}`;

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-meta">
          <p className="site-footer-credit">
            Built for TryHackingMe 2026 by Team Creed
          </p>
          <p className="site-footer-notice">
            AI proposes, code verifies. BriefReady saves drafts in this browser.
            To analyse, it sends the text in the preview to its analysis service.
            Contacts, IDs, names, and addresses are masked by browser rules
            (best-effort); anything unmasked is included.
          </p>
          <p className="site-footer-build text-micro">{buildStamp}</p>
        </div>

        <nav className="site-footer-links" aria-label="Footer navigation">
          <a href="#how-it-works" className="site-footer-link">
            How it works
          </a>
          <a
            href="https://github.com/Ratnesh-101/briefready"
            target="_blank"
            rel="noreferrer"
            className="site-footer-link"
          >
            <Github size={15} />
            <span>GitHub</span>
          </a>
        </nav>
      </div>
    </footer>
  );
}
