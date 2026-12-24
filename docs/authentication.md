# Email and SMS sign-in

The plugin uses a saved GM session. The sign-in utility supports accounts that verify by email or SMS; it does not require an authenticator setup key or an OnStar PIN. It opens GM's sign-in page, submits the credentials once, and lets you complete verification. The utility does not import the vehicle API or send vehicle commands.

If you previously used an authenticator app with `homebridge-onstar-dev`, select email or text verification in your GM account settings. Enter the one-time code GM sends during `gmc-onstar-login`. Homebridge uses the session saved by that sign-in. [GM account verification settings](https://experience.gm.com/support/account/profile-account-security/multi-factor-authentication)

These utilities use POSIX file permissions and are intended for Linux and macOS, including Linux Homebridge containers. Run them as the same operating-system user that runs Homebridge. On Windows, use a Linux Homebridge environment.

## Install and sign in on Docker

The official `homebridge/homebridge` image keeps its plugins and config in the persistent `/homebridge` volume. On the Docker host, copy the tarball there and open a shell. Replace `homebridge` with the container name if yours differs. If Homebridge runs as the `homebridge` user, open the shell with `docker exec -it --user homebridge homebridge bash`. [Homebridge Docker documentation](https://github.com/homebridge/docker-homebridge/blob/latest/README.md)

```sh
docker cp homebridge-gmc-onstar-0.4.0.tgz homebridge:/homebridge/
docker exec -it homebridge bash
```

Inside the container, install the plugin and create its private state. Keep the tarball in the volume so npm can reinstall it when the container is recreated.

```sh
cd /homebridge
npm install --ignore-scripts --omit=dev ./homebridge-gmc-onstar-0.4.0.tgz
export PATH="/homebridge/node_modules/.bin:$PATH"
gmc-onstar-setup --state-dir /homebridge/gmc-onstar
gmc-onstar-install-browser --state-dir /homebridge/gmc-onstar
```

Edit `/homebridge/gmc-onstar/credentials.json` privately with your GM username, password and Sierra VIN. For a headless container, install Chromium's OS dependencies and `xauth` from a root shell if they are missing. The matching Patchright CLI includes `install-deps`, and Xvfb supplies the virtual display. [Playwright browser dependencies](https://playwright.dev/docs/browsers#install-system-dependencies), [Playwright headed Linux setup](https://playwright.dev/docs/ci#running-headed)

```sh
PATCHRIGHT_CLI=$(node -p "require('/homebridge/node_modules/homebridge-gmc-onstar/bin/install-browser').resolveBrowserCLI()")
node "$PATCHRIGHT_CLI" install-deps chromium
apt-get install -y xvfb xauth
```

Run the login helper as the Homebridge user. If Homebridge runs as root in your trusted container, add `--no-sandbox` to the login command. With Xvfb, use a second terminal to [complete verification through the private control file](#remote-hosts-without-an-accessible-browser-window).

```sh
xvfb-run -a gmc-onstar-login --state-dir /homebridge/gmc-onstar
gmc-onstar-check inspect --state-dir /homebridge/gmc-onstar
```

After inspection passes, [add the `GMCOnStar` platform](../README.md#configure-homebridge) with `/homebridge/gmc-onstar/credentials.json` as `credentialsFile`, then restart Homebridge from its UI.

## Create private files

After installing the plugin, run:

```sh
gmc-onstar-setup --state-dir /absolute/path/to/private-gmc-state
```

Use a private directory inside your Homebridge storage, outside the plugin installation and outside your source repository. The command creates:

- `credentials.json`, with mode `0600` and empty account fields.
- `tokens/`, with mode `0700`.
- `.cache/browsers/`, with mode `0700`.

It generates a device ID, contacts no service, and refuses to overwrite an existing credential file. Edit `credentials.json` locally to set the `username` and `password` you use in myGMC and the truck's 17-character `vin`. Keep the generated `deviceId` and absolute `tokenLocation`. Do not paste credentials, verification codes, or token files into an issue or chat.

Set the plugin's `credentialsFile` option to the absolute path of that file. The Homebridge process must be able to read it and write to the token directory.

## Install the matching browser

```sh
gmc-onstar-install-browser --state-dir /absolute/path/to/private-gmc-state
```

This explicitly downloads the Chromium revision used by the installed OnStarJS2 dependency. It does not read credentials or sign in. Linux hosts also need Chromium's operating-system libraries and a graphical display; install those through your operating system or container image. Browser installation is not an npm post-install step.

## Sign in

On a host with a graphical desktop:

```sh
gmc-onstar-login --state-dir /absolute/path/to/private-gmc-state
```

After the utility submits the account credentials, complete GM's email or SMS verification in the browser. A successful login saves the session under the configured token directory and closes the temporary browser profile. The runtime can then refresh this session without retaining the account password. You may remove the `password` field afterward; restore it privately when another manual login is needed.

If the browser cannot launch in a container because its sandbox is unavailable, use `--no-sandbox` only in that trusted container. A display such as Xvfb is still required. `--inspect-page` opens the initial page without entering credentials; it saves private page metadata for troubleshooting.

The helper makes one credential submission. It stops on a rejected code or after a 15-minute verification timeout. It does not repeatedly retry your password. An expired or revoked session requires another manual sign-in.

## Remote hosts without an accessible browser window

A visible browser can run on a virtual display while you complete the verification through private files in the state directory. The helper writes `login-state.json` containing the current phase and visible input/button IDs. It excludes input values and page body text; button labels may still contain masked account information, so keep this file private.

Use a local editor to create `login-control.json` with mode `0600`, containing one of the following commands. Replace the placeholders with IDs from the current state file. Enter the actual verification code only in this private file, never as a shell argument.

```json
{"action":"click","buttonId":"<current-send-or-verify-button-id>"}
```

```json
{"action":"code","inputId":"<current-verification-input-id>","code":"<your-verification-code>"}
```

```json
{"action":"cancel"}
```

The helper consumes and deletes each control file. Filling a code does not submit it: send a separate `click` command for the current verification button. Wait for the state file to update before issuing the next command. A control file left over before a new login is rejected; remove that stale file locally after checking its purpose. The helper never writes verification codes to its console output.

## Check the saved session

```sh
gmc-onstar-check inspect --state-dir /absolute/path/to/private-gmc-state
```

`inspect` reads vehicle details, checks the returned VIN against the private credential file, and prints a fixed success/failure summary. It is also the default action. The utility accepts `lock` and `unlock` only when you explicitly request those physical door commands. It has no start or stop action. SDK stdout and stderr are discarded so authentication data is not echoed by the check utility.

## Path options

All paths must be absolute. Each utility accepts `--credentials-file`, `--state-dir`, `--browser-path`, and `--help`. If you only supply a credential file, its parent directory becomes the default state directory. A browser path must point to the same directory for installation and login.

Without explicit flags, environment variables can supply paths:

| Variable | Purpose |
| --- | --- |
| `HOMEBRIDGE_GMC_ONSTAR_STATE_DIR` | Private state directory |
| `HOMEBRIDGE_GMC_ONSTAR_CREDENTIALS_FILE` | Private credential file |
| `HOMEBRIDGE_STORAGE_PATH` | Parent storage directory; the utilities append `gmc-onstar` |
| `PLAYWRIGHT_BROWSERS_PATH` | Matching browser installation directory |

Otherwise the default is `~/.homebridge/gmc-onstar`. Services and containers often use a different Homebridge storage location, so use explicit paths in those environments. `--help` performs no file access, login, download, or vehicle operation.

## Private state and troubleshooting

Credentials and token files must be regular files readable only by their owner. State and token directories must have mode `0700`. The utilities reject permissive files and symlink destinations instead of silently changing their permissions. Move private state with Homebridge's operating-system user and preserve its permissions when migrating hosts.

If GM blocks the login page or changes its authentication flow, the unofficial integration may need an update. Use the myGMC app to verify that the account and connected-service plan work. Report only the helper's fixed error category and software versions; do not attach credential files, saved sessions, browser profiles, control files, or private page metadata.
