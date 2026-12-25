import React from "react";

const svgProps = (props) => ({
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  // Square caps and mitred joins: instrument-panel look rather than soft UI icons
  strokeWidth: 1.75,
  strokeLinecap: "square",
  strokeLinejoin: "miter",
  "aria-hidden": true,
  ...props,
});

export const PlayIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />
  </svg>
);

export const PauseIcon = (props) => (
  <svg {...svgProps(props)}>
    <rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none" />
    <rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none" />
  </svg>
);

export const ResetIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <path d="M3 4v5h5" />
  </svg>
);

export const StopwatchIcon = (props) => (
  <svg {...svgProps(props)}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2" />
    <path d="M10 2h4" />
  </svg>
);

export const TagIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
    <circle cx="7.5" cy="7.5" r="1.5" />
  </svg>
);

// Tag pad: a spanning button grid, mirrors what the Tags page edits
export const GridIcon = (props) => (
  <svg {...svgProps(props)}>
    <rect x="3.5" y="3.5" width="10" height="10" />
    <rect x="16" y="3.5" width="4.5" height="4.5" />
    <rect x="16" y="10.5" width="4.5" height="3" />
    <rect x="3.5" y="16" width="4.5" height="4.5" />
    <rect x="10.5" y="16" width="10" height="4.5" />
  </svg>
);

export const ShirtIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M8.5 4L3 7l2 5 2.5-1v9h9v-9l2.5 1 2-5-5.5-3a3.5 3.5 0 0 1-7 0z" />
  </svg>
);

export const UserIcon = (props) => (
  <svg {...svgProps(props)}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);

export const MailIcon = (props) => (
  <svg {...svgProps(props)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 7l9 6 9-6" />
  </svg>
);

export const XIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
);

export const DownloadIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M12 3v12" />
    <path d="M7 10l5 5 5-5" />
    <path d="M5 21h14" />
  </svg>
);

export const ArchiveIcon = (props) => (
  <svg {...svgProps(props)}>
    <rect x="3" y="4" width="18" height="5" rx="1" />
    <path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" />
    <path d="M10 13h4" />
  </svg>
);

export const SearchIcon = (props) => (
  <svg {...svgProps(props)}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
);

export const PencilIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
    <path d="M13.5 6.5l4 4" />
  </svg>
);

export const SunIcon = (props) => (
  <svg {...svgProps(props)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2.5M12 19v2.5M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2.5 12H5M19 12h2.5M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
  </svg>
);

export const MoonIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </svg>
);

// Outline when off, filled when on
export const StarIcon = ({ filled, ...props }) => (
  <svg {...svgProps(props)}>
    <path d="M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.8l6-.7z" fill={filled ? "currentColor" : "none"} />
  </svg>
);

export const PlusIcon = (props) => (
  <svg {...svgProps({ strokeWidth: 2.5, ...props })}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const MinusIcon = (props) => (
  <svg {...svgProps({ strokeWidth: 2.5, ...props })}>
    <path d="M5 12h14" />
  </svg>
);

export const ShareIcon = (props) => (
  <svg {...svgProps(props)}>
    <path d="M12 15V3.5M7.5 7.5L12 3l4.5 4.5" />
    <path d="M5 11v9.5h14V11" />
  </svg>
);
