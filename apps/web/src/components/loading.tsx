/** Title and one line of purpose for a dashboard page. */
export function PageHead({ title, purpose }: Readonly<{ title: string; purpose: string }>) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-medium tracking-tight">{title}</h1>
      <p className="mt-1 text-soft">{purpose}</p>
    </header>
  );
}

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
