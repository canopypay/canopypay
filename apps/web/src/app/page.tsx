import { deployment } from '@canopypay/sdk';
import { redirect } from 'next/navigation';

/** The app opens on the demo organisation. */
export default function HomePage(): never {
  redirect(`/g/${deployment.guard}`);
}
