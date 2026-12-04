import { deployment } from '@canopypay/sdk';

import { Dashboard } from '@/components/dashboard';

export default function DemoPage() {
  return <Dashboard guard={deployment.guard} rootName={deployment.rootName} />;
}
