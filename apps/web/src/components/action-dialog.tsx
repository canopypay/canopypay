'use client';

import { useModal } from 'connectkit';
import { type ReactNode, useRef } from 'react';

import { useWallet } from '@/lib/use-wallet';

import { ActionForm, type ActionFormProps } from './action-form';

interface ActionDialogProps extends ActionFormProps {
  /** What the button does, for people who cannot see it. */
  label: string;
  /** What the button shows: a plus, or a word. */
  children: ReactNode;
  /** Marks the button as the next thing to do in a new organisation. */
  isNext?: boolean;
}

/** A small button that opens one action's form in a dialog. */
export function ActionDialog({
  label,
  children,
  isNext = false,
  ...form
}: Readonly<ActionDialogProps>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const account = useWallet();
  const { setOpen } = useModal();

  return (
    <>
      <button
        type="button"
        // The wallet picker cannot show above a modal dialog, so it comes first.
        onClick={() => {
          if (account === null) setOpen(true);
          else dialog.current?.showModal();
        }}
        aria-label={label}
        className="relative grid h-7 min-w-7 shrink-0 place-items-center rounded-full border border-line bg-panel px-2.5 text-xs text-soft hover:border-line-strong hover:text-ink"
      >
        {children}
        {isNext && (
          <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-red-500">
            <span className="sr-only">Next step</span>
          </span>
        )}
      </button>
      <dialog
        ref={dialog}
        aria-label={label}
        className="m-auto w-full max-w-sm bg-transparent text-ink backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label="Close"
            className="absolute top-4 right-4 grid size-7 place-items-center rounded-full text-soft hover:text-ink"
          >
            <span aria-hidden="true">&#10005;</span>
          </button>
          <ActionForm {...form} />
        </div>
      </dialog>
    </>
  );
}
