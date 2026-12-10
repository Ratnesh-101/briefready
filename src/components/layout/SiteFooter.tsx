/**
 * Footer stating the privacy and verification model plus repository link.
 */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>
        AI proposes, code verifies. Nothing is stored on a server. Remove client
        names before pasting.{" "}
        <a
          href="https://github.com/Ratnesh-101/briefready"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
      </p>
    </footer>
  );
}
