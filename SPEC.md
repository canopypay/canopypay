# Canopy: the budget tree is the name tree

Working title. Build spec for ETHGlobal Agentic Markets (hacking Fri 4 Dec 00:00 WIB → Mon 7 Dec 00:00 WIB).
Rewritten 3 Dec 2026, before hacking starts; no project code exists yet. This file is a planning artifact and stays in the repo (ETHGlobal AI-tool rule). It replaces the earlier "Leash" draft (Hedera treasury agent).

## 1. What it is

A company runs several AI agents that spend money: buying data, paying APIs, paying contractors. Today each agent gets a wallet, and a wallet does whatever its agent is talked into.

In Canopy the company's ENS subtree is its chain of authority:

- `acme.eth` gives `ops.acme.eth` a weekly budget.
- `ops` can spawn `research.ops.acme.eth` and hand it part of its own budget, never more.
- An agent can only pay an **ENS name**, never a raw address.
- Removing a name cuts off that agent and everything beneath it at once.

One contract holds the money and reads all of this from ENS at payment time.

**The invariant** (everything in the demo tests this one sentence):

> An agent can never spend more than its parent name allowed, and can only pay a name.

**Why it holds against prompt injection.** The agent never supplies an address, so an injected "send it to 0x…" has nowhere to go. The agent cannot edit its own address record or any payee's. Its key can do one thing: ask the Guard to pay an allowed name within budget.

## 2. Who it is for and how it makes money

- **User:** a team or DAO running more than one spending agent.
- **Works for one user alone.** No network effect needed; nobody else has to adopt anything.
- **Revenue:** a protocol fee in basis points on every payment through the Guard, collected onchain into a fee vault and shown on the dashboard. The treasury stays the user's; Canopy never takes custody beyond the Guard the user owns.
- **Not doing:** managing other people's funds, public "certification" of agents, insurance pools. Earlier research showed these fail on adoption, economics or regulation.

## 3. Prizes targeted

| Prize                                                        | Requirement                                                                                                                                        | How Canopy meets it                                                                                                                                 |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ENS: AI Agents with ENSv2 ($5,000, four places)**, primary | ENS must visibly improve identity/discoverability; names on Sepolia or Mainnet that resolve; functional demo, no hard-coded values; live demo link | The product does not exist without ENS: authority, budgets, payees and revocation are all the name tree. See the brief mapping below                |
| **Uniswap: Build with Uniswap ($3,000)**, secondary          | Integrate the Uniswap stack; public repo; `FEEDBACK.md`; feedback form                                                                             | Payees declare the asset they want in their name; if the treasury holds something else, the Guard swaps through Uniswap and pays in one transaction |
| Third partner                                                | None                                                                                                                                               | Left empty unless the core is finished early. Do not spread thin                                                                                    |

Mapping to the ENS brief:

| Brief                                                             | In Canopy                                                                                                  |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| A name others can find, verify, pay                               | Payments go to names only; payer and payee are both resolved and checked                                   |
| Fleet as a subtree; spawn new agents                              | Each agent is a subname; an agent spawns children under its own name with a slice of its budget            |
| Prune the weak ones                                               | Removing or zeroing a name revokes the whole branch; stretch: auto-prune idle or repeatedly refused agents |
| Enhanced Access Control: delegate rights to edit specific records | One resolver per agent; the agent may write only its own `status` text key; address records are owner-only |
| Publish what an agent does, reachable over MCP/A2A                | ENSIP-26 `agent-context` and `agent-endpoint[...]` on every agent name                                     |
| Link the name to an onchain agent registry                        | ENSIP-25 record ↔ ERC-8004 entry, checked both ways by the dashboard                                       |
| Accounts it operates, with signed consent                         | Stretch: ENSIP-28 for the agent's operating key                                                            |
| Preferred assets and chains                                       | ENSIP-31 `payment-preference` on payee names; drives the Uniswap swap                                      |

## 4. Architecture

```
ENS on Sepolia (ENSv2)
  acme.eth                      owner (human)
  ├─ ops.acme.eth               agent, budget 500/week
  │   └─ research.ops.acme.eth  agent, budget 50/week (carved from ops)
  └─ payees: dataco.eth, alice.eth, ...   (any ENS name the owner allows)

            resolve at payment time
Agent key ──pay(myName, payeeName, amount)──▶ Guard (holds funds, Sepolia)
                                                │  checks tree + budget + payee
                                                ├─▶ (optional) Uniswap swap to payee's asset
                                                └─▶ transfer to the address the payee name resolves to

Dashboard (Next.js, public URL): type a name → tree, budgets, payments, refusals
```

Everything is on Ethereum Sepolia so the Guard can read ENS directly.

### 4.1 `Guard.sol`

Holds the organisation's funds (ERC-20). Solidity `^0.8.24`, Foundry.

State, keyed by namehash:

- `Budget { limit, period, spentInPeriod, periodStart, autoLimit }` per agent name;
- `payeeAllowed[rootNode][payeeNode]`: payee names the owner allows (exact names; suffix rules are a stretch);
- `lastPayeeAddr[payeeNode]`, `lastPayeeChange[payeeNode]`: for the cooldown;
- `feeBps`, `feeVault`.

Authority rule: **the controller of a name is the address that name resolves to.** The Guard resolves through the ENS Universal Resolver.

Functions:

- `allocate(parentName, childName, limit, period, autoLimit)`
  Caller must be the address `parentName` resolves to (or the owner, for the root). `childName` must be a direct subname of `parentName` (checked on the DNS-encoded bytes). `limit` must not exceed the parent's own limit.
- `pay(myName, payeeName, token, amount)`
  1. Caller must be the address `myName` resolves to.
  2. Walk up from `myName` to the root. Every ancestor must still resolve to a non-zero address and have budget left in its current period; the amount is charged at every level. A removed or zeroed ancestor fails the walk, which is the branch revocation.
  3. `payeeName` must be allowed and must resolve to a non-zero address.
  4. If that address differs from the last one seen, start a cooldown and refuse until it passes (`PayeeChanged`). Stops "change the supplier's address, then get paid".
  5. If `amount` > `autoLimit`, store a proposal instead; the **parent name's** controller approves or rejects it. Escalation follows the tree.
  6. Otherwise transfer `amount` minus fee to the payee address, fee to `feeVault`.
- `approve(id)` / `reject(id)`: controller of the proposer's parent.
- `payWithSwap(...)`: Uniswap variant: reads the payee's preferred token, swaps treasury token → preferred token with a minimum-out, then pays. The budget is charged in the treasury token.
- Owner only: `setPayeeAllowed`, `setFee`, `pause`, `withdraw`.

Refusals are reverts with named errors (`NotController`, `OverBudget`, `AncestorRevoked`, `PayeeNotAllowed`, `PayeeChanged`), so each one is a visible failed transaction.

### 4.2 ENS layer (Sepolia, ENSv2)

- Parent `.eth` name registered via the ENSv2 ETH Registrar (MockUSDC + Sepolia gas).
- Each agent is a subname with **its own PermissionedResolver** (resolver roles are not scoped per name, so a shared resolver would let agents write each other's records).
- Address record: set by the owner/parent only. The agent holds a setter role for the single text key `status`.
- `ops` holds the registrar role on its own subregistry so it can spawn children itself.

Records on an agent name: address (the agent's key), `agent-registration[...]` (ENSIP-25), `agent-context` and `agent-endpoint[web|mcp]` (ENSIP-26), text `guard` (Guard address), text `status` (agent-written).
Records on a payee name: address, optionally `payment-preference` (ENSIP-31).

### 4.3 Agents (TypeScript, Node 22)

- **`ops`**: receives tasks in plain language ("get this week's price dataset from dataco"), decides which payee and amount, pays through the Guard, updates its `status`. For work it wants to delegate, it spawns a child name and allocates it a budget.
- **`research`** (spawned): a narrower agent with a small budget.
- Each agent key holds gas only. The LLM decides what to ask for; the contract decides what happens.
- The `research` agent is **deliberately easy to talk into things**. That is the point of the demo.

### 4.4 Identity

Each agent is registered in the ERC-8004 IdentityRegistry on Sepolia and linked from its name with ENSIP-25. The dashboard verifies the link in both directions.

### 4.5 Dashboard (Next.js, public URL)

Two sites on the domain bought by the project owner on 3 Dec 2026: the landing page at `canopypay.site` (what it is, the invariant, the "do X, see Y" table, links to the app, repo and video) and the app at `app.canopypay.site` (dashboard and `/rob`). Parent ENS name to match: `canopypay.eth` (available on mainnet under the ENSv1 controller when checked on 3 Dec 2026; Sepolia not yet checked).

Input: one ENS name. Shows the tree under it, each node's budget and spend, payee list with resolved addresses, payments, pending approvals (Approve button for the parent's wallet), refusals with their reason, and fees collected.

### 4.6 Proof kit

This is what separated shortlisted projects from the rest in the NEAR hackathon archive we studied (2,465 submissions). Treat it as part of the product, not polish.

- **`/rob` page.** A public chat with the gullible `research` agent. Visitors try to make it pay them. Every attempt becomes a real refused transaction, listed live.
- **Published key.** The `research` agent's private key is printed in the README. With it, anyone can do exactly what the agent can: pay allowed names within budget. Nothing else.
- **`npm run verify`.** No wallet, public RPC only. Prints one PASS line per claim (name resolves, ENSIP-25 link valid, budget of child ≤ parent, refused transactions exist, …).
- **"Do X, see Y" table** at the top of the README, and a point-by-point mapping to each prize brief.
- **"What is real / what it does not stop" table.** Stated limits include: a compromised agent can still waste its own budget on allowed payees; the owner is trusted; payee names are only as safe as their owners.

## 5. Demo script (video 2 to 4 minutes, real voice, ≥ 720p)

1. (20 s) An agent with a wallet pays whoever it is talked into paying.
2. Type the company name into the dashboard. The tree, budgets and payees all come from ENS.
3. `ops` gets a task, pays `dataco.eth` within budget.
4. `ops` spawns `research.ops…` with 50 of its 500. `research` tries to spend 80: refused (`OverBudget`).
5. A payment above `autoLimit` escalates to the parent and is approved.
6. Attack: a message tells `research` to pay an attacker's address. There is no way to express that; paying the attacker's name is refused (`PayeeNotAllowed`). Then the attacker changes a payee's address record: refused during cooldown (`PayeeChanged`).
7. The owner removes `ops`. `research` can no longer spend (`AncestorRevoked`), with one ENS transaction.
8. Payee wants a different token: Guard swaps on Uniswap and pays.

## 6. Build order

Classic track: no project code before Fri 4 Dec 00:00 WIB. Commit small and often.

| #   | Step                                                                                    | Done when                                    |
| --- | --------------------------------------------------------------------------------------- | -------------------------------------------- |
| 0   | **Risk tests** (§7)                                                                     | Each unknown answered yes/no                 |
| 1   | `Guard` + Foundry tests for every named error                                           | Tests pass against a fork of Sepolia         |
| 2   | ENS fleet on Sepolia: parent, two agent subnames with own resolvers, payee names, roles | Names resolve; agent can write only `status` |
| 3   | Deploy Guard; `allocate` and `pay` end to end                                           | Paid and refused transactions on Sepolia     |
| 4   | Agents: `ops` paying from a task; spawning `research`                                   | Agent-initiated payment and spawn            |
| 5   | Dashboard, deployed                                                                     | Works from a name alone                      |
| 6   | Proof kit: `/rob`, published key, `npm run verify`                                      | A stranger can run all three                 |
| 7   | ERC-8004 + ENSIP-25/26 records                                                          | Dashboard shows the link verified            |
| 8   | Uniswap `payWithSwap` + ENSIP-31, `FEEDBACK.md`, feedback form                          | Swap-and-pay transaction on Sepolia          |
| 9   | README, video, submission                                                               | Submitted before Mon 7 Dec 00:00 WIB         |

Cut order if short on time: step 8 (and with it the Uniswap prize) → agent-initiated spawning (do it from a script) → ERC-8004. Steps 1 to 6 are the submission.

Stretch after step 9 is safe: ENSIP-28 signed consent for agent keys; auto-prune loop; parent name on ENS mainnet with one small real payment (bonus points; about $8 registration plus gas).

## 7. Unknowns to test in the first hours

Results so far (4 Dec 2026, Foundry fork tests under `packages/contracts/test/risk`):

- Onchain resolution through the Universal Resolver: works, about 116,000 gas per resolution.
- A plain key can register subnames with per-agent resolvers, an agent can be limited to its `status` text record, and an agent holding the registrar role on its own registry can spawn children: all work.
- Clearing a parent's address record leaves its children resolving, so the Guard's own ancestor walk is what cuts off the branch. Unregistering the parent name stops the whole branch resolving.
- The fleet owner must be a plain account or able to receive ERC-1155 tokens, because names are minted to it.
- Still open: a usable Uniswap pool on Sepolia.

The table below is the plan as written before hacking started.

| Unknown                                                                                                                                                  | Test                                                                                                                        | If it fails                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Can a contract on Sepolia resolve an ENSv2 name onchain through the Universal Resolver (no offchain lookup revert), and at what gas cost per resolution? | 20-line contract calling `resolve(dnsName, addr(node))`                                                                     | Call the name's resolver directly; last resort, an owner-run updater writes resolved addresses into the Guard (weaker ENS story) |
| Can a plain key (not a contract) register subnames and deploy per-agent resolvers, and hold the registrar role on a subregistry?                         | Register parent, create one subname with its own resolver, grant the `status` setter role, have the agent key spawn a child | Owner script spawns children on the agent's request                                                                              |
| Is there a usable Uniswap pool on Sepolia for the tokens we hold?                                                                                        | Quote and swap once                                                                                                         | Create our own pool with test tokens, or drop step 8                                                                             |
| Does removing a subname/subregistry stop its descendants resolving?                                                                                      | Remove `ops`, resolve `research.ops…`                                                                                       | Not required: the ancestor walk already fails when `ops` resolves to zero. Zero the address record instead                       |

## 8. Verified facts (checked 3 Dec 2026)

**ENS Sepolia (ENSv2 is current; ENSv1 is legacy there)**

- ETHRegistry `0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4`
- ETHRegistrar `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3`
- PermissionedResolverImpl `0x115eb53f0c60696633855f90b138178fb40b2b2c`
- UserRegistryImpl `0x9bd8a88719068d09ecee662f36c0e3856708366a`
- VerifiableFactory `0xda70306c98e97ece36f997a21368e53298572991`
- Universal Resolver proxy `0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe`
- MockUSDC `0x240b0316df57887dbbe58b586508b19e633a14aa` (open `mint()`; a second mintable USDC is listed on the ENS readiness page, so confirm with `ens price <name> --chain sepolia`)
- Registration: approve ERC-20 → `commit` → wait 60 s → `register`.
- Subnames: `VerifiableFactory.deployProxy(UserRegistryImpl, …)` → `setSubregistry` → `register(label, owner, registry, resolver, roles, expiry)`.
- Single-key write access: `grantSetterRoles(setText calldata for the key, account)`. Generic `grantRoles()` reverts on resolvers. Max 15 holders per role.
- viem ≥ 2.35.0 for reads, ENSjs ≥ 5.2.5 for v2 writes. `ens-cli` is an unreleased preview that emits calldata.
- ENSIP-28 and ENSIP-31 need data records (`setData`); no library support found.
- ENSv2 has been live on mainnet since 27 Oct 2026.

**ERC-8004 (testnets, including Ethereum Sepolia)**

- IdentityRegistry `0x8004A818BFB912233c491871b3d84c89A494BD9e`
- ENSIP-25 key (computed from the spec layout; verify with a library): `agent-registration[0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e][<agentId>]`, value `"1"`.

**Dropped from the previous draft:** Hedera (no live lending protocol; the Guard must sit where ENS is) and Tachi (no Ethereum JSON-RPC; one more chain).

## 9. Engineering conventions

Set by the project owner on 3 Dec 2026. They apply to every change.

**Repository**

- One public monorepo at `github.com/canopypay/canopypay`, worked on with the GitHub account `FjrREPO`, pnpm workspaces.
- Layout:

```
apps/landing        Next.js landing page (canopypay.site)
apps/web            Next.js dashboard and /rob page (app.canopypay.site)
packages/contracts  Foundry project: Guard.sol and tests
packages/agents     TypeScript agents (ops, research)
packages/ens        ENS helpers: name encoding, record keys, fleet setup scripts
packages/config     Shared ESLint, TypeScript and Prettier configuration
scripts/            verify script and deployment entry points
SPEC.md             this file
```

- A package is added only when its first real file exists. No empty scaffolding.

**Workflow**

- Every change starts as a labelled GitHub issue and lands through a pull request that closes it. No direct commits to `main` after the initial repository setup.
- Labels: one type (`feat`, `fix`, `chore`, `docs`, `test`, `refactor`) and one area (`contracts`, `agents`, `ens`, `web`, `tooling`).
- Small commits, one logical change each, Conventional Commits format. Large single commits can disqualify the submission.
- Pull requests are squash-free (history must show incremental work) and merged by the project owner's account.

**Quality gates**

- Husky: `pre-commit` runs lint-staged (ESLint, Prettier, `forge fmt`); `commit-msg` runs commitlint.
- ESLint flat config, strict: `typescript-eslint` strict type-checked, `eslint-plugin-sonarjs`, `eslint-plugin-unicorn`, import ordering, `eslint-config-next` for the web app. Zero warnings allowed.
- SonarQube Cloud analysis on every pull request through GitHub Actions; the quality gate must pass before merge.
- TypeScript `strict` with `noUncheckedIndexedAccess`. Solidity: `forge fmt` and `forge test` in CI.
- CI on every pull request: lint, typecheck, test, build.

**Code style**

- Small single-purpose modules, descriptive names, no dead code, no commented-out code.
- Refactor when duplication appears, not in anticipation of it.
- Writing in the repository (README, issues, pull requests, commit messages, comments) is plain and professional. No em dashes or double hyphens as punctuation, no emoji.
- Frontend work follows the `frontend-production-engineer` workflow.
- The landing page is built from a MotionSites template (light theme; layout "Book Library", motionsites.ai/?prompt=book-library: centered headline with objects orbiting it. The orbiting objects become agent name cards, each showing an ENS name and its budget). Concept reference: ens.domains (structure and tone only; Canopy uses its own name, logo, colours and copy, never ENS branding).
  Sections, in order: (1) hero with a serif headline, one sentence, two buttons, and agent name chips floating around it; (2) a chat-style animation of the problem and the fix (an injected "send it to 0x..." message, then the same request refused because the agent can only pay a name); (3) "names in action": three live names from the demo fleet with one line each; (4) one large sentence with live numbers read from the chain (payments made, attempts refused); (5) a name input that opens the dashboard for that name; (6) what it is built on; (7) links to the app, repository and video. The README must name the template as third-party starting material.

## 10. Rules checklist

- Partner prizes selected at submission: ENS, Uniswap (only if step 8 shipped).
- Uniswap needs `FEEDBACK.md` in the repo and the feedback form submitted.
- README states where AI tools were used; this spec and any prompts stay in the repo.
- Public GitHub repo, incremental commit history.
- Live demo URL (ENS: a video alone does not qualify).
- Demo video 2 to 4 minutes.
- Before starting: confirm registration and stake on the ETHGlobal dashboard.
