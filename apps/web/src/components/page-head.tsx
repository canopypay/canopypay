/** Title and one line of purpose for a dashboard page. */
export function PageHead({ title, purpose }: Readonly<{ title: string; purpose: string }>) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-medium tracking-tight">{title}</h1>
      <p className="mt-1 text-soft">{purpose}</p>
    </header>
  );
}

export function Loading() {
  return (
    <p className="text-soft" role="status">
      Reading from Sepolia…
    </p>
  );
}
