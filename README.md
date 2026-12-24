# GMC OnStar for Homebridge

Use Apple Home to remotely start, stop, lock, and unlock an OnStar-equipped GMC Sierra.

This is an independent, unofficial integration using [OnStarJS2](https://github.com/BigThunderSR/OnStarJS). It is not affiliated with or endorsed by GMC, General Motors, OnStar, Apple, or Homebridge.

| Switch | Turning it on requests |
| --- | --- |
| Sierra Start | Remote start |
| Sierra Stop | Cancellation of a remote-start session |
| Sierra Lock | Lock all doors |
| Sierra Unlock | Unlock all doors |

Apple Home gets an immediate acknowledgement. The switch stays **On** while OnStar processes the command and resets to **Off** after confirmation. If a command fails or its result cannot be confirmed, the switch also resets and Homebridge logs a warning. Turning a switch off sends no command.

Stop cancels remote start; it is not a general-purpose engine kill switch after a driver takes over. Use remote start only outdoors, never in an enclosed garage.

## Compatibility and limits

- An active GM/OnStar account and a connected-service plan that allows remote commands. Confirm the desired commands work in myGMC first.
- One vehicle per Homebridge instance of this singular platform.
- Linux or macOS, including Linux Homebridge containers. The private-file tools use POSIX permissions; Windows users should use a Linux Homebridge environment.
- Homebridge 1.8+ or 2.x on Node.js 22.12+, 24, or 26. Homebridge 2.6 requires Node.js 22.20+ on the 22.x line. [Homebridge Node.js requirements](https://github.com/homebridge/homebridge/wiki/How-To-Update-Node.js)
- A saved GM session established through the included manual email/SMS sign-in tool. No OnStar PIN or authenticator setup key is required.
- Chromium is needed for manual sign-in only. Runtime vehicle commands use the saved session.

The setup below uses a 2025 GMC Sierra. Use the read-only connection check to verify your VIN and GM session before testing the switches in Apple Home.

Remote-start duration is controlled by the vehicle. The plugin keeps a 15-minute local duplicate-start guard after a confirmed request; it does not impose a universal 15-minute runtime on all GMC models. Consult your vehicle's manual for its limits. The guard clears when Homebridge restarts.

## Install and connect on Docker

This setup was tested with a 2025 GMC Sierra on Homebridge 2.6.0 using SMS verification. You can finish setup from a single Homebridge Terminal session inside the container.

1. In Homebridge, open **Plugins**, search for `homebridge-gmc-onstar`, and select **Install**. Open **Terminal** (`>_`) in the left sidebar.
2. [Create and edit `/homebridge/gmc-onstar/credentials.json`](docs/authentication.md#create-the-private-credentials-file). Put your myGMC username, password, and 17-character VIN in that file. Keep the device ID and token directory that setup generates.
3. [Install Chromium and Xvfb](docs/authentication.md#install-chromium-and-xvfb), then [start GM sign-in in the background](docs/authentication.md#start-sign-in-in-the-background). This keeps the same terminal available while the browser runs inside the container.
4. [Enter and submit the email or text code](docs/authentication.md#enter-and-submit-the-verification-code). The guide has copy-and-paste commands for the SMS screen. Wait for **GM sign-in completed**.
5. Run the read-only connection check below. After it prints **OnStar vehicle connection verified**, set **Private credentials file** in the plugin settings to `/homebridge/gmc-onstar/credentials.json`. Save and restart Homebridge.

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

Only an explicit on-write sends a command. Startup, reconnection, reads, off-writes, switch resets, timers, and shutdown send no vehicle commands.

Only one command may run at a time. The plugin ignores and logs overlapping taps. Send the next command as soon as the active switch turns off. Failed requests are not retried by the plugin. OnStarJS2 retains its upstream API-version fallback behavior.

A repeated Start request during a locally tracked session is ignored rather than extending the session. Stop is sent when explicitly requested even if the plugin did not start the session, including after a Homebridge restart.

If OnStar fails or its response cannot be confirmed, the switch turns off and Homebridge logs a warning. Check myGMC to confirm the current state of the vehicle.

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

[MIT](LICENSE). OnStarJS2 and its dependencies retain their own licenses. GMC and OnStar names identify compatibility and are trademarks of their respective owners.
