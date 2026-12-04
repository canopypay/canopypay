import type { ReactNode } from 'react';

/** The pastel panels of the landing's wall cards, with inks dark enough for white text. */
export const CARD_TONES = {
  blue: { background: '#cfe0e8', ink: '#0b6aa3' },
  pink: { background: '#f3d3e0', ink: '#a82f68' },
  lilac: { background: '#ddd3f0', ink: '#5a40b0' },
  green: { background: '#d3e8d6', ink: '#17703d' },
  cream: { background: '#f1e6d6', ink: '#8a4e1e' },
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
    <div aria-hidden="true" className="grid size-14 shrink-0 grid-cols-5 gap-0.5">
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
  const { background, ink } = CARD_TONES[tone];
  return (
    <article className="flex h-full flex-col rounded-2xl p-6 text-[#16202a]" style={{ background }}>
      <div className="flex items-start justify-between gap-4">
        <p className="font-mono text-xs font-semibold tracking-wider uppercase">{kicker}</p>
        <Identicon seed={bubble} ink={ink} />
      </div>
      {/* The title has the full width, so a long label wraps only when it must. */}
      <h3 className="mt-3 font-serif text-4xl leading-none tracking-tight [overflow-wrap:anywhere]">
        {title}
      </h3>
      <p
        className="mt-5 max-w-full self-start rounded-md px-3 py-1.5 font-mono text-sm font-semibold [overflow-wrap:anywhere] text-white"
        style={{ background: ink }}
      >
        {bubble}
      </p>
      {children}
    </article>
  );
}
