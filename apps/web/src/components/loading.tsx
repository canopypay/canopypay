/** Placeholder blocks while a page reads the chain. */
export function Loading() {
  return (
    <div role="status" aria-label="Reading from Sepolia" className="grid gap-3">
      <div className="h-24 animate-pulse rounded-2xl bg-white/5" />
      <div className="h-24 animate-pulse rounded-2xl bg-white/5 [animation-delay:150ms]" />
      <div className="h-24 animate-pulse rounded-2xl bg-white/5 [animation-delay:300ms]" />
    </div>
  );
}
