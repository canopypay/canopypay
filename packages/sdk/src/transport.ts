import { custom, http, type Transport } from 'viem';

const DEFAULT_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';
/**
 * Public RPC nodes prune logs after a few days and cap a query at 50,000 blocks. Canopy finds
 * agents, payees and proposals from the Guard's events since its deployment, so a log query the
 * node refuses is answered by the explorer's node, which keeps the whole history. The explorer
 * limits how often it may be asked, so it is the second choice and not the first.
 * ponytail: the explorer returns at most 1,000 logs per query; page it when a Guard gets there.
 */
const HISTORY_RPC_URL = 'https://eth-sepolia.blockscout.com/api/eth-rpc';
const RETRY = { retryCount: 6, retryDelay: 1500 };

/** Sepolia over HTTP, with `eth_getLogs` answered from full history when the node cannot. */
export function sepoliaTransport(rpcUrl: string = DEFAULT_RPC_URL): Transport {
  return (config) => {
    const rpc = http(rpcUrl, RETRY)(config);
    const history = http(HISTORY_RPC_URL, { retryCount: 2 })(config);
    return custom({
      async request(args: { method: string; params?: unknown }) {
        if (args.method !== 'eth_getLogs') return rpc.request(args as never);
        try {
          return await rpc.request(args as never);
        } catch {
          return history.request(args as never);
        }
      },
    })(config);
  };
}
