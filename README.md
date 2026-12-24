# GMC OnStar for Homebridge

[![Stable npm release](https://img.shields.io/npm/v/homebridge-gmc-onstar/latest?label=npm%20stable&logo=npm&color=cb3837)](https://www.npmjs.com/package/homebridge-gmc-onstar)
[![Homebridge 2 compatible](https://img.shields.io/badge/Homebridge-2.x-491f59?logo=homebridge&logoColor=white)](#what-you-need)
[![Node.js 22, 24, and 26](https://img.shields.io/badge/Node.js-22%20%7C%2024%20%7C%2026-339933?logo=nodedotjs&logoColor=white)](#what-you-need)
[![CI](https://github.com/2isMoreThan1/homebridge-gmc-onstar/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/2isMoreThan1/homebridge-gmc-onstar/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Start, stop, lock, and unlock your OnStar-equipped GMC Sierra from Apple Home. Tested with a **2025 Sierra** on **Homebridge 2.6.0** using GM's SMS sign-in.

[Set up on Docker](#install-and-connect-on-docker) · [Sign-in guide](docs/authentication.md) · [Switch from the old plugin](#switching-from-homebridge-onstar-dev)

![The Sierra Start, Stop, Lock, and Unlock switches in Homebridge Accessories](assets/sierra-controls.png)

*The four Sierra controls in Homebridge's Accessories tab.*

## What you need

- A GM account, your Sierra's 17-character VIN, and an OnStar plan with remote commands. Confirm that the commands you want work in myGMC first.
- Homebridge 1.8+ or 2.x on Linux or macOS, including the official Linux Docker image. The platform supports one vehicle per Homebridge instance.
- Node.js 22.12+, 24, or 26. Homebridge 2.6 requires Node.js 22.20+ when using the 22.x line. [Homebridge Node.js requirements](https://github.com/homebridge/homebridge/wiki/How-To-Update-Node.js)

## Install and connect on Docker

You can complete setup from a single Homebridge Terminal session inside the container. Complete GM’s email or text verification to save a session for Homebridge. Chromium is used for sign-in.

1. **Install the plugin.** Open **Plugins** in Homebridge, search for `homebridge-gmc-onstar`, and select **Install**. Open **Terminal** (`>_`) in the left sidebar.
2. **Set up your private credentials.** Create `/homebridge/gmc-onstar/credentials.json` and enter your myGMC username, password, and VIN. [Create and edit the credentials file](docs/authentication.md#create-the-private-credentials-file)
3. **Sign in to GM.** Set up the browser, then run sign-in in the background so you can stay in the same Terminal. [Install Chromium and Xvfb](docs/authentication.md#install-chromium-and-xvfb) · [Start GM sign-in](docs/authentication.md#start-sign-in-in-the-background)
4. **Enter the code GM sends.** The sign-in guide includes copy-and-paste commands for the SMS screen. Wait for **GM sign-in completed**. [Enter and submit the code](docs/authentication.md#enter-and-submit-the-verification-code)
5. **Check the connection.** Run the command below. After it prints **OnStar vehicle connection verified**, set **Private credentials file** in the plugin settings to `/homebridge/gmc-onstar/credentials.json`. Save and restart Homebridge.

```bash
/homebridge/node_modules/.bin/gmc-onstar-check inspect --state-dir /homebridge/gmc-onstar
```

Open **Accessories** in Homebridge to find the four Sierra switches. If your bridge is paired with Apple Home, the switches should also appear there.

For a build from source, see [Install a local tarball](docs/authentication.md#install-a-local-tarball).

## Sign in on a host with a desktop

Use a private directory inside your Homebridge storage, outside the plugin directory and any source repository. Run the tools as the same operating-system user as Homebridge:

```sh
gmc-onstar-setup --state-dir /absolute/homebridge/storage/gmc-onstar
gmc-onstar-install-browser --state-dir /absolute/homebridge/storage/gmc-onstar
```

The setup command creates a private credential template, a generated device ID, and a token directory. Edit the template locally to supply your account username, password, and vehicle VIN. Never put these values in Homebridge's public configuration or a GitHub issue.

Then sign in and check the saved session:

```sh
gmc-onstar-login --state-dir /absolute/homebridge/storage/gmc-onstar
gmc-onstar-check inspect --state-dir /absolute/homebridge/storage/gmc-onstar
```

The login tool opens GM's sign-in page for email/SMS verification. Use the same GM account you use in myGMC. The login page can show Chevrolet branding because the SDK uses a shared GM sign-in client. Containers need a graphical or virtual display and Chromium's operating-system dependencies. The inspection command reads vehicle details and checks the returned VIN without sending a door or engine command.

See [the authentication guide](docs/authentication.md) for containers, virtual displays, private verification-code entry, custom paths, and reconnecting an expired session. The runtime never falls back to automatic password login. You can remove the password from the private credential file after a successful sign-in.

## Configure Homebridge

Add a **GMCOnStar** platform in the Homebridge UI settings, or use:

```json
{
  "platform": "GMCOnStar",
  "name": "GMC Sierra",
  "vehicleName": "Sierra",
  "model": "2025 Sierra",
  "credentialsFile": "/absolute/homebridge/storage/gmc-onstar/credentials.json"
}
```

Replace the example path with the actual private file. Set `vehicleName` to the prefix you want on all four switches, such as `Family SUV`. The `model` field is a display label only; the private VIN selects the vehicle.

Use a child bridge so reconnecting or restarting the integration does not interrupt unrelated accessories. In Homebridge UI, enable its child bridge and pair that bridge's QR code or setup code in Apple Home. [Homebridge child-bridge instructions](https://github.com/homebridge/homebridge/wiki/Child-Bridges).

| Option | Default | Purpose |
| --- | --- | --- |
| `name` | `GMC` | Platform label |
| `vehicleName` | `Sierra` | Switch-name prefix |
| `model` | `OnStar Vehicle` | Display-only model label |
| `credentialsFile` | Unset | Absolute path to private mode-0600 credentials; required to activate controls |
| `browserPath` | Cache under Homebridge storage | Optional absolute browser-download path; used only for manual sign-in support |
| `accessoryUuidPrefix` | `homebridge-gmc-onstar` | Advanced migration option; leave unchanged after pairing |

Keep credential and token files mode `0600` and their private directories mode `0700`. Browser downloads belong in a `.cache` directory, which Homebridge UI excludes from its backups. Saved tokens remain outside that directory and should be treated as account credentials.

## Command behavior

| Switch | What happens when you turn it on |
| --- | --- |
| Sierra Start | Requests remote start |
| Sierra Stop | Cancels a remote-start session |
| Sierra Lock | Locks the doors |
| Sierra Unlock | Unlocks the doors |

The switch stays **On** while OnStar processes the command. It returns to **Off** after confirmation or failure. Homebridge logs unconfirmed commands. Check myGMC to confirm the truck's state.

You can send the next command as soon as the active switch turns off. The plugin ignores overlapping taps. Turning a switch off sends no command.

Stop works on remote-start sessions started from myGMC or another controller, including after a Homebridge restart. The vehicle controls how long it runs. The plugin ignores repeated Start requests for 15 minutes after a confirmed start, and that guard clears on restart. Use remote start only outdoors.

All four accessories use HomeKit's Switch service, including Unlock. They do not have the secure-accessory behavior of a HomeKit LockMechanism.

## Switching from `homebridge-onstar-dev`

1. Back up Homebridge using its UI. The old `OnStar` entry was under `accessories` and could contain GM credentials, so keep this backup private.
2. Set up a fresh GM session using the instructions above. Enter your GM username, password, and VIN in the new private file. Setup generates a device ID. The old `onStarPin` and `onStarTOTP` fields are unnecessary.
3. Once the read-only check passes, remove the old `homebridge-onstar-dev` accessory through the UI, or remove its `OnStar` entry from `accessories` in `config.json`. Add `GMCOnStar` under `platforms` and restart Homebridge.
4. Update any Apple Home scenes and automations that used the old controls. The old Climate accessory maps to separate Start and Stop switches. Doors maps to separate Lock and Unlock switches. The four new tiles have their own HomeKit identities.

The [Escalade cache migration](docs/migration.md) is specific to `homebridge-escalade-onstar` installations. Keep the default `accessoryUuidPrefix` when coming from `homebridge-onstar-dev`.

## Troubleshooting and privacy

Check myGMC first when commands fail. GM authentication changes, plan entitlements, vehicle connectivity, and remote-start limits still apply. If the saved session expires or is revoked, sign in again manually.

The runtime isolates the unofficial SDK and discards its console output because upstream messages may contain account data. Only fixed status/error categories reach Homebridge. The SDK version and bundle checksum are pinned; an unexpected upstream version fails closed until reviewed.

There is no analytics or automatic diagnostics polling. See [SECURITY.md](SECURITY.md) for sensitive-file handling and vulnerability reports. Do not upload credentials, saved tokens, browser profiles, private login files, or unreviewed SDK logs.

## Development

```sh
npm ci --ignore-scripts
npm test
npm run check:sdk
npm run check:package
```

Unit tests use fake clients and clocks. The SDK check blocks network/process activity and exercises the pinned adapter with synthetic inputs. Package inspection checks the distribution allowlist and common secret patterns. None of these checks sends a vehicle command.

CI runs the same checks on Node.js 22, 24, and 26. See [CONTRIBUTING.md](CONTRIBUTING.md) for release and contribution guidance.

## License

[MIT](LICENSE). This is an unofficial integration built with [OnStarJS2](https://github.com/BigThunderSR/OnStarJS). OnStarJS2 and its dependencies retain their own licenses. GMC and OnStar names identify compatibility and are trademarks of their respective owners.
