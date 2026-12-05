'use client';

import { useModal } from 'connectkit';
import { useRef } from 'react';
import type { Address } from 'viem';

import { useWallet } from '@/lib/use-wallet';

import { ActionForm } from './action-form';

interface AddAgentProps {
  guard: Address;
  /** The name the new agent goes under. */
  parentName: string;
  /** The wallet that name resolves to, the only one that may add below it. */
  controller: Address;
}

/** A plus beside a name that opens the form for adding an agent below it. */
export function AddAgent({ guard, parentName, controller }: Readonly<AddAgentProps>) {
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
        aria-label={`Add an agent under ${parentName}`}
        className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-panel text-soft hover:border-line-strong hover:text-ink"
      >
        <span aria-hidden="true">+</span>
      </button>
      <dialog
        ref={dialog}
        aria-label={`Add an agent under ${parentName}`}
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
          <ActionForm
            action="agent"
            guard={guard}
            rootName={parentName}
            owner={controller}
            agents={[]}
            payees={[]}
          />
        </div>
      </dialog>
    </>
  );
}
