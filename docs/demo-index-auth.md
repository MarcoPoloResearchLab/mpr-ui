# Demo suite

The repository demos divide the public library into focused, runnable surfaces.

| Page | Capabilities | Runtime |
| --- | --- | --- |
| [Overview](../index.html) | Interactive video library with a direct link to the selected video | Static preview |
| [Components](../demo/components.html) | A component index with examples, event logs, markup, and links to live authentication | Static preview |
| [Workspace](../demo/entity-workspace.html) | Playlist navigation, selection, filtering, pagination, and the detail drawer with sample JSON data | Static preview |
| [Authentication](../demo/tauth-demo.html) | Provider chooser variants, header or standalone sign-in, password forms, account actions, user menu, and diagnostics | Static provider preview. Sign-in and account actions use TAuth |

## Static preview

Run:

```bash
npm run demo:serve
```

Open `http://127.0.0.1:4177/`. The server sends `Cache-Control: no-store` for local demo assets.

The overview and workspace load the same [sample library](../demo/entity-workspace.json). Select a video and choose **Full workspace**. The URL carries the playlist and video IDs. The workspace highlights that video and leaves the checkboxes clear. Search covers loaded videos. The selection count includes videos hidden by a filter.

On phones, use the section and playlist selectors. Select a title to open the detail drawer. Press Escape or use the close button to return to the title.

Each gallery component has a direct link, such as [the detail drawer](../demo/components.html#mpr-detail-drawer). Use **Events** and **Markup** to inspect the example. The theme example runs in its own document so it can change colors independently of the site. The published site reads its version from the release marker and links to the matching source and documentation.
Authentication starts on Providers. This view displays Google, Apple, and email options and records provider and email-mode intents locally. Sign-in and Account use the configured TAuth session and endpoints.

## HTTP TAuth stack

The bundled stack uses gHTTP as the same-origin frontend and auth proxy. TAuth is the session authority.

Create the private TAuth environment file. Review `.env.tauth.example` for the required variable names, but supply private operational values:

```bash
install -m 0600 /dev/null demo/.env.tauth
```

Configure the Google client ID, TAuth signing key, tenant, and origins. Keep `demo/config-ui.yaml` and `demo/tauth-config.yaml` tenant and origin values aligned.

The stack also reads `../Pinguin/configs/.env.pingwin`. Configure its managed local SMTP values and master encryption key before startup. The script never writes the generated Pingwin API key to disk.

Compose mounts `../Pinguin/configs/config.pingwin.yml` at `/config/config.yml`.
The helper scripts select the current Pingwin file names.
Controlled shell tests verify file selection and Compose arguments.
The local TAuth image uses a Go workspace with both sibling sources.
The production dependency files stay in their source repositories.

After the documented configuration error is resolved, start the stack:

```bash
make up
```

Open `http://localhost:4443/`. Stop it with:

```bash
make down
```

`make up` builds the current sibling TAuth and Pingwin sources.
It creates or refreshes one managed Pingwin tenant from the private SMTP environment.
The gHTTP frontend proxies authentication routes and serves current repository files with `Cache-Control: no-store`.

Full demo startup currently stops because TAuth rejects the root `tenants` list in `demo/tauth-config.yaml`.
This existing configuration gap also prevents signup acceptance through this stack.
Use Authentication to try header or standalone sign-in and the account actions.
The disposable local account uses `demo@mprlab.local` and `mpr-ui-demo`.

### Private delivery owner

The delivery owner uses the `mpr-ui-delivery-admin` TAuth tenant and the `mpr_ui_delivery_session` cookie.
The browser demo account has no delivery administration access. Pingwin has no published management port.
The frontend uses an explicit list of public files. Requests for private environment files, backend configuration, and Git metadata return `404`.
The static preview uses the same public-file list from `docker-compose.yml`.

Before `make up`, configure these values in `demo/.env.tauth`:

1. Set `PINGUIN_BOOTSTRAP_PASSWORD` to a new random password.
2. Run `htpasswd -nBC 12 delivery-owner` and enter that password at both prompts.
3. Set `PINGUIN_BOOTSTRAP_PASSWORD_HASH` to the output after `delivery-owner:`. Keep the complete bcrypt hash in single quotes.
4. Run `openssl rand -base64 48` to generate a separate signing key.
5. Set `PINGUIN_BOOTSTRAP_SIGNING_KEY` to that output. This key must differ from `TAUTH_JWT_SIGNING_KEY`.

The bootstrap uses `delivery-owner@mprlab.local` and the private password. TAuth disables account management for this tenant.
On the next startup, Pingwin rejects all demo-session cookies, including cookies from the previous configuration.
The bootstrap creates a new private tenant. The previous tenant and notification records remain in the database.

Run `PYTEST_ADDOPTS='-k current_tauth_sender' make test-delivery` to verify the TAuth sender through current Pingwin and an isolated SMTP mailbox.
This test uses the same source workspace as the local TAuth image.
It checks the recipient, subject, and verification link.
It uses a synthetic owner session to create its tenant through the Pingwin API.
It removes only its temporary containers, images, and volumes.
This test covers the sender protocol, not signup or full demo startup.

The separate administration test in `make test-delivery` requires the demo tenant configuration repair described above.

On 2026-11-07, the focused sender test passed with the workspace client.
The released client first failed with `Unimplemented: unknown service pinguin.NotificationService` against the current server.
The local TAuth image build and `make ci` also passed.
The mailbox used implicit TLS and AUTH PLAIN.
This test does not qualify certificate verification or external SMTP providers.

## Canonical browser contract

The Authentication document includes `mpr-ui.css` and a `data-mpr-ui-bundle-src` marker. **Live sign-in** and **Live account** start in this order.

1. The demo mounts the selected header or standalone owner with `data-config-url="./config-ui.yaml"`, then loads `mpr-ui-config.js`.
2. The config loader loads js-yaml when needed, reads the YAML, and applies the selected environment’s validated provider map to the owner and its forms.
3. The config loader loads the bundle referenced by the marker. The bundle requests Google Identity Services when it mounts an enabled Google control.

**Provider preview** loads the bundle directly to render the chooser.
The live owners declare `data-allow-unconfigured-origin`. If the YAML has no environment for the page’s origin, the config loader leaves the bundle unloaded and the demo shows Static preview. Config errors keep their normal error handling.

The browser does not load a direct TAuth client and does not issue app-owned password requests.

## TAuth-backed routes

The full fixture exposes these same-origin routes:

- `POST /auth/nonce`
- `POST /auth/google`
- `POST /auth/logout`
- `GET /auth/session`
- `POST /auth/password/login`
- `POST /auth/password/signup`
- `POST /auth/password/verify-email`
- `POST /auth/password/reset/start`
- `POST /auth/password/reset/complete`
- `POST /auth/account/password/change`
- `POST /auth/account/password/link/start`
- `POST /auth/account/password/link/verify`
- `POST /auth/account/google/link`
- `POST /auth/account/unlink`
- `POST /auth/account/disable`
- `PATCH /auth/account`

gHTTP forwards `/auth/*` to TAuth so the browser stays on the frontend origin.

The selected auth environment uses this complete shape:

```yaml
auth:
  tauthUrl: ""
  tenantId: "mpr-sites"
  logoutPath: "/auth/logout"
  sessionPath: "/auth/session"
  providers:
    google:
      enabled: true
      clientId: "...apps.googleusercontent.com"
      loginPath: "/auth/google"
      noncePath: "/auth/nonce"
    apple:
      enabled: false
    password:
      enabled: true
  password:
    loginPath: "/auth/password/login"
    signupPath: "/auth/password/signup"
    verifyEmailPath: "/auth/password/verify-email"
    resetStartPath: "/auth/password/reset/start"
    resetCompletePath: "/auth/password/reset/complete"
  account:
    passwordChangePath: "/auth/account/password/change"
    passwordLinkStartPath: "/auth/account/password/link/start"
    passwordLinkVerifyPath: "/auth/account/password/link/verify"
    googleLinkPath: "/auth/account/google/link"
    unlinkPath: "/auth/account/unlink"
    disablePath: "/auth/account/disable"
    profilePath: "/auth/account"
```

## Apple demonstration boundary

The static preview and provider chooser show Apple presentation and intent. Live Apple acceptance requires a TAuth deployment with:

- Apple credentials and provider settings.
- An Apple-registered HTTPS callback on the TAuth domain.
- Tenant origins for `https://ui.mprlab.com`, `http://localhost:4443`, and `http://127.0.0.1:4443`.
- The configured browser `startPath`.
- A working session cookie and `sessionPath` restore after return.

Apple does not accept `localhost` as a web callback. The hosted TAuth callback returns the browser to an allowed demo origin. Keep all real Apple credentials in the canonical private deployment input.
The demo uses `current-url` to return to the selected authentication view and placement. If Apple sign-in interrupts password-link verification, follow the original verification link again after sign-in.

## Email and account demonstration

In **Live sign-in**, choose **Continue with email** for the integrated form or **Email flows** for the five `<mpr-password-auth>` modes:

- `login`
- `signup`
- `verify-email`
- `reset-start`
- `reset-complete`

It also shows all seven `<mpr-account-panel>` actions:

- `name-change`
- `password-change`
- `password-link-start`
- `password-link-verify`
- `google-link`
- `unlink`
- `disable`

Every form uses `auth-target="#demo-auth-owner"`. The selected header or standalone owner handles credential requests. Pingwin delivery links lead to the matching form, which reads and clears the challenge fragment. Public events and diagnostics remain token-free.

To try unlinking, sign in with a demo account, select **Link Google**, and complete linking. On the same Account page, select **Remove a sign-in method** and remove the confirmed Google method. The demo keeps this choice for the current page visit. See the [account panel reference](custom-elements.md#mpr-account-panel) for host-provided identity lists.

The header and standalone auth owner also show sign-in and account-creation tabs in the owned email panel. The tabs use the configured password endpoints on the same controller.

The `google-link` panel renders the official Google Identity Services popup
button. The shared controller binds it to a TAuth nonce and sends the returned
proof to the account link endpoint. The panel does not use One Tap.

## Verification checklist

1. Open `/`, choose a playlist and a video, and select **Full workspace**. Verify the highlight, filter the list, select videos, and inspect the details.
2. Open `/demo/components.html` and exercise both dropdown placements, all three section modes, and the theme control variants.
3. Open `/demo/tauth-demo.html`, choose each provider, and confirm the event log excludes any email address or password you enter.
4. Start the full stack with `make up`. Visit **Live sign-in** and verify the config loads before `mpr-ui.js` for each owner placement.
5. Confirm each live view has one configured owner that handles auth requests.
6. Complete Google or password sign-in and confirm `mpr-ui:auth:authenticated` updates the user menu and diagnostics.
7. Complete password verification and reset from the links delivered through Pingwin.
8. Sign in, exercise account actions, and confirm they use the same profile state.
9. Log out and confirm `/auth/logout` clears the shell state.
10. Complete Apple sign-in on a demo origin whose TAuth tenant enables Apple.

## Demo acceptance commands

After successful startup, run `make test-demo` for live demo acceptance.
Set `MPR_UI_DEMO_BASE_URL` to select another demo URL.
The default URL is `http://localhost:4443/`.
The browser tests verify demo navigation, both sign-in placements, and password authentication on the local stack.
The default `make ci` suite verifies the static suite and Pages artifact with controlled provider responses. The optional live check exercises the configured TAuth stack.

Run `make test-pages` to validate the static Pages artifact.
This check requires Docker and an installed Playwright browser.
It uses isolated provider responses to verify artifact content and controls.
It does not establish live authentication.
See the [maintainer guide](maintainer-guide.md) for all repository checks and the production lifecycle.
