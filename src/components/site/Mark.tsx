/*
 * Retriq mark: a retry loop (an open ring with an arrow head) around a short receipt with a torn edge. Drawn for this
 * project; the favicon and share images use the same shapes.
 */
export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <path d="M26.5 12.2A11 11 0 1 0 27 18.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M27.8 6.6 26.9 12.6 21 11.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11.6 10h8.8v12.2l-1.47-1.1-1.47 1.1-1.46-1.1-1.47 1.1-1.47-1.1-1.46 1.1z" fill="currentColor" />
    </svg>
  );
}
