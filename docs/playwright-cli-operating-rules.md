# Playwright CLI Operating Rules

These rules are for future `playwright-cli` runs against the local ecommerce testbed at `http://127.0.0.1:5175`.

## Core rules

1. Treat snapshot refs as ephemeral.
   Re-run `playwright-cli snapshot` after every navigation, reload, or successful state-changing action before using a ref again.

2. Do not reuse refs across pages or checkout steps.
   Refs like `e44` or `e97` are only valid for the snapshot they came from. A ref from Step 3 is not safe to use on Step 4.

3. Prefer one named persistent session per user role.
   Use separate sessions for anonymous, customer, and VIP work. Do not mix roles in one session.

4. After a state-changing action, verify with state or UI before taking the next step.
   For this app, check one of:
   - `playwright-cli localstorage-list`
   - `playwright-cli snapshot`
   - `playwright-cli --raw eval "..."`

5. Do not infer click failure from an old snapshot.
   A click may have worked even if the last printed snapshot still shows pre-click UI. Always re-snapshot or inspect storage.

## Reliable interaction patterns

1. For ordinary clicks, use current refs from the latest snapshot.
   Example: `playwright-cli -s=store-customer click e39`

2. For important controls, prefer stable test IDs when available.
   This app exposes `data-testid` hooks and `playwright-cli` resolves many refs to them anyway.
   Examples:
   - `getByTestId('add-to-cart-wireless-headset')`
   - `getByTestId('checkout-step-1-next')`
   - `getByTestId('place-order-button')`

3. If a ref click is ambiguous, inspect the generated selector or use explicit evaluation.
   Safe fallback:

   ```bash
   playwright-cli -s=store-customer --raw eval "async () => {
     document.querySelector('[data-testid=\"add-to-cart-wireless-headset\"]').click();
     await new Promise(r => setTimeout(r, 100));
     return localStorage.getItem('demo-cart');
   }"
   ```

4. For checkout transitions, verify the step after clicking.
   Example:

   ```bash
   playwright-cli -s=store-customer --raw eval "JSON.stringify({
     step: document.body.innerText.match(/Step \d of 4/)?.[0]
   })"
   ```

## Session rules

1. Recommended session names:
   - `store-map` for anonymous browsing
   - `store-customer` for `customer@example.com`
   - `store-vip` for `vip@example.com`

2. If a session looks closed but the browser still exists, run:

   ```bash
   playwright-cli list
   playwright-cli attach "store-vip"
   ```

3. If state becomes confusing, reset the app and re-open the session target page.
   Use `/reset` in an anonymous session to clear demo state.

## Validation rules for this app

1. Basket state lives in `localStorage` under `demo-cart`.

2. Auth state lives in `localStorage` under `demo-session`.

3. Useful checks:

   ```bash
   playwright-cli -s=store-customer localstorage-list
   playwright-cli -s=store-customer console
   playwright-cli -s=store-customer snapshot
   ```

4. Expected route behavior:
   - `/vip` requires role `vip`
   - `/orders` requires login
   - `/checkout` is a 4-step flow: Basket, Shipping, Payment, Review

## Practical workflow

1. Open the page in the right named session.
2. Snapshot.
3. Act using current refs or a stable test ID.
4. Snapshot again.
5. Verify storage for basket or auth changes.
6. Only then continue to the next action.

## Known failure modes from prior runs

1. Clicking with stale refs can target the wrong element after a page transition.
   Example: a stale ref intended for `Place order` instead clicked part of the totals block.

2. Conclusions can be wrong when switching rapidly between multiple sessions.
   Always confirm which session you are inspecting before reading basket or order state.

3. A successful click can be mistaken for a failure if you inspect old UI output.
   Re-snapshot before diagnosing.
