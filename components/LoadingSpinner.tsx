export default function LoadingSpinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="spinner-thin" aria-hidden="true" />
      <div className="text-base text-ld-text2">{label ?? "Generating..."}</div>
    </div>
  );
}
