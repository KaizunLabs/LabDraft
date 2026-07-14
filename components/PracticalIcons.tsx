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
