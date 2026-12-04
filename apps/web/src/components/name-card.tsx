import type { ReactNode } from 'react';

/** One pastel per kind of name. `tint` reads on the dark panel, `ink` reads on the tint. */
export const CARD_TONES = {
  blue: { tint: '#7cc4f5', ink: '#0b5c94' },
  pink: { tint: '#f58fbd', ink: '#a3245f' },
  lilac: { tint: '#b49cff', ink: '#4f37a8' },
  green: { tint: '#7fdc9c', ink: '#17703d' },
  cream: { tint: '#f0c088', ink: '#8a4e1e' },
} as const;

export type CardTone = keyof typeof CARD_TONES;

const GRID = 5;

function hash(text: string): number {
  let value = 2_166_136_261;
  for (const character of text) {
    value = Math.imul(value ^ (character.codePointAt(0) ?? 0), 16_777_619);
  }
  return value >>> 0;
}

/** A mirrored five by five pixel mark derived from the text, the same on every render. */
function Identicon({ seed, ink }: Readonly<{ seed: string; ink: string }>) {
  const bits = hash(seed);
  return (
    <div aria-hidden="true" className="grid size-9 shrink-0 grid-cols-5 gap-px">
      {Array.from({ length: GRID * GRID }, (_, index) => {
        const column = index % GRID;
        const row = Math.floor(index / GRID);
        const isOn = ((bits >> (row * 3 + Math.min(column, GRID - 1 - column))) & 1) === 1;
        return <span key={index} style={{ background: ink, opacity: isOn ? 1 : 0.13 }} />;
      })}
    </div>
  );
}

interface NameCardProps {
  tone: CardTone;
  kicker: string;
  title: string;
  /** Shown in the bubble, as an ENS name is on the landing. */
  bubble: string;
  children?: ReactNode;
}

export function NameCard({ tone, kicker, title, bubble, children }: Readonly<NameCardProps>) {
  const { tint } = CARD_TONES[tone];
  return (
    <article className="flex h-full flex-col rounded-2xl border border-line bg-panel p-6">
      <div className="flex items-start justify-between gap-4">
        <p className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-soft">{kicker}</p>
        <Identicon seed={bubble} ink={tint} />
      </div>
      <h3 className="mt-2 text-2xl font-medium tracking-tight [overflow-wrap:anywhere]">{title}</h3>
      <p
        className="mt-2 max-w-full self-start rounded-lg px-2 py-0.5 font-mono text-sm [overflow-wrap:anywhere]"
        style={{ background: `${tint}26`, color: tint }}
      >
        {bubble}
      </p>
      {children}
    </article>
  );
}
