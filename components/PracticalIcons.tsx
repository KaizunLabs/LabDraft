export function IconDocument({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M8 4h6l4 4v12a1 1 0 01-1 1H8a1 1 0 01-1-1V5a1 1 0 011-1z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M14 4v4h4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 12h6M9 16h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function IconLayers({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 4l8 4-8 4-8-4 8-4zM4 14l8 4 8-4M4 18l8 4 8-4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconPlus({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function IconClipboard({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="8" y="4" width="10" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M6 8H5a1.5 1.5 0 00-1.5 1.5v10A1.5 1.5 0 005 21h10a1.5 1.5 0 001.5-1.5V19"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function IconUpload({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 16V6m0 0l-3.5 3.5M12 6l3.5 3.5M5 18h14"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Programming Lab mode badge — code brackets. */
export function IconCodeBrackets({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 6l-5 6 5 6M15 6l5 6-5 6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** General Practical Lab mode badge — a lab flask. */
export function IconFlask({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M10 3h4M10 3v6l-5.5 9.5A1.5 1.5 0 005.8 21h12.4a1.5 1.5 0 001.3-2.5L14 9V3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M8 15h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Code Studio mode badge — a terminal/editor window. */
export function IconTerminalWindow({ className = "" }: { className?: string }) {
  return (
    <svg width="20" height="20" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3.5" y="5" width="17" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.5 9h17" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M7 13.5l2 1.5-2 1.5M11 16.5h2.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconInput({ className = "" }: { className?: string }) {
  return (
    <svg width="16" height="16" className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 7l4 5-4 5M11 17h7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
