import { custom, fallback, http, type Transport } from 'viem';

const DEFAULT_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';
/** Asked when the first node does not answer, so one public endpoint failing is not an outage. */
const BACKUP_RPC_URL = 'https://sepolia.gateway.tenderly.co';
/**
 * Canopy finds agents, payees and proposals from the Guard's events since its deployment, and
 * public nodes prune logs after a few days and cap a query at 50,000 blocks. So a log query is
 * answered, in this order, by the Canopy indexer when one is given, then two nodes, then the
 * explorer's node, which keeps the whole history but limits how often it may be asked.
 * ponytail: the explorer returns at most 1,000 logs per query; page it when a Guard gets there.
 */
const EXPLORER_RPC_URL = 'https://eth-sepolia.blockscout.com/api/eth-rpc';
const RETRY = { retryCount: 2, retryDelay: 800 };
/** A log source that fails is skipped at once: the next one is the retry. */
const ONE_TRY = { retryCount: 0, timeout: 4000 };

/**
 * Sepolia over HTTP. `logsUrl` is the indexer's `eth_getLogs` endpoint; without it, or when it
 * does not answer, logs come from the node and then from the explorer.
 */
export function sepoliaTransport(rpcUrl: string = DEFAULT_RPC_URL, logsUrl?: string): Transport {
  return (config) => {
    const rpc = fallback([http(rpcUrl, RETRY), http(BACKUP_RPC_URL, RETRY)])(config);
    const logSources = [
      ...(logsUrl === undefined ? [] : [http(logsUrl, ONE_TRY)(config)]),
      http(rpcUrl, ONE_TRY)(config),
      http(BACKUP_RPC_URL, ONE_TRY)(config),
      http(EXPLORER_RPC_URL, { retryCount: 2 })(config),
    ];
    /** Asks each source in turn until one answers; throws what the last one threw. */
    const askFrom = async (position: number, args: never): Promise<unknown> => {
      const source = logSources[position];
      if (source === undefined) throw new Error('No log source');
      try {
        return await source.request(args);
      } catch (error) {
        if (position === logSources.length - 1) throw error;
        return askFrom(position + 1, args);
      }
    };
    return custom(
      {
        request: (args: { method: string; params?: unknown }) =>
          args.method === 'eth_getLogs' ? askFrom(0, args as never) : rpc.request(args as never),
      },
      // Each source above already retries as much as it should.
      { retryCount: 0 },
    )(config);
  };
}
