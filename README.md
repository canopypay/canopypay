# Canopy

**The budget tree is the name tree.** Canopy lets an organisation give its AI agents money without giving them a wallet. Each agent is an ENS name, each name has a budget carved from the name above it, and one contract, the Guard, pays out only as that tree allows.

Built for ETHGlobal Agentic Markets. Live on Ethereum Sepolia with ENSv2.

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
- **Discovery.** The root name carries a `guard` text record with the address of its Guard.

## Live deployment (Sepolia)

| What      | Where                                                  |
| --------- | ------------------------------------------------------ |
| Guard     | `0xA0FcC55310AFBDC6b1C024406DD22B16150B158c`           |
| Root name | `canopypay.eth`                                        |
| Agents    | `ops.canopypay.eth`, `research.ops.canopypay.eth`      |
| Payee     | `dataco.canopypay.eth`                                 |
| Token     | Test USDC `0x240B0316dF57887DBBE58B586508B19e633A14AA` |

## What is real and what is not

| Part                                 | State                                                      |
| ------------------------------------ | ---------------------------------------------------------- |
| Guard contract                       | Deployed, 48 tests including fork tests against live ENSv2 |
| Names, budgets, payments, refusals   | Real transactions on Sepolia                               |
| Agent tools (pay, budget, spawn)     | Run on Sepolia with the agents' own keys                   |
| Agent reasoning with Claude          | Written, not yet run end to end                            |
| Dashboard                            | Reads the live chain; not yet deployed to a public address |
| Approving proposals from the browser | Not built yet; approval works on the contract              |
| Money                                | Test USDC with open minting. No real funds anywhere        |

What the Guard does not stop: an agent wasting its budget on an allowed payee, an owner who allows a bad payee, or a compromised owner key. It limits how much can go wrong and to whom money can go; it does not judge whether a purchase was wise.

## Repository

```
apps/web             Dashboard (Next.js 16): the fleet and every payment attempt
packages/contracts   Guard and its modules (Foundry), deployment script, fork tests
packages/sdk         TypeScript: read the fleet, pay, spawn, decode refusals, verify
packages/agents      Agents on the Claude API with pay, budget and spawn tools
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

An agent, from `packages/agents`: copy `.env.example` to `.env`, fill it in, then `pnpm agent "buy this week's price dataset from dataco.canopypay.eth for 20 USDC"`.

## How this was built

This project was built during the hackathon with AI assistance. Claude (Anthropic), through Claude Code, wrote most of the code and documentation under the direction and review of the team, working from [`SPEC.md`](SPEC.md). Commits made with its help carry a `Co-Authored-By` line.

Third-party code: OpenZeppelin Contracts, forge-std, viem, Next.js and the Anthropic SDK. The Guard talks to the ENSv2 contracts deployed on Sepolia by ENS Labs; none of their code is copied here.

## License

MIT
