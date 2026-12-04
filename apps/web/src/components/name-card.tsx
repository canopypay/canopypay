import type { ReactNode } from 'react';

/** Solid pastel panels; the ink is dark enough to read on the tint and on white. */
export const CARD_TONES = {
  blue: { tint: '#cfe0e8', ink: '#0b5c94' },
  pink: { tint: '#f3d3e0', ink: '#a3245f' },
  lilac: { tint: '#ddd3f0', ink: '#4f37a8' },
  green: { tint: '#d3e8d6', ink: '#17703d' },
  cream: { tint: '#f1e6d6', ink: '#8a4e1e' },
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
  const { tint, ink } = CARD_TONES[tone];
  const pill = { background: 'rgb(255 255 255 / 0.6)', color: ink };
  return (
    <article
      className="flex h-full flex-col rounded-md p-6 text-[#16202a]"
      style={{ background: tint }}
    >
      <div className="flex items-start justify-between gap-4">
        <p className="rounded-full px-3 py-1 text-sm font-medium" style={pill}>
          {kicker}
        </p>
        <div className="rounded-md bg-white/70 p-2.5 shadow-sm">
          <Identicon seed={bubble} ink={ink} />
        </div>
      </div>
      {/* The title has the full width, so a long label wraps only when it must. */}
      <h3 className="mt-2 text-3xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]">
        {title}
      </h3>
      <p
        className="mt-3 max-w-full self-start rounded-sm px-2.5 py-1 font-mono text-sm font-semibold [overflow-wrap:anywhere] text-white"
        style={{ background: ink }}
      >
        {bubble}
      </p>
      {children}
    </article>
  );
}
