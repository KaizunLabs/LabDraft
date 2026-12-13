export type PageBackgroundVariant =
  | "home"
  | "code-studio"
  | "practical-welcome"
  | "practical-bulk-method"
  | "practical-bulk-form"
  | "practical-single";

function RegistrationMark({ className }: { className: string }) {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" className={`absolute ${className}`} aria-hidden="true">
      <path d="M13 0v26M0 13h26" stroke="currentColor" strokeWidth="1" />
      <circle cx="13" cy="13" r="6" stroke="currentColor" strokeWidth="1" fill="none" />
    </svg>
  );
}

export default function PageBackground({ variant = "home" }: { variant?: PageBackgroundVariant }) {
  return (
    <div
      className="bg-ambient pointer-events-none fixed inset-0 z-0 overflow-hidden bg-ld-bg"
      data-variant={variant}
      aria-hidden="true"
    >
      <div className="bg-engineering-grid absolute inset-0" />
      <div className="bg-paper-fade absolute inset-x-0 top-0 h-[75vh]" />
      <div className="registration-marks absolute inset-x-0 top-0 h-[62vh]">
        <RegistrationMark className="left-5 top-24 md:left-10" />
        <RegistrationMark className="right-5 top-24 md:right-10" />
        <RegistrationMark className="bottom-6 left-5 md:left-10" />
        <RegistrationMark className="bottom-6 right-5 md:right-10" />
      </div>
    </div>
  );
}
