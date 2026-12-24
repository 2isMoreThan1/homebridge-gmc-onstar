# Email and SMS sign-in

The plugin uses a saved GM session. The sign-in utility opens GM's sign-in page, submits the credentials once, and lets you complete verification with a code sent by email or SMS.

If you previously used an authenticator app with `homebridge-onstar-dev`, select email or text verification in your GM account settings. Enter the one-time code GM sends during `gmc-onstar-login`. Homebridge uses the session saved by that sign-in. [GM account verification settings](https://experience.gm.com/support/account/profile-account-security/multi-factor-authentication)

These utilities use POSIX file permissions and are intended for Linux and macOS, including Linux Homebridge containers. Run them as the same operating-system user that runs Homebridge. On Windows, use a Linux Homebridge environment.

## Install and sign in on Docker

### Install the plugin and open Terminal

In Homebridge, open **Plugins**, search for `homebridge-gmc-onstar`, and install it. Select **Terminal** (`>_`) in Homebridge's sidebar. This gives you a shell inside the container. The official image keeps plugins and private state in the persistent `/homebridge` volume. All sign-in steps below can run in the same Homebridge Terminal. [Homebridge Docker documentation](https://github.com/homebridge/docker-homebridge/blob/latest/README.md)

If you use a shell on the Docker host, enter the container with `docker exec -it homebridge bash`. Substitute your container name if it differs. If Homebridge runs as the `homebridge` user, add `--user homebridge` to `docker exec` for the credential and login commands.

### Create the private credentials file

```bash
/homebridge/node_modules/.bin/gmc-onstar-setup --state-dir /homebridge/gmc-onstar
nano /homebridge/gmc-onstar/credentials.json
```

If setup reports **Credentials already exist**, open the existing file in `nano`. Fill in `username` and `password` with your myGMC sign-in and `vin` with your vehicle's 17-character VIN. Keep the JSON quotes, the generated `deviceId`, and the absolute `tokenLocation`. Press **Ctrl+O**, **Enter**, then **Ctrl+X**. The plugin settings will use the path to this file.

### Install Chromium and Xvfb

Run the browser installer as the same user that runs Homebridge:

```bash
/homebridge/node_modules/.bin/gmc-onstar-install-browser --state-dir /homebridge/gmc-onstar
```

For a container that needs Chromium's Linux libraries or a virtual display, run these commands from a root shell inside the container. Xvfb provides the display for the GM sign-in browser. [Playwright browser dependencies](https://playwright.dev/docs/browsers#install-system-dependencies) · [Playwright headed Linux setup](https://playwright.dev/docs/ci#running-headed)

```bash
GMC_PATCHRIGHT_CLI=$(node -p "require('/homebridge/node_modules/homebridge-gmc-onstar/bin/install-browser').resolveBrowserCLI()")
node "$GMC_PATCHRIGHT_CLI" install-deps chromium
apt-get install -y xvfb xauth
```

### Start sign-in in the background

Run this as the Homebridge user. This example uses `--no-sandbox` for a trusted container running Homebridge as root. If your container runs Homebridge as a non-root user, start with the default sandbox by leaving that flag out.

```bash
cd /homebridge/gmc-onstar
xvfb-run -a /homebridge/node_modules/.bin/gmc-onstar-login \
  --state-dir /homebridge/gmc-onstar --no-sandbox </dev/null &
```

The `&` keeps the shell prompt available. Leave this Terminal tab open while the helper runs. After **GM credentials submitted once**, wait for the text or email from GM. If the page asks you to select a verification method or click **Send Code**, use the current button ID from `login-state.json` with the [private click command](#remote-hosts-without-an-accessible-browser-window).

### Enter and submit the verification code

From the same terminal, run `cat login-state.json` to see the current page's `inputs` and `buttons`. Keep that file private. On the tested SMS page, the code input was `verificationCode` and the **Submit Code** button was `phoneVerificationControl-readOnly_but_verify_code`. Use the IDs from your page if they differ, including when GM shows an email verification page.

Paste the following block. Enter the code at the prompt. The terminal hides what you type and the shell history only records the command.

```bash
(
  umask 077
  read -rsp 'GM verification code: ' gmc_code
  printf '\n'
  if [[ ! "$gmc_code" =~ ^[0-9]{4,8}$ ]]; then
    printf 'Enter only the digits from the GM message.\n' >&2
    exit 1
  fi
  printf '{"action":"code","code":"%s","inputId":"verificationCode"}\n' "$gmc_code" > login-control.next &&
    mv login-control.next login-control.json
)
```

Wait for a new **Verification page updated** message. Then send the **Submit Code** click as a separate command. Waiting gives the helper time to consume the first file before you write the second one.

```bash
umask 077
printf '%s\n' '{"action":"click","buttonId":"phoneVerificationControl-readOnly_but_verify_code"}' > login-control.next &&
  mv login-control.next login-control.json
```

When the helper prints **GM sign-in completed**, it has saved the session in the private token directory.

### Verify the session and enable the switches

```bash
/homebridge/node_modules/.bin/gmc-onstar-check inspect --state-dir /homebridge/gmc-onstar
```

**OnStar vehicle connection verified** confirms the saved session can read vehicle details for the configured VIN. In **Plugins → GMC OnStar → Settings**, set **Private credentials file** to `/homebridge/gmc-onstar/credentials.json`. Use `Sierra` as the vehicle display name and keep the default accessory identifier namespace for a fresh install. Save the settings and restart Homebridge. The four switches appear under **Accessories** and in Apple Home once the bridge is paired.

### Recover a stalled sign-in

- **The helper still says `verification`.** Run `jobs -l` in the shell that started it. A **Running** job can read the control file. If you paused it with **Ctrl+Z** and it says **Stopped**, run `bg` to resume it.
- **The helper exited with a rejected code or timed out.** Start a fresh login and use the new code GM sends. The helper allows up to 15 minutes to complete verification.
- **A leftover `login-control.json` blocks a new login.** First confirm the previous helper has exited. Remove the stale `login-control.json` from `/homebridge/gmc-onstar`, then start a new sign-in.

## Install a local tarball

From the source checkout, run `npm pack --ignore-scripts` to build the tarball. For the official Docker image, copy it into the persistent volume from the Docker host. Keep the tarball there so npm can reinstall it after a container recreation. Replace the filename below with the one printed by `npm pack` and substitute your container name if it differs.

```bash
docker cp homebridge-gmc-onstar-0.0.2.tgz homebridge:/homebridge/
docker exec -it -w /homebridge homebridge npm install --ignore-scripts --omit=dev ./homebridge-gmc-onstar-0.0.2.tgz
```

For a global Homebridge install, run `npm install -g --ignore-scripts /absolute/path/to/the-tarball.tgz` in the Homebridge environment. For a local install, run it in your existing npm prefix without `-g`. The `--ignore-scripts` flag skips the SDK's browser postinstall. Use the matching browser installer to select the private browser cache.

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

This explicitly downloads the Chromium revision used by the installed OnStarJS2 dependency to the selected private cache. Linux hosts also need Chromium's operating-system libraries and a graphical or virtual display.

## Sign in

On a host with a graphical desktop:

```sh
gmc-onstar-login --state-dir /absolute/path/to/private-gmc-state
```

After the utility submits the account credentials, complete GM's email or SMS verification in the browser. A successful login saves the session under the configured token directory and closes the temporary browser profile. The runtime can then refresh this session without retaining the account password. You may remove the `password` field afterward; restore it privately when another manual login is needed.

If the browser cannot launch in a container because its sandbox is unavailable, use `--no-sandbox` only in that trusted container. A display such as Xvfb is still required. `--inspect-page` opens the initial page without entering credentials; it saves private page metadata for troubleshooting.

The helper makes one credential submission. It stops on a rejected code or after a 15-minute verification timeout. It does not repeatedly retry your password. An expired or revoked session requires another manual sign-in.

## Remote hosts without an accessible browser window

A browser can run on a virtual display while you complete verification through private files in the state directory. The helper writes `login-state.json` containing the current phase and visible input and button IDs. Button labels may contain masked account information. Keep the file private.

In the state directory, run `umask 077` and use a local editor to create `login-control.next` with one of the JSON commands below. Replace the placeholders with IDs from the current state file. Use the private editor or the hidden terminal prompt above for the verification code.

```json
{"action":"click","buttonId":"<current-send-or-verify-button-id>"}
```

```json
{"action":"code","inputId":"<current-verification-input-id>","code":"<your-verification-code>"}
```

```json
{"action":"cancel"}
```

After saving, run `mv login-control.next login-control.json`. The helper consumes and deletes the file. Wait for the status to update between commands. Send the `code` action to fill the code, followed by a separate `click` on the verification button to submit it.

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
