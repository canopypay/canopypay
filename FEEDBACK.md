# Feedback for the Uniswap team

Canopy pays ENS names from a shared treasury under budgets. We used Uniswap v3 so a payee can be paid in the token it prefers: the Guard contract calls SwapRouter02 `exactInputSingle` and the payee receives the output directly. The integration is in [`packages/contracts/src/Guard.sol`](packages/contracts/src/Guard.sol#L87) and is tested against the live Sepolia contracts in [`packages/contracts/test/integration/PayWithSwap.t.sol`](packages/contracts/test/integration/PayWithSwap.t.sol).

## What worked well

- The v3 deployment reference lists the Sepolia addresses in one table, and they were correct. We checked each on chain before use.
- A fork test against the real router, position manager and WETH worked on the first attempt. Being able to create a pool, add liquidity and swap inside one Foundry test made the integration quick to trust.
- `exactInputSingle` with a recipient is exactly the shape a contract paying a third party needs: no intermediate transfer and one external call.

## What cost us time

- **Creating a pool on Sepolia needs about 34.6 million gas today.** The simulation in our tools reported far less, the first transaction ran out of gas at a 6 million limit, and the revert carried no data, so nothing pointed at gas as the cause. A note in the deployment reference about current pool creation cost on Sepolia would have saved an hour.
- **No test token pair with liquidity that a new project can rely on.** Our treasury token is a test USDC with open minting that another protocol deployed, so no pool existed. We created and seeded our own. A documented faucet token pair with standing liquidity on Sepolia would remove this step for hackathon teams.
- **Computing `sqrtPriceX96` by hand.** For two tokens with different decimals we computed the starting price in a separate script and pasted the constant into Solidity. A small documented helper, or a worked example for a 6 decimal against an 18 decimal token, would help.
- **SwapRouter and SwapRouter02 take different structs.** `ExactInputSingleParams` has a `deadline` in one and not in the other. Sepolia only has SwapRouter02, while many examples online use the older struct. The reference could state this difference next to the Sepolia addresses.

## What we did not use, and why

- **Uniswap v4.** The PoolManager is deployed on Sepolia and a hook that enforces a budget during the swap is an interesting fit. We chose v3 because a single router call was enough for paying a name, and we had limited time to audit a hook.
- **The Uniswap API.** Our swap starts inside a contract that holds the funds and enforces the budget, so the route has to be fixed on chain. A quote from the API to set the minimum amount out is a natural next step for the agent side.

## Wishes

- A minimal, audited "swap and pay a recipient" example contract in the docs, for v3 and v4.
- Custom errors, or at least revert strings, on the position manager's pool creation path.
