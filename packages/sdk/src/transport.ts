import { custom, http, type Transport } from 'viem';

const DEFAULT_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';
/**
 * Public RPC nodes prune logs after a few days and cap a query at 50,000 blocks. Canopy finds
 * agents, payees and proposals from the Guard's events since its deployment, so log queries go
 * to the explorer's node, which keeps the whole history.
 * ponytail: the explorer returns at most 1,000 logs per query; page it when a Guard gets there.
 */
const LOGS_RPC_URL = 'https://eth-sepolia.blockscout.com/api/eth-rpc';
const RETRY = { retryCount: 6, retryDelay: 1500 };

/** Sepolia over HTTP, with `eth_getLogs` served from full history. */
export function sepoliaTransport(rpcUrl: string = DEFAULT_RPC_URL): Transport {
  return (config) => {
    const rpc = http(rpcUrl, RETRY)(config);
    const logs = http(LOGS_RPC_URL, { retryCount: 1 })(config);
    return custom({
      async request(args: { method: string; params?: unknown }) {
        if (args.method !== 'eth_getLogs') return rpc.request(args as never);
        try {
          return await logs.request(args as never);
        } catch {
          // The plain node still answers for recent blocks when the explorer is down.
          return rpc.request(args as never);
        }
      },
    })(config);
  };
}
