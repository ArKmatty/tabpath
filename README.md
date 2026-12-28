# TabPath

Tab through a page, get a Playwright test that checks where focus goes.

A small **prototype** browser extension (Chromium, Manifest V3). No server, no tracking, nothing leaves your browser.

![Numbered focus path drawn on a page](screenshot.png)

```ts
await page.keyboard.press('Tab');
await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeFocused();
```

## Try it

1. Download this repo.
2. Open `edge://extensions` or `chrome://extensions`, enable developer mode, "Load unpacked", pick the `extension/` folder.
3. Reload the page you want to test, click the TabPath icon, use Tab, Shift+Tab, Enter, Space, Escape and arrows, click the icon again, copy the test.

## Limits

- No iframes, shadow DOM, page navigation or typed text.
- Elements without an accessible name fall back to CSS selectors (the test says so in a `WARNING` comment).
- Accessible names are computed with a simplified algorithm.
- The number for the last focused element appears on the next key press.
- Tested on Edge only.

## Check

```sh
npm install
npm run check
```

Needs Microsoft Edge. It records paths, runs the exported tests (they must pass), then runs them on deliberately broken pages (they must fail).

MIT license.
