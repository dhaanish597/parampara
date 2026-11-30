/** Pulse placeholder block. Compose several to mimic the final layout. */
export function Skeleton({ className = "h-20" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-shimmer rounded-2xl bg-surface-soft ring-1 ring-line ${className}`} />;
}
