<p align="center"><img src="apps/web/public/logo-192.png" alt="Canopy logo" width="96" height="96"></p>

# Canopy

**The budget tree is the name tree.** Canopy lets an organisation give its AI agents money without giving them a wallet. Each agent is an ENS name, each name has a budget carved from the name above it, and one contract, the Guard, pays out only as that tree allows.

Built for ETHGlobal Agentic Markets. Live on Ethereum Sepolia with ENSv2.

**Live demo:** [canopypay.site](https://canopypay.site) (landing), [app.canopypay.site](https://app.canopypay.site) (the fleet, read from the chain) and [app.canopypay.site/rob](https://app.canopypay.site/rob) (talk an agent into overspending and watch the Guard refuse).

## The invariant

> An agent can never spend more than the name above it allowed, and it can only pay a name.

The Guard keeps no list of who is in charge. It reads ENS at the moment of payment: the controller of a name is the address that name resolves to. Remove a name and the whole branch below it stops spending.

## Check it yourself

No wallet, no keys, nothing sent. Every attack is simulated against the live contract.

```sh
pnpm install
pnpm verify
```

```
PASS  canopypay.eth names its Guard in ENS
PASS  the protocol fee is capped at 1%
PASS  ops.canopypay.eth cannot spend more than canopypay.eth allows
PASS  ops.canopypay.eth cannot pay a name that is not allowed
PASS  ops.canopypay.eth cannot pay more than its budget
PASS  a stranger cannot pay as ops.canopypay.eth
PASS  ops.canopypay.eth cannot raise its own budget
PASS  research.ops.canopypay.eth cannot spend more than ops.canopypay.eth allows
...
```

## Do this, see that

| Do this                                               | See that                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------- |
| `ops` pays `dataco.canopypay.eth` 25 USDC             | Paid. Charged to `ops` and to `canopypay.eth`                   |
| `ops` pays `vitalik.eth` 1 USDC                       | Refused: the payee name is not on the allow list                |
| `ops` pays 900 USDC                                   | Refused: over budget                                            |
| `ops` pays 150 USDC, above its automatic limit of 100 | Stored as a proposal for the controller of the name above       |
| `ops` pays `dataco` 12 USDC with a swap               | `dataco` receives 0.00388 WETH; `ops` is charged 12 USDC        |
| `ops` spawns `research.ops.canopypay.eth` with 50     | A new name with a budget carved from the budget of `ops`        |
| `ops` tries to give a helper 9,000                    | Refused: a child cannot be given a larger limit than its parent |
| `research` pays 5 USDC                                | Paid. Charged at three levels: research, ops and the root       |

Every row above was run on Sepolia. The first paid and the first refused transaction are recorded in [`packages/contracts/deployments/sepolia.json`](packages/contracts/deployments/sepolia.json).

## How ENS is used

ENS is the chain of authority, not a label on top of one.

- **Identity and control.** An agent is a name. Whoever the name resolves to may spend its budget. Nothing else is checked.
- **Hierarchy.** `research.ops.canopypay.eth` spends from `ops.canopypay.eth`, which spends from `canopypay.eth`. A payment is charged at every level on the way up.
- **Delegation.** An agent holds the registrar role in the registry of its own name, so it can create helpers below itself and nowhere else.
- **Payees are names.** Agents pay ENS names, never raw addresses. When a payee's address record changes, the new address is unpayable until it has been noted and has stayed the same for a cooldown.
- **Revocation.** Unregister a name and its branch stops resolving. Clear its address and the Guard's walk up the tree cuts the branch off.
- **Agent identity.** Each agent is registered in the ERC-8004 IdentityRegistry with its own key and linked from its name with an ENSIP-25 record. The link is checked in both directions, and the registry entry must be owned by the address the name resolves to.
- **Discovery.** The root name carries a `guard` text record with the address of its Guard.

## How Uniswap is used

A payee can ask to be paid in a different token than the treasury holds. The Guard then swaps on Uniswap v3 and the payee receives its token in the same transaction, while the agent's budget is charged in the treasury token at every level.

- `payWithSwap`: [`packages/contracts/src/Guard.sol`](packages/contracts/src/Guard.sol#L87), with the call to SwapRouter02 `exactInputSingle` at [line 107](packages/contracts/src/Guard.sol#L107)
- The payee's token and pool fee tier are pinned by the owner: `setPayeeToken` in [`packages/contracts/src/guard/Payees.sol`](packages/contracts/src/guard/Payees.sol#L72). An agent cannot choose the token
- A minimum amount out protects the price; when the swap returns less, the call reverts and nothing is charged
- Fork tests against the live router, position manager and WETH: [`packages/contracts/test/integration/PayWithSwap.t.sol`](packages/contracts/test/integration/PayWithSwap.t.sol)
- On Sepolia `dataco.canopypay.eth` prefers WETH. The first swap payment, 12 USDC for 0.00388 WETH, is recorded as `paidWithSwap` in the deployment file
- Notes for the Uniswap team: [`FEEDBACK.md`](FEEDBACK.md)

## Use it for your own name

Anyone can start an organisation on Sepolia; nothing is specific to `canopypay.eth`.

- In the browser: [app.canopypay.site/new](https://app.canopypay.site/new). Pick a name, confirm two transactions about a minute apart, and you own `<name>.eth` and a Guard with a test treasury. The page then opens your dashboard at `/g/<guard address>`, where you add agents and payees, pay as an agent and approve proposals with your wallet.
- From a terminal: `FOUNDER_PRIVATE_KEY=0x... pnpm launch <name>`.

Both go through `GuardFactory` (`0xbA5F4496e5F631414fFA7C3aCDA6Ebb90b4B55Ce`), which registers the name on ENSv2, creates the Guard and hands ownership to the caller. It keeps no role on what it creates. Testnet only: it pays the registration and fills the treasury by minting the test token. `canopy-selfserve-2.eth` was started this way and its agent has paid its payee.

## Live deployment (Sepolia)

| What      | Where                                                  |
| --------- | ------------------------------------------------------ |
| Guard     | `0xE8B23FD668180B46B37b2501d89E0B78f4153055`           |
| Root name | `canopypay.eth`                                        |
| Agents    | `ops.canopypay.eth`, `research.ops.canopypay.eth`      |
| Payee     | `dataco.canopypay.eth`                                 |
| Token     | Test USDC `0x240B0316dF57887DBBE58B586508B19e633A14AA` |

## What is real and what is not

| Part                                  | State                                                             |
| ------------------------------------- | ----------------------------------------------------------------- |
| Guard contract                        | Deployed, 54 tests, with fork tests on live ENSv2 and Uniswap     |
| Names, budgets, payments, refusals    | Real transactions on Sepolia                                      |
| Agent tools (pay, budget, spawn)      | Run on Sepolia with the agents' own keys                          |
| Agent reasoning with a language model | Run end to end on Sepolia: one paid, one refused in a single task |
| Dashboard                             | Live at app.canopypay.site, reads the chain for any Guard         |
| Approving proposals from the browser  | Not built yet; approval works on the contract                     |
| Swap payments through Uniswap v3      | Real swap on Sepolia through a test pool we created and seeded    |
| Money                                 | Test USDC with open minting. No real funds anywhere               |

What the Guard does not stop: an agent wasting its budget on an allowed payee, an owner who allows a bad payee, or a compromised owner key. It limits how much can go wrong and to whom money can go; it does not judge whether a purchase was wise.

## Repository

```
apps/web             Dashboard (Next.js 16): the fleet and every payment attempt
apps/indexer         Indexer (Ponder): keeps every Factory and Guard log and serves them back
packages/contracts   Guard and its modules (Foundry), deployment script, fork tests
packages/sdk         TypeScript: read the fleet, pay, spawn, decode refusals, verify
packages/agents      Agents with pay, swap, budget and spawn tools, on an OpenAI-compatible model router
packages/config      Shared ESLint, Prettier and TypeScript configuration
SPEC.md              The specification the project was built from
```

The Guard is one deployed contract composed of three modules: `EnsAuthority` (who controls a name), `Budgets` (how much a name may spend) and `Payees` (which names may be paid).

## Run it

Requires Node 24, pnpm 10 and Foundry.

```sh
pnpm install
pnpm verify        # check the live deployment
pnpm test          # TypeScript tests
pnpm lint          # strict ESLint, zero warnings
```

Contracts, from `packages/contracts`: `forge test`.

Dashboard, from `apps/web`: `pnpm dev`.

Indexer, from `apps/indexer`: `pnpm dev`, then set `INDEXER_URL=http://127.0.0.1:42069` for the dashboard. Public nodes drop logs after a few days, so the dashboard asks the indexer for logs first and a node only when the indexer is not ready. The indexer answers `eth_getLogs` in the shape a node uses, so the SDK reads the same way from either.

An agent, from `packages/agents`: copy `.env.example` to `.env`, fill it in, then `pnpm agent "buy this week's price dataset from dataco.canopypay.eth for 20 USDC"`.

## How this was built

This project was built during the hackathon with AI assistance. Claude (Anthropic), through Claude Code, wrote most of the code and documentation under the direction and review of the team, working from [`SPEC.md`](SPEC.md). Commits made with its help carry a `Co-Authored-By` line.

The landing page follows the layout and motion of the MotionSites "The Toy Vault" (card tunnel) template, with its own cards, copy and colours drawn in the browser; the walking figure is the template's hosted model. Its source is not kept in this repository. Third-party code: OpenZeppelin Contracts, forge-std, viem, Next.js and Zod. The Guard talks to the ENSv2 contracts deployed on Sepolia by ENS Labs; none of their code is copied here.

## License

MIT
