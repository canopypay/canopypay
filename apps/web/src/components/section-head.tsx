interface SectionHeadProps {
  id: string;
  step: string;
  title: string;
}

/** A numbered heading with the accent rule the landing uses for its captions. */
export function SectionHead({ id, step, title }: Readonly<SectionHeadProps>) {
  return (
    <div className="mb-6">
      <p className="flex items-center gap-3 text-sm text-soft">
        <span className="h-px w-12 bg-accent" />
        {step}
      </p>
      <h2 id={id} className="mt-2 font-serif text-4xl tracking-tight">
        {title}
      </h2>
    </div>
  );
}
