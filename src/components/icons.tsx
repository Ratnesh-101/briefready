import type { SVGProps } from "react";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  size?: number;
};

function createSvgProps(size: number, props: Omit<IconProps, "size">) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    ...props,
  };
}

export function CheckCircle({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function HelpCircle({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" />
    </svg>
  );
}

export function AlertCircle({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  );
}

export function MinusCircle({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h8" />
    </svg>
  );
}

export function Wave({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M2 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0" />
    </svg>
  );
}

export function Arrows({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="m17 3 4 4-4 4" />
      <path d="M3 7h18" />
      <path d="m7 21-4-4 4-4" />
      <path d="M21 17H3" />
    </svg>
  );
}

export function Lock({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <rect width="16" height="10" x="4" y="11" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export function Sun({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

export function Moon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

export function Copy({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <rect width="13" height="13" x="9" y="9" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function Check({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function ChevronDown({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function X({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function Sparkles({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
      <path d="M20 3v4" />
      <path d="M22 5h-4" />
    </svg>
  );
}

export function Send({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" />
      <path d="m21.854 2.147-10.94 10.939" />
    </svg>
  );
}

export function Github({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

export function ClipboardPaste({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M15 2H9a1 1 0 0 0-1 1v2c0 .6.4 1 1 1h6c.6 0 1-.4 1-1V3c0-.6-.4-1-1-1Z" />
      <path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2M16 4h2a2 2 0 0 1 2 2v2M11 14h10" />
      <path d="m17 10 4 4-4 4" />
    </svg>
  );
}

export function ListChecks({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="m3 17 2 2 4-4" />
      <path d="m3 7 2 2 4-4" />
      <path d="M13 6h8" />
      <path d="M13 12h8" />
      <path d="M13 18h8" />
    </svg>
  );
}

export function MessageCircle({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    </svg>
  );
}

export function Reply({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <polyline points="9 17 4 12 9 7" />
      <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
    </svg>
  );
}

export function Edit({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" />
    </svg>
  );
}

export function Search({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export function Info({ size = 16, ...props }: IconProps) {
  return (
    <svg {...createSvgProps(size, props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function Spinner({ size = 16, className, ...props }: IconProps) {
  const mergedClassName = className ? `icon-spin ${className}` : "icon-spin";
  return (
    <svg {...createSvgProps(size, { ...props, className: mergedClassName })}>
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}
