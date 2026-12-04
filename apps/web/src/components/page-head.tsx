/** Title and one line of purpose for a dashboard page. */
export function PageHead({ title, purpose }: Readonly<{ title: string; purpose: string }>) {
  return (
    <header className="mb-8">
      <h1 className="font-serif text-5xl leading-none tracking-tight sm:text-6xl">{title}</h1>
      <p className="mt-3 text-soft">{purpose}</p>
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
