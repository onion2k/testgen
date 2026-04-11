# Playwright CLI Checklist

Quick checklist for future `playwright-cli` mapping and journey runs against `http://127.0.0.1:5175`.

## Before starting

- Use named persistent sessions:
  - `store-map`
  - `store-customer`
  - `store-vip`
- Reset demo state if needed:
  - open `/reset` in the anonymous session
- Open the target page in the correct session
- Run `snapshot` before interacting

## During a run

- Re-snapshot after every navigation
- Re-snapshot after every meaningful click
- Never reuse refs from an old snapshot
- Prefer `data-testid` selectors for critical controls
- Confirm session identity before drawing conclusions
- Validate basket/auth changes with `localstorage-list`

## For checkout flows

- Confirm current step before clicking `Next`
- After each step transition, verify the step number again
- On review, check subtotal, shipping, and total before placing the order
- After placing the order, confirm the order reference is visible
- Visit `/orders` and verify the new order appears

## If something looks wrong

- Check whether the ref came from an older snapshot
- Re-run `snapshot`
- Inspect `localStorage`
- Check `playwright-cli list`
- Reattach with `playwright-cli attach "<session-name>"` if needed
- Use a direct `--raw eval` click on a stable selector as fallback

## Fast commands

```bash
playwright-cli -s=store-customer snapshot
playwright-cli -s=store-customer localstorage-list
playwright-cli list
playwright-cli attach "store-vip"
```
