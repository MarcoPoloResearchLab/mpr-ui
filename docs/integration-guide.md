# mpr-ui integration guide

This guide describes the primary `mpr-ui` integration contract. Treat it like an executable checklist:

1. expose `/config-ui.yaml`
2. load `mpr-ui-config.js`
3. render `<mpr-header data-config-url="/config-ui.yaml">` or a standalone `<mpr-login-button data-config-url="/config-ui.yaml">`
4. let the loader apply the validated `auth-config` provider map and load the bundle
5. react to `mpr-ui:auth:*` events in app code
6. send protected requests through `MPRUI.authenticatedFetch()`

Do not introduce a second path through direct `tauth.js` loading or template-level `tauth-*` wiring.

## Principles

- One path: `/config-ui.yaml` is the browser-facing config surface. The URL may be absolute when the config backend grants the page origin CORS access.
- DSL first: use `<mpr-*>` attributes, slots, `horizontal-links`, `menu`, `theme-control`, and `theme-config`.
- Backend owns config: your app serves `/config-ui.yaml`, browser-facing `/auth/*` routes, and protected domain routes.
- `mpr-ui` owns auth lifecycle. It handles provider actions, password and account requests, shell state, and auth events.
- `mpr-ui` owns protected requests: it coordinates TAuth session recovery and one permitted request retry.

## Required assets

Load assets in this order:

1. `mpr-ui.css`
2. Google Identity Services (GIS) for popup sign-in or Google account linking
3. `js-yaml`
4. `mpr-ui-config.js`
5. a bundle marker with `data-mpr-ui-bundle-src`

```html
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/gh/MarcoPoloResearchLab/mpr-ui@latest/mpr-ui.css"
/>
<script src="https://accounts.google.com/gsi/client" async defer></script>
<script src="https://cdn.jsdelivr.net/npm/js-yaml@5.4.1/dist/browser/js-yaml.umd.min.js"></script>
<script
  defer
  src="https://cdn.jsdelivr.net/gh/MarcoPoloResearchLab/mpr-ui@latest/mpr-ui-config.js"
></script>
<script
  id="mpr-ui-bundle"
  type="application/json"
  data-mpr-ui-bundle-src="https://cdn.jsdelivr.net/gh/MarcoPoloResearchLab/mpr-ui@latest/mpr-ui.js"
></script>
```

## Required backend contract

Your backend must provide:

- `GET /config-ui.yaml`
- `POST /auth/nonce` and `POST /auth/google` for GIS sign-in
- `GET /auth/google/start` for Google redirects
- `GET /auth/apple/start` when Apple is enabled
- the configured `/auth/password/*` routes for password forms
- the configured `/auth/account/*` routes when account management is present
- `POST /auth/logout`
- `GET /auth/session`, or the exact path in `auth.sessionPath`

TAuth is the server session and refresh authority. The session endpoint returns the current profile after successful recovery.

Return HTTP 204, 401, or 403 when TAuth rejects the refresh cookie. `mpr-ui` then emits `mpr-ui:auth:unauthenticated`.

For replayable mutations, complete authorization before domain work starts. This server order makes one declared mutation replay safe.

When static assets and the API use different origins, set `data-config-url` to the absolute API configuration URL and return `Access-Control-Allow-Origin` for the static page origin. The loader has no static-config fallback.

## `/config-ui.yaml`

Create `/config-ui.yaml` at your app root:

```yaml
environments:
  - description: "Production"
    origins:
      - "https://myapp.example.com"
    auth:
      tauthUrl: ""
      tenantId: "my-tenant"
      logoutPath: "/auth/logout"
      sessionPath: "/auth/session"
      providers:
        google:
          enabled: true
          clientId: "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com"
          loginPath: "/auth/google"
          noncePath: "/auth/nonce"
        apple:
          enabled: true
          startPath: "/auth/apple/start"
          returnTo: "current-origin"
          label: "Sign in with Apple"
        password:
          enabled: true
      password:
        loginPath: "/auth/password/login"
        signupPath: "/auth/password/signup"
        verifyEmailPath: "/auth/password/verify-email"
        resetStartPath: "/auth/password/reset/start"
        resetCompletePath: "/auth/password/reset/complete"
        invitationCompletePath: "/auth/password/invitation-acceptances"
        invitationPreviewPath: "/auth/password/invitation-previews"
      account:
        passwordChangePath: "/auth/account/password/change"
        passwordLinkStartPath: "/auth/account/password/link/start"
        passwordLinkVerifyPath: "/auth/account/password/link/verify"
        googleLinkPath: "/auth/account/google/link"
        unlinkPath: "/auth/account/unlink"
        disablePath: "/auth/account/disable"
        profilePath: "/auth/account"
```

Rules:

- `tauthUrl` is required and may be `""` for same-origin auth.
- `tenantId` is required and non-empty.
- `logoutPath` and `sessionPath` are required and explicit.
- `providers.google`, `providers.apple`, and `providers.password` are required. At least one provider is enabled.
- Enable Google with exactly one set of fields. Use `clientId`, `loginPath`, and `noncePath` for GIS or `startPath` and `returnTo` for redirects.
- enabled Apple requires `startPath`, `returnTo`, and an approved `label`.
- For an inline email form, enable the password provider and supply `loginPath`, `signupPath`, `verifyEmailPath`, `resetStartPath`, and `resetCompletePath` in `auth.password`.
- For email navigation, enable the password provider and supply `providers.password.navigateTo`. Omit `auth.password` on that surface. Use an absolute path on the application origin with an optional query.
- `auth.password.invitationCompletePath` is optional. Configure it when the tenant provides an invitation recipient page. The invitation form requires it; other password flows do not.
- `auth.password.invitationPreviewPath` enables display of a verified recipient email on the invitation form. The endpoint accepts `{ token }` and returns `{ email }` for a valid invitation.
- `auth.password.resetEnabled` is an optional boolean. Set it to `false` to hide recovery navigation and reject reset actions. Omission and `true` enable shared recovery behavior.
- account panels require every path in `auth.account` except `profilePath`.
- `auth.account.profilePath` is optional. The `name-change` account action requires it. The TAuth tenant must enable `account_management.enabled`. Loader versions without this key reject it, so add it after the page loads the new `mpr-ui-config.js`.
- a disabled provider contains only `enabled: false`.
- Google and Apple `returnTo` accept `current-url`, `current-origin`, or a same-origin path with an optional application query. Literal destinations for `returnTo` and `navigateTo` must omit fragments, callback parameters, and credential fields.
- Protected apps must configure a non-empty `sessionPath` for `MPRUI.authenticatedFetch()`.
- each `window.location.origin` must match exactly one environment.

If the config is missing, malformed, or ambiguous, the loader throws and the app halts.

## Shell markup

Render the shell declaratively:

```html
<mpr-header
  id="site-header"
  data-config-url="/config-ui.yaml"
  brand-label="My Application"
  brand-href="/"
  nav-links='[{ "label": "Docs", "href": "/docs" }]'
  sign-in-redirect-url="/app"
  auth-transition='{
    "title": "Opening workspace",
    "message": "Loading your authenticated app surface."
  }'
  horizontal-links='{
    "alignment": "right",
    "links": [
      { "label": "Support", "href": "/support" },
      { "label": "Status", "href": "https://status.example.com", "target": "_blank" }
    ]
  }'
  logout-url="/"
  sign-out-label="Sign out"
>
  <mpr-user
    slot="aux"
    display-mode="avatar"
    logout-url="/"
    logout-label="Log out"
  ></mpr-user>
</mpr-header>

<mpr-footer
  horizontal-links='{
    "alignment": "left",
    "links": [
      { "label": "Docs", "href": "/docs" }
    ]
  }'
  theme-control='{"kind":"switch","choices":{"off":"light","on":"dark"}}'
></mpr-footer>
```

Use one explicit theme control definition for the application.
Set `theme-control` on the component or set `control` through `MPRUI.configureTheme()`.
Each switch must have two different named mode values that cover the full mode catalog.
Each quadrant must have four different named mode values that cover the full mode catalog.
All component definitions must agree with the shared definition.
See [Explicit theme controls](custom-elements.md#explicit-theme-controls) for the schemas and validation rules.

Account menus stay inside the horizontal viewport edges. Open menus update their position after a viewport resize.
Keyboard dismissal returns focus to the account trigger.

Some public login pages need provider controls without a header-owned user menu. For these pages, make the slotted login button the config owner:

```html
<mpr-header brand-label="My Application" brand-href="/">
  <mpr-login-button
    slot="aux"
    data-config-url="/config-ui.yaml"
    button-text="signin_with"
    button-size="large"
    button-theme="outline"
    button-shape="pill"
  ></mpr-login-button>
</mpr-header>
```

The loader applies only `/config-ui.yaml` auth attributes to the button before loading the bundle. The `button-*` attributes remain static page presentation.

For login controls in a dialog, set `auth-target="#site-header"` on `<mpr-login-button>`. The header must own a ready auth controller before the button connects. The button uses the header's provider configuration and controller. It does not create a second session probe. Removing the button leaves the header's controller active. The application owns the dialog and uses the shared auth lifecycle to close it after sign-in.

### Config-driven provider actions

The owning header or login button renders the provider set from `/config-ui.yaml`. Google, Apple, and password can be enabled independently or together. The surface uses one auth controller, and provider actions do not create duplicate session or profile probes.

The header uses compact provider actions with accessible names. The standalone login button uses the presentation in its markup.

The Google and Apple redirect actions embed images from the [Google sign-in assets](https://developers.google.com/identity/branding-guidelines#download-brand-icons) and [Apple button API](https://developer.apple.com/documentation/signinwithapple/incorporating-sign-in-with-apple-into-other-platforms). If the page sets a Content Security Policy, allow `data:` in `img-src`.

Google and Apple redirects use the configured TAuth `startPath` with `tenant_id` and a validated `return_to`. The controller records a restore hint and emits `authenticating` before top-level navigation. TAuth handles the provider callback and session cookies. The returning page uses `sessionPath` and emits the ordinary `mpr-ui:auth:*` lifecycle.

Keep provider secrets and registered callback details in TAuth and its deployment configuration.

### Compact sign-in

Use an icon row when the page already explains that the buttons start sign-in.

```html
<mpr-login-button variant="icon-row" data-config-url="/config-ui.yaml"></mpr-login-button>
```

For a public page that opens the email form on `/app/`, use this provider map under `auth`. The application at `/app/` supplies its own `auth.password` routes for the form.

```yaml
providers:
  google:
    enabled: true
    startPath: "/auth/google/start"
    returnTo: "/app/?billing_plan=pro"
  apple:
    enabled: true
    startPath: "/auth/apple/start"
    returnTo: "/app/?billing_plan=pro"
    label: "Sign in with Apple"
  password:
    enabled: true
    navigateTo: "/app/?auth=password&billing_plan=pro"
```

The row shows the enabled buttons in Google, Apple, and email order. Keyboard focus follows that order. The icons have accessible names. Email navigation leaves the restore hint unchanged. When the user stops the navigation or returns with the browser's Back button, the row is ready for another selection.

The Google redirect requires a TAuth tenant with a registered Google callback. Omit the GIS script on this page.

Each button is a 40 px square on a white background. The gap is at least 5 px. Inside `mpr-header`, the default size follows the header `size`. Set `--mpr-auth-provider-size` on the login button or its container to change the size. The `button-theme`, `button-size`, and `button-shape` attributes do not change an icon row. For example, use `44px` for a mobile header or `48px` for a sign-in panel.

### Password and account actions

Use `<mpr-password-auth>` for public password flows. Set one explicit `mode`: `login`, `signup`, `verify-email`, `reset-start`, `reset-complete`, or `invitation-complete`.

The `signup` form requires an email address and a password, also in the email panel of `<mpr-header>` and `<mpr-login-button>`. The name is optional. The form sends its trimmed value as `display_name`. No configuration is necessary. Show `<mpr-account-panel action="name-change">` on an account page to let users add or change the name later.

For a reset email link, serve the tenant's configured reset page with `mode="reset-complete"` and `token-fragment-parameter="token"`. The form consumes the fragment, keeps its token in private memory, and renders the new password field. After completion, use the normal authenticated lifecycle to open the application. TAuth owns recovery policy and email delivery. Manual-code reset forms omit the fragment attribute and expose their challenge-code field.

```html
<mpr-password-auth
  mode="verify-email"
  auth-target="#site-header"
  token-fragment-parameter="token"
></mpr-password-auth>
```

For a TAuth account invitation, configure `auth.password.invitationCompletePath` as `/auth/password/invitation-acceptances` and `auth.password.invitationPreviewPath` as `/auth/password/invitation-previews`. Serve a tenant-owned HTTPS recipient page with the invitation form.

```html
<mpr-header id="invitation-auth" data-config-url="/config-ui.yaml"></mpr-header>
<mpr-password-auth
  mode="invitation-complete"
  auth-target="#invitation-auth"
  token-fragment-parameter="token"
></mpr-password-auth>
```

Use the standard asset loading order above. TAuth directs the recipient to this page with `#token=<opaque>` appended to its URL. The component retains the token in memory and removes that parameter from browser history. The preview displays the verified email. The recipient chooses and confirms a password, then submits `{ token, password }` through the form. TAuth returns the signed-in profile and issues its normal session cookies. Use the owning controller's `mpr-ui:auth:authenticated` event for application navigation or hydration. The completed form clears its secrets. If the acceptance response is interrupted after the password is set, the recipient can sign in with that email and password.

Set `locale="en"`, `locale="ru"`, or `locale="bg"` on the form for its invitation title, accept button, and field labels. A separate `<mpr-password-auth mode="login">` supplies email/password sign-in without account-creation tabs.

Use `<mpr-account-panel>` for authenticated account actions. Set one explicit `action`: `name-change`, `password-change`, `password-link-start`, `password-link-verify`, `google-link`, `unlink`, or `disable`.

```html
<mpr-account-panel
  action="password-change"
  auth-target="#site-header"
></mpr-account-panel>
```

The config loader applies `auth-config` to both component types. `auth-target` names the owning header or login button when the component is outside that element. Each component uses the owning controller state and never creates a separate session probe.

The `google-link` action requires the GIS provider configuration and renders the official Google Identity Services button.
It requests and refreshes a TAuth nonce through the owning controller. Google
returns the ID token to the JavaScript callback. The component sends the ID
token and nonce to the configured account link endpoint. It does not use One
Tap or a redirect callback.

For `action="unlink"`, provide an `identities` JSON array containing exact
`provider`, `providerId`, and user-facing `label` fields. The component renders
a select control and submits the configured identity. Users do not type opaque
provider subjects.

Every password or account POST uses `credentials: "include"`, `X-Requested-With: XMLHttpRequest`, and `X-TAuth-Tenant`. Successful login, verification, reset completion, and invitation completion produce the same profile state and `mpr-ui:auth:*` events as Google login. Account disable clears that state.

Password and token values remain local to the immediate request. Do not copy them into attributes, events, storage, logs, diagnostics, or profiles. TAuth sends challenge links through Pingwin and puts each token in the URL fragment. Set `token-fragment-parameter="token"` only on the matching verification form. The component takes the token, removes the fragment from browser history, and keeps the value out of public events and profiles.

TAuth owns password policy, challenge lifecycle, cookie issuance, identity rules, and account state. `mpr-ui` owns controls, browser validation, request wiring, status UI, and auth events. Host apps own route protection, app-specific profile data, and bespoke account-policy decisions.

Use `current-url` to return to the current path and safe query values. The controller removes the fragment and any callback or credential parameters. It decodes parameter names and ignores case when it checks them. For example, it removes `%53TATE` and `credential` but keeps `billing_plan=pro` and `auth=password`. A literal `returnTo` or `navigateTo` path with a reserved parameter fails validation. Use `current-origin` for the origin root.

For test automation, `MPRUI.testing.prepareRedirectProvider(target, providerId)` inspects the validated action without navigation. `MPRUI.testing.navigateRedirectProvider(target, providerId)` performs navigation explicitly. The provider ID is `"google"` or `"apple"` for an enabled redirect.

### Multi-provider chooser primitive

When a separate login surface needs provider choice events without an owning auth controller, use `<mpr-auth-provider-chooser>` as a compact UI primitive:

```html
<mpr-auth-provider-chooser providers='["apple","google","email"]'></mpr-auth-provider-chooser>
```

If the page already labels the login choices, keep the chooser to one compact row of square icon buttons:

```html
<mpr-auth-provider-chooser
  providers='["apple","google","email"]'
  variant="icon-row"
></mpr-auth-provider-chooser>
```

This element is not a replacement for the config-driven auth shell. The config loader does not apply provider config to it, and the element does not start provider auth or mark the user authenticated.

Integration rules:

- Treat `providers` as the explicit source of provider order. Do not infer or default provider sets in app code.
- Use `variant="icon-row"` only when the surrounding copy already explains the providers. The buttons stay square and keep accessible labels.
- listen to `mpr-auth-provider:select` only as a provider-choice event
- Listen to `mpr-auth-provider:email-submit` only as a local form-intent event. The event detail omits raw email and password values.
- Treat the built-in Google and Apple marks as chooser cues. They do not prove that the final auth flow satisfies provider rules.
- complete auth through an owning controller or app action layer, then observe the existing `mpr-ui:auth:*` events before revealing authenticated UI
- use `<mpr-header>` or `<mpr-login-button>` for real Apple and Google authentication

What the loader applies automatically:

- one validated `auth-config` JSON object on `<mpr-header>`, `<mpr-login-button>`, `<mpr-user>`, `<mpr-password-auth>`, and `<mpr-account-panel>`
- The markup on `<mpr-login-button>` controls `variant` and `button-*` presentation.

What your template still owns:

- brand copy
- nav structure
- footer structure
- `logout-url`
- slots and theme config
- optional `auth-transition` UX copy
- optional `sign-in-redirect-url` authenticated destination
- optional `auth-transition.completionEvent` name for same-page authenticated hydration

## Login-only button presentation

`<mpr-login-button>` renders the complete enabled provider action set. Without `auth-target`, it owns the auth controller. With `auth-target`, it uses the specified owner's controller.

On initialization, the login button renders accessible provider controls with focus and status feedback. For the [compact sign-in row](#compact-sign-in), enable Google with a redirect. For a Google popup, the controller requests and refreshes the TAuth nonce before it renders the official GIS button. The GIS JavaScript callback receives the ID token.

When TAuth returns HTTP 503 for nonce issuance, the controller retries up to three times with increasing delays and jitter. After the last attempt or a different error response, the control shows its sign-in error. A mounted control starts another nonce request after 30 seconds. Disconnecting the control clears scheduled recovery. The controller cancels pending requests and short retry delays when it disconnects or its auth configuration changes.

A GIS button click emits provider intent. Authentication starts when the Google JavaScript callback returns a credential. Other provider controls stay available if the popup returns no credential.

During credential exchange, the shared component shows a spinner inside the Google control. The accessible status announcement adds no visible text row. The control dimensions and surrounding page positions stay unchanged. Standalone controls include the animation in their injected styles without a dependency on a shared header.

Configure the standard appearance through static element attributes. `/config-ui.yaml` is auth-only and rejects `authButton`:

| Setting | Values | Default |
| --- | --- | --- |
| `variant` | `stack`, `icon-row` | `stack` |
| `button-text` | `signin_with`, `signup_with`, `continue_with`, `signin` | `signin` |
| `button-theme` | `outline`, `filled_blue`, `filled_black` | `outline` |
| `button-size` | `small`, `medium`, `large` | `medium` |
| `button-shape` | `rectangular`, `pill`, `square`, `circle` | `rectangular` |

For a branded page, set the documented custom properties on the component or an ancestor. Do not target generated `.mpr-login-button__*` classes or `[data-mpr-login]` nodes from app CSS.

| Custom property | Purpose |
| --- | --- |
| `--mpr-auth-provider-size` | Side length of each square button in `icon-row`. Defaults to `40px`, scaled by the header `size` inside `mpr-header`. |
| `--mpr-login-button-inline-size` | Control width, for example `100%` inside a login panel. |
| `--mpr-login-button-background` | Control background. |
| `--mpr-login-button-border-color` | Control border color. |
| `--mpr-login-button-color` | Control label color. |
| `--mpr-login-button-hover-background` | Control hover background. |

A session probe occurs only when a restore hint exists.

Tabs on one app origin send their probes one at a time, because TAuth accepts each refresh token once. Sign-in and logout requests also wait for a probe in another tab, for at most 10 seconds. Wait for the unauthenticated event before the app leaves the page after a logout, because navigation can cancel a logout that is not sent yet. The probe requires the Web Locks API. Browsers supply this API only to secure origins, such as HTTPS origins and `localhost`. Without it, the controller emits `mpr-ui:auth:error` with the code `mpr-ui.auth.bootstrap_failed`, and the user must sign in again.

A successful user-menu logout clears its owning header controller before the redirect.
This also applies to a same-page fragment such as `#signed-out`.
The shared controller clears its profile and invalidates previous authentication work after that logout completes.
Applications can update their workspace through the shared unauthenticated event.

### Account changes in another tab

Browser tabs share one TAuth session. A sign-in or sign-out in one tab also changes the session of the other tabs.

When the user returns to a page and it receives focus, its signed-in controller sends one `GET` request to `sessionPath`. It sends no other check until the page loses focus again. A frame inside the page that takes the focus also counts as a loss of focus. After a failed check, a restored connection also starts a check. A sign-in on a page that has no current check is also checked once.

| Session | Result on the page |
| --- | --- |
| Same `user_id` | The page keeps its profile, its forms, and their input. The controller emits no event. |
| Different `user_id` | The controller emits `mpr-ui:auth:authenticated` with the new profile. Account forms start again for the new user. |
| HTTP 204 | The controller emits `mpr-ui:auth:unauthenticated`. |
| Network error, HTTP 408, 425, 429, or 5xx | The user stays signed in, and the controller emits no event. |
| Other HTTP error or an invalid profile | The user stays signed in, and the controller emits `mpr-ui:auth:error`. |

After a failed check, the next return, connection, or account action repeats the check.

The check requires the Web Locks API on the app origin.

An account action waits for this check. A page without focus checks the session before each account action. If the user leaves the page or returns during the check, the action waits for a new check. The controller sends the action only when the session still belongs to the user who requested it.

The `password-change`, `unlink`, and `disable` actions also wait for a session request in another tab, for at most 10 seconds. The controller does not send them without the Web Lock.

The controller rejects an action that it cannot send with one of these codes:

- `mpr-ui.auth.recovery_lifecycle_changed`: the session ended or belongs to a different user.
- `mpr-ui.auth.session_recovery_failed` or `mpr-ui.auth.session_recovery_invalid_profile`: TAuth could not confirm the user, or the wait for the Web Lock ended.
- `mpr-ui.auth.recovery_lock_unavailable`: the app origin has no Web Locks API.

`mpr-ui:auth:authenticated` can follow another `mpr-ui:auth:authenticated` without a sign-out between them. Compare `user_id` in the profile, and replace all data of the previous user when it changes.

The check has these limits:

- A sign-in that another tab completes after the check, while this page has focus, is not visible to the page until the user leaves the page and returns.
- A name that the user did not save can be lost when the page closes without focus or before a check succeeds, because the save must wait for the check.
- Two auth owners on one page do not follow each other. After a new sign-in through one owner, an action through the other owner can run for the new user. Use one auth owner, and connect other elements to it through `auth-target`.

## Protected request contract

App code must wait for `mpr-ui:auth:authenticated`. App code must then use `MPRUI.authenticatedFetch()` for each protected request.

Shared lifecycle events are the only login-state authority for app code. `mpr-ui` owns session calls, refresh results, and auth redirects.

```js
var authHost = document.querySelector('mpr-header');

document.addEventListener(
  'mpr-ui:auth:authenticated',
  async function loadWorkspace() {
    var response = await window.MPRUI.authenticatedFetch(
      authHost,
      '/api/workspace',
    );
    void response;
  },
  { once: true },
);
```

After an HTTP 401 response, `mpr-ui` sends one request to the configured session endpoint. One Web Lock coordinates this request between browser tabs. After a temporary failure, the page releases the lock before it repeats the request.

A local generation record lets concurrent callers use the completed result. The record contains no profile, cookie, token, or credential.

After successful recovery, the API retries a replayable safe request one time. A second HTTP 401 response returns to the caller.

Use this policy only when the server completes authorization before domain work:

```js
var response = await window.MPRUI.authenticatedFetch(
  authHost,
  '/api/products/product-123',
  {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'New title' }),
  },
  { mutationReplay: 'authorization-before-domain-work' },
);
```

The API retries the mutation only when the Fetch API can clone its request. Without the policy, the API recovers the session and returns the first HTTP 401 response.

The protected-request API requires these browser and config inputs:

- A mounted auth host or a controller from `createAuthHeader()`.
- A non-empty configured `sessionPath`.
- Local storage on the app origin.
- The Web Locks API on the app origin.

The API emits these primary error codes for diagnostics:

| Code | Condition |
| --- | --- |
| `mpr-ui.auth.authenticated_state_required` | The app sent a request before authenticated state. |
| `mpr-ui.auth.recovery_config_required` | The auth controller has no recovery scope. |
| `mpr-ui.auth.recovery_storage_unavailable` | The app origin has no local storage access. |
| `mpr-ui.auth.recovery_lock_unavailable` | The app origin has no Web Locks API. |
| `mpr-ui.auth.session_recovery_failed` | A TAuth session request for recovery or an account check failed. |
| `mpr-ui.auth.session_recovery_invalid_profile` | TAuth returned an invalid authenticated profile. |
| `mpr-ui.auth.mutation_replay_policy_invalid` | The mutation replay policy value is invalid. |
| `mpr-ui.auth.request_invalid` | The Fetch API rejected the request input. |

Use these codes for error reporting. Use `mpr-ui:auth:authenticated` and `mpr-ui:auth:unauthenticated` for login state.

## App event handling

Listen for auth events in app code:

```js
document.addEventListener('mpr-ui:auth:authenticated', function (event) {
  var profile = event.detail ? event.detail.profile : null;
  // reveal protected UI and use MPRUI.authenticatedFetch for app data
  void profile;
});

document.addEventListener('mpr-ui:auth:unauthenticated', function () {
  // clear authenticated state
});

document.addEventListener('mpr-ui:auth:status-change', function (event) {
  // inspect event.detail.status when you need the raw auth phase
  void event;
});

document.addEventListener('mpr-ui:auth:error', function (event) {
  // log or surface event.detail.code
  void event;
});
```

If the transition screen does not need app hydration, omit `completionEvent`. The built-in screen hides when auth settles.

If sign-in must open an authenticated route, set `sign-in-redirect-url` on `<mpr-header>`. Let `mpr-ui` navigate after credential exchange succeeds. Do not duplicate that redirect with app-owned `mpr-ui:auth:authenticated` handlers. If the authenticated UI stays on the same page, set `auth-transition.completionEvent`. Dispatch that event after the page is ready.

## Canonical integration rules

- Load auth configuration through `/config-ui.yaml` and `mpr-ui-config.js`.
- Let the owning component call TAuth and Google Identity Services.
- Start GIS sign-in from the official button that the owning component renders.
- Start a Google or Apple redirect only after an explicit user action.
- Use the single `auth-config` provider map on auth components.
- Keep component presentation in documented attributes and custom properties.
- Keep `<mpr-login-button>` child-free.
- Create a new component when the tenant changes.
- Treat only `mpr-ui:auth:*` events as authentication state.
- Keep credentials, callback values, codes, tokens, state, and secrets out of attributes, storage, logs, diagnostics, and redispatched events.

## Controller and namespace APIs

The [architecture reference](../ARCHITECTURE.md#namespace) lists the public JavaScript namespace, including theme, catalog, legal-document, and selection APIs.
The controller from `MPRUI.createAuthHeader()` exposes `startRedirectProvider("google")` and `startRedirectProvider("apple")` for configured redirects. `startAppleSignIn()` starts the same Apple action. Google popup sign-in and account linking use the GIS button.

`MPRUI.testing` contains test-only auth, redirect-provider, and Google Identity driver helpers.
Application code must use the ordinary auth lifecycle.

The development source also supports [auth-form locales](auth-form-locales.md).
The README records their publication status.

## Verification

1. Open the page and confirm `/config-ui.yaml` loads before the bundle.
2. Confirm the template contains `mpr-header`, `mpr-footer`, `mpr-ui-config.js`, `mpr-ui.js`, and `/config-ui.yaml`.
3. Confirm the page does not load `tauth.js` and contains no app-owned password fetch code.
4. For GIS, confirm `POST /auth/nonce` runs before credential exchange.
5. For GIS, confirm `POST /auth/google` succeeds and sets the cookie.
6. Confirm `mpr-ui:auth:authenticated` fires and your app reacts.
7. Confirm logout calls `/auth/logout` and `mpr-ui:auth:unauthenticated` fires.
8. Expire the access session and keep the refresh cookie valid.
9. Confirm one `/auth/session` request runs and the protected request succeeds after one retry.
10. With `<mpr-auth-provider-chooser>`, confirm that provider clicks emit only provider-choice events.
11. Confirm that each `variant="icon-row"` button has an accessible name.
12. Confirm that authenticated UI waits for `mpr-ui:auth:authenticated`.
13. With the chooser email form, confirm that credential values do not appear in events, attributes, storage, logs, or diagnostics.
14. With `<mpr-login-button>`, confirm one visible control per enabled provider.
15. For a Google popup, confirm that GIS initialization and the nonce request occur before the official button renders.
16. For each redirect, inspect the start URL and confirm the configured TAuth origin, tenant, and start path.
17. Confirm `return_to` stays on the app origin.
18. After each redirect, confirm one session restore produces the ordinary authenticated profile event.
19. For email navigation, check the local destination. On the form page, complete login, signup, verification, reset-start, and reset-complete through `<mpr-password-auth>`.
20. If account management is enabled, complete change, link, unlink, and disable through `<mpr-account-panel>`.
21. Sign in as a second user in another tab. Return to the first tab and confirm that it shows the second user and that the account forms contain no input of the first user.
22. Confirm credentials and challenge tokens do not appear in attributes, events, storage, logs, diagnostics, or profiles.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `config-ui.yaml missing auth.tauthUrl` | config omitted a required auth field | Add `tauthUrl` as a string. Use `""` for same-origin auth. |
| `config-ui.yaml has no environment for origin X` | no environment matched `window.location.origin` | Add the current origin to exactly one environment. |
| `config-ui.yaml has multiple environments for origin X` | the origin is duplicated | Make every origin unique across environments. |
| The GIS popup fails to sign in | `/auth/nonce` or `/auth/google` is unreachable | Verify the same-origin auth proxy and path values. |
| An icon row reports a Google configuration error | Google uses GIS fields | Supply the Google redirect fields `startPath` and `returnTo`. |
| Apple button reports a config error | `startPath`, `returnTo`, label, tenant, or TAuth origin is invalid | Supply the complete Apple provider object and use `current-url`, `current-origin`, or a same-origin path. |
| A redirect returns but the shell stays signed out | The TAuth callback did not issue the expected session cookie or `sessionPath` cannot restore it | Verify the TAuth callback, cookie scope, registered app origin, and configured session path. |
| Shell stays signed out after page refresh | The configured session endpoint is missing or returns the wrong status | Expose the configured session path and keep TAuth cookies available to it. |
| A protected request returns `Unauthorized` after idle time | App code used `fetch()` without shared session recovery | Use `MPRUI.authenticatedFetch()` with the mounted auth host. |
| Header works but user menu logout fails | `mpr-user` is missing the config-applied provider map | Keep the config loader in front of the bundle and use `data-config-url`. |
| Provider chooser renders but no auth happens | the chooser is only a UI/event primitive | Use `<mpr-header>` or `<mpr-login-button>` for config-driven provider auth. |
| App reveals authenticated UI after `mpr-auth-provider:select` | provider-choice events were mistaken for auth lifecycle events | Wait for `mpr-ui:auth:authenticated` before showing authenticated UI. |
| Password appears in logs or event output | an integration copied form values outside the shared component request | Remove the app-owned credential path and use `<mpr-password-auth>` or `<mpr-account-panel>`. |

## Demo coverage

- The [overview](../index.html) links to the three demos and previews the video workspace.
- [Components](../demo/components.html) shows navigation, appearance, and content primitives, including both dropdown placements and all section modes.
- [Workspace](../demo/entity-workspace.html) uses local sample data to exercise browsing, selection, pagination, and the detail drawer.
- [Authentication](../demo/tauth-demo.html) previews provider intent events. Its Sign-in and Account views run the selected header or standalone owner with password modes, account actions, a user menu, and diagnostics.

The Providers view shows Apple in the chooser. Completing Apple sign-in requires TAuth deployment configuration, an Apple-registered origin and callback, and the deployment-owned credentials.
