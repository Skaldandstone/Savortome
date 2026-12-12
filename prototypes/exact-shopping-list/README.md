# Savortome shopping list in Exact

An offline comparison of the current shopping-list clients and one Exact screen. Open the list, check an ingredient, or uncheck it in the basket. **Simulate a failed save** rejects the next change. The screen moves the ingredient immediately, restores it on rejection, and saves acknowledged changes across relaunches.

The four ingredients come from `fixture.json`. The fixture generator calls Savortome’s `groupByAisle` and `formatAmount`, so all three clients use the same quantities and aisle rules. A 450 ms local acknowledgement stands in for the server. The prototype requires no account or grocery-provider connection.

## Comparison results

Tested December 11, 2026 against [Savortome main at abf335f](https://github.com/Skaldandstone/Savortome/tree/abf335fbdbde2093c5b7d84291d066a75782fc9a). The web comparison ran in Chromium. The Android comparison used the same API 35 emulator for the current React Native screen in Expo Go and the standalone Exact APK.

| Behavior | Current web | Current Android | Exact web | Exact Android |
| --- | --- | --- | --- | --- |
| Produce, Dairy & eggs, Pantry appear in order | Pass | Pass | Pass | Pass |
| Acknowledged check and uncheck move Bananas | Pass | Pass | Pass | Pass |
| Rejected Milk check restores the item | Pass | Milk stayed checked despite the error | Pass | Pass |
| Checking Milk again after rollback succeeds | Pass | First check still appeared saved | Pass | Pass |

We also ran the web probe against the local `codex/food-support-expansion` checkout at `1994341`. That version keeps Milk unchecked while the request is pending, reports an unconfirmed change on rejection, and accepts a manual retry. Main and Exact show the pending check immediately and undo it on rejection. The mobile shopping-list source matches between the two revisions.

Both Exact hosts also restored a previously accepted basket after relaunch and preserved it after a rejected uncheck. Chromium supported Space to toggle the focused checkbox. The comparison covers local save behavior and programmatic accessibility. Physical-device use, spoken screen-reader output, sign-in, and the live shopping API are outside this test.

## Run the prototype

Use Bun 1.4.2 and an [Expo Exact checkout](https://github.com/expo/exact) at `7fdeb616b6670b0822ca693bec2df2beaed8c82e`. Set `EXACT` to that checkout. On Windows, apply `tools/windows-sdk.patch` to that revision with `git -C <exact-checkout> apply <absolute-path-to-patch>`. It fixes path matching in the web bundler and cache invalidation during a build.

From this directory, with the Exact toolchain installed:

```sh
bun tools/generate-fixture.ts --check
bun exact.mjs web
```

For Android, start an emulator and set `ANDROID_SERIAL` to its ADB serial. Use `bun exact.mjs android --run` to build and open the app. The package ID is `com.skaldandstone.savortome.shoppingprototype`.

## Repeat the comparison

```sh
bun exact.mjs verify
bun exact.mjs verify android
```

The Contract tests exercise grouped rows, acknowledged and rejected changes, retry, and restoration after relaunch. The two checkbox event handlers support both native change events and press activation. The pending-write guard accepts a single update per gesture.

For the current clients, install the dependencies from the Savortome root with `pnpm install --frozen-lockfile`. The comparison mounts the production web list and hook in Chromium and the production mobile screen and hook in Expo Go. The local transport accepts checking and unchecking Bananas, rejects the first Milk write, and accepts the next. This exercises the clients’ own error handling.

| Comparison | Command from this directory |
| --- | --- |
| Current web | `node tools/comparison/web.mjs`. To compare another checkout with its dependencies installed, pass its repository root as the first argument. |
| Current Android | `node tools/comparison/android.mjs`, then open `exp://127.0.0.1:18087` in Expo Go SDK 57 using `adb -s <serial> reverse tcp:18087 tcp:18087` |
| Inspect Android checkbox names, states and rollback | With a fresh list on screen, run `python tools/comparison/android-probe.py --client current --serial <serial> --out .exact/comparison/current`. Use `--client exact` and a separate output directory for the prototype. |
| Inspect the Exact release in Chromium | Run `bun exact.mjs web-build --out dist`, serve `dist` on loopback, then run `node tools/comparison/web-probe.mjs <local-url>`. |

The Chromium probes accept a `CHROME` environment variable pointing to an installed browser. If Exact reports `EPERM` removing an old Chromium test profile on Windows, start the verifier with a fresh `XDG_CACHE_HOME`. This SDK accepts a slash-rooted path on the working drive, such as `/Users/<user>/AppData/Local/ExactVerify/run-2`.

The Android probe accepts `--adb` if ADB is outside `PATH`. It saves an accessibility XML file for each checkpoint and a screenshot of the rejected save.
