import { Github } from "../icons";

/**
 * Footer stating the privacy and verification model plus repository and section links.
 */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-meta">
          <p className="site-footer-credit">
            Built for TryHackingMe 2026 by Team Creed
          </p>
          <p className="site-footer-notice">
            AI proposes, code verifies. Nothing is stored on a server. Remove
            client names before pasting.
          </p>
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
