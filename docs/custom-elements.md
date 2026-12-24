# mpr-ui custom elements

This document defines the supported `mpr-ui` custom elements and their integration patterns. The runnable coverage map is in [demo guide](demo-index-auth.md#demo-suite), and the general visual components are collected in [`../demo/components.html`](../demo/components.html).

## Component index

| Family | Elements |
| --- | --- |
| Shell | `<mpr-header>`, `<mpr-footer>`, `<mpr-dropdown>`, `<mpr-theme-toggle>` |
| Authentication | `<mpr-login-button>`, `<mpr-auth-provider-chooser>`, `<mpr-password-auth>`, `<mpr-account-panel>`, `<mpr-auth-diagnostics>`, `<mpr-user>` |
| General content | `<mpr-settings>`, `<mpr-sites>`, `<mpr-legal-document>`, `<mpr-band>`, `<mpr-card>` |
| Entity workspace | `<mpr-workspace-layout>`, `<mpr-sidebar-nav>`, `<mpr-entity-rail>`, `<mpr-entity-tile>`, `<mpr-entity-workspace>`, `<mpr-entity-card>`, `<mpr-detail-drawer>` |

## mpr-header

The header integrates configured Google, Apple, and password providers with TAuth and emits the shared auth lifecycle events.

The header uses one compact square action for each provider. Each action keeps its full accessible name.
Authentication status text wraps within the available header width beside application controls.

### Primary integration path

Serve `/config-ui.yaml`. Render `<mpr-header data-config-url="/config-ui.yaml">`. Let `mpr-ui-config.js` apply one validated `auth-config` provider map before it loads the bundle.

### Auth config owned by the config loader

- `tauthUrl`: Browser-facing TAuth origin. An empty string selects the same-origin proxy.
- `tenantId`: Immutable TAuth tenant identifier.
- `logoutPath`: Same-origin logout path.
- `sessionPath`: Same-origin passive session restore path.
- `providers.google` selects either the popup with `clientId`, `loginPath`, and `noncePath` or a redirect with `startPath` and `returnTo`.
- `providers.apple`: Explicit Apple provider object. Enabled Apple requires `startPath`, `returnTo`, and an Apple-approved `label`.
- `providers.password` enables the inline form with `auth.password` or opens a local page with `navigateTo`. Use one option per configuration.
- `password`: Explicit login, signup, email verification, reset-start, and reset-complete paths, with optional `invitationCompletePath` for tenant account invitations and boolean `resetEnabled` for password recovery.
- `account`: Explicit password-change, password-link, Google-link, unlink, and disable paths, with optional `profilePath` for account name changes.

All three provider keys are required. A disabled provider contains only `{ "enabled": false }`. `returnTo` accepts `current-url`, `current-origin`, or a same-origin path. The config edge rejects unsafe targets, unknown fields, and incomplete provider settings.

### Optional attributes
- `horizontal-links`: JSON string `{ alignment: "left"|"center"|"right", links: [{ label, href/url, target?, rel? }] }` that renders an inline utility link list inside the same row as the other header controls.
- `auth-transition`: JSON string `{ title, message, completionEvent }` that enables the built-in full-screen auth transition surface. The screen appears during auth bootstrap and credential exchange. If `completionEvent` is non-empty, the screen stays visible after authentication until that event is dispatched on `document`.
- `sign-in-redirect-url`: URL that `mpr-ui` navigates to after an interactive sign-in succeeds. With `auth-transition`, the transition remains visible until navigation starts. Restored authenticated sessions do not trigger this redirect.
- `sign-out-label`: Text for the sign-out button.
- `sticky`: `true` or `false` to toggle sticky positioning.

### Slots
- `brand`: Custom brand markup (logo + title).
- `aux`: Custom actions. LoopAware uses this slot for the profile dropdown.

### Auth data attributes
The header updates these attributes when authenticated:
- `data-user-id`
- `data-user-email`
- `data-user-display`
- `data-user-avatar-url`

The auth controller also reflects the current auth phase on the host as `data-mpr-auth-status` with one of:
- `bootstrapping`
- `authenticating`
- `authenticated`
- `unauthenticated`
- `error`

### Events
- `mpr-ui:auth:authenticated` (detail includes `profile`).
- `mpr-ui:auth:unauthenticated`.
- `mpr-ui:auth:status-change` (detail includes `status`, `previousStatus`, and `profile`).
- `mpr-ui:auth:options-change` (the controller emits this event after its configuration changes, with empty detail).
- `mpr-ui:auth:error` (detail includes `code`, optional `message`).
- `mpr-ui:header:error` (header or provider-action failures).
- `mpr-ui:header:signin-click` (detail includes the selected provider).
- `mpr-ui:header:settings-click` (settings button clicked).

### Example (landing)
```html
<mpr-header
  class="landing-header"
  data-config-url="/config-ui.yaml"
  sign-in-redirect-url="/app"
  auth-transition='{
    "title": "Opening LoopAware",
    "message": "Loading your authenticated workspace."
  }'
  horizontal-links='{
    "alignment": "right",
    "links": [
      { "label": "Docs", "href": "/docs" },
      { "label": "Status", "href": "https://status.example.com", "target": "_blank" }
    ]
  }'
  sign-out-label="Sign out"
>
  <span slot="brand">LoopAware</span>
  <mpr-user
    slot="aux"
    display-mode="avatar"
    logout-url="/"
    logout-label="Log out"
  ></mpr-user>
</mpr-header>
```

Use `auth-transition.completionEvent` only when the authenticated UI stays on the same page and must finish hydration before the shared transition clears:

```js
document.addEventListener('mpr-ui:auth:authenticated', function () {
  // After your authenticated app surface has finished loading:
  document.dispatchEvent(new CustomEvent('loopaware:ready'));
});
```

### Script order
Load `mpr-ui.css`, `js-yaml`, and `mpr-ui-config.js`. Expose the bundle through `data-mpr-ui-bundle-src`. Load Google Identity Services (GIS) for Google popup sign-in or account linking. The config loader applies `/config-ui.yaml` before it loads `mpr-ui.js`.

### Google and Apple redirects

The Google and Apple redirect actions build the configured TAuth `startPath` with `tenant_id` and a validated `return_to`. The owning controller records a restore hint and emits `authenticating` before top-level navigation. TAuth handles provider callbacks and session cookies. After return, the controller reads `sessionPath` and emits the shared authentication events.

Browser config and diagnostics contain no Apple service IDs, team IDs, key IDs, private keys, client secrets, callback paths, authorization codes, tokens, or raw state. Apple Developer portal values and server-to-server notifications belong to TAuth and deployment configuration.

## mpr-password-auth

`<mpr-password-auth>` submits email/password actions through an existing auth controller. It never creates a controller or sends an independent session probe.

Required attributes:

- `mode`: `login`, `signup`, `verify-email`, `reset-start`, `reset-complete`, or `invitation-complete`.
- `auth-config`: Applied by `mpr-ui-config.js`.
- `auth-target`: Selector for the owning `<mpr-header>` or `<mpr-login-button>` when the form is not nested inside that auth surface.

Optional `disabled` prevents input and submission. For `verify-email`, `reset-complete`, and `invitation-complete`, `token-fragment-parameter="token"` reads the challenge from the URL fragment and removes it from browser history after the component takes ownership. The form exposes its current state through `data-mpr-password-auth-status`. It emits `mpr-ui:password-auth:submit` and `mpr-ui:password-auth:status`. Event details contain the mode, status, and stable error code only. They never contain names, email values, passwords, or challenge tokens.

The `signup` form asks for a name, an email address, and a password. The email address and the password are required. The name is optional, and its label says so.
The form sends the name without outer whitespace to TAuth as `display_name`. Without a name, TAuth uses the email address as the account name.
Use the `name-change` action of `<mpr-account-panel>` to let users add or change the name later.
The `password-link-start` form of `<mpr-account-panel>` does not ask for a name. TAuth keeps the existing account name.

Set `hide-password-reset` on a standalone `mode="login"` form when the tenant offers password sign-in without password recovery.
Set `auth.password.resetEnabled: false` to disable password recovery across the owning controller and its forms. The value must be a boolean. When omitted or `true`, the shared recovery actions remain available.

The form uses border-box width. It stays inside its owning auth surface at narrow browser widths. In an owning auth surface, the email panel provides sign-in and account-creation tabs. The panel opens below the provider controls. It does not change the header size or page position.

The sign-in form includes “Forgot password?”. This action opens `reset-start` in the same component and keeps the email address.
The reset form includes “Back to sign in”. Navigation clears password fields and puts keyboard focus on the email field.
The header hides its sign-in and account-creation tabs during password recovery.
The component emits `mpr-ui:password-auth:mode-change` with only `{ mode }` after navigation.
The owning panel uses this event to update its tabs.

A successful reset request shows a neutral email confirmation. It does not authenticate the user.
A failed reset completion shows “Send a new reset link”. This action opens `reset-start` and clears the challenge token.
A successful reset completion shows a confirmation and disables the completed form.

For `mode="reset-complete"` with `token-fragment-parameter`, the form removes the link token from the URL after validating its auth context. If recovery is disabled, the form discards the token. If recovery is enabled, the form keeps the token in private memory and renders only the new password field. A missing, empty, or rejected link offers “Send a new reset link”. Attribute updates preserve a pending submission and a successful confirmation in the same auth context. Completion, terminal rejection, navigation, removal, and an auth configuration change clear the private token. A reset form without `token-fragment-parameter` uses an explicit challenge-code field.

TAuth sends signup, reset, and tenant account invitation links through Pingwin. The target page selects the matching form and sets `token-fragment-parameter="token"`. The token remains absent from attributes, events, diagnostics, profiles, navigation requests, and response bodies. Only the immediate verification or completion POST contains it.

Successful `login`, `verify-email`, `reset-complete`, and `invitation-complete` actions update the owning controller and emit the ordinary `mpr-ui:auth:*` lifecycle. `signup` and `reset-start` emit `mpr-ui:account:challenge-issued` from the owning auth host with only the action, accepted status, and expiry time.

```html
<mpr-password-auth
  mode="reset-complete"
  auth-target="#site-header"
></mpr-password-auth>
```

For `mode="invitation-complete"`, enable the password provider and configure `auth.password.invitationCompletePath`. Set `auth.password.invitationPreviewPath` when the provider can verify the invitation and return its recipient email. The form displays that email as text and enables password entry after a successful preview. The recipient types and confirms a new password. Both password fields have a show and hide control. The form sends only `{ token, password }` when the passwords match and the recipient submits. Successful completion clears the token and passwords and authenticates the owning controller with the returned profile.

```html
<mpr-password-auth
  mode="invitation-complete"
  auth-target="#site-header"
  token-fragment-parameter="token"
></mpr-password-auth>
```

The tenant owns the HTTPS recipient route. TAuth appends `#token=<opaque>` to its URL. The component keeps the token in memory and removes the fragment parameter from browser history. The host selects this mode from its route. Only explicit submission accepts the invitation. See the [invitation integration](integration-guide.md#password-and-account-actions) for configuration and lifecycle details.

## mpr-account-panel

`<mpr-account-panel>` requires authenticated state from its owning controller. It renders an explicit signed-out message when the controller is unauthenticated. It does not probe the session independently.

Required attributes:

- `action`: `name-change`, `password-change`, `password-link-start`, `password-link-verify`, `google-link`, `unlink`, or `disable`.
- `auth-config`: Applied by `mpr-ui-config.js`.
- `auth-target`: Selector for the owning auth surface when the panel is not nested inside it.

The `name-change` action shows the account name in one text field. The field is empty when the account name is the account email.
It requires `auth.account.profilePath`. The panel saves the name after a typing pause, when the user leaves the field, and when the user presses Enter. It has no save button.
The form shows its saving, saved, and failure states. One request runs at a time, and a newer edit is saved after it.
A failed save keeps the edit. The panel saves it again on Enter, after the browser reconnects, or after the same user signs in again. If another form saved a different name after the failure, the panel sends the edit only on Enter or after a new edit.
TAuth accepts names of 1 to 200 characters. The panel reports `mpr-ui.account.display_name_required` for an empty name and `invalid_display_name` for a name that TAuth rejects.
The panel also sends an unsaved name when it is removed or when the user navigates to another page. On navigation, it sends the name even if another save is running. A removed panel emits no status events.
Each saved name updates the shared profile, so the owning auth host emits `mpr-ui:auth:authenticated` again for the same `user_id`. Compare `user_id` before you load account data on that event.

```html
<mpr-account-panel action="name-change" auth-target="#site-header"></mpr-account-panel>
```

The `unlink` action normally takes an `identities` JSON array. Each entry has an
exact `provider`, `providerId`, and user-facing `label`. The panel renders these
canonical identities as a selection control. It never asks the user to enter a
provider subject. Obtain the array from the account data owned by the host and
TAuth integration.

To remove the Google method linked through the same controller during the current page visit, set `unlink-recent-google-link` on the panel before linking. TAuth must accept the link before the method appears in the unlink form. The subject stays in controller memory and the panel uses it only for the unlink request. Use this attribute in place of `identities`. The unlink panel reports `empty` before a link is confirmed or after the method is removed.

The panel emits `mpr-ui:account-panel:submit` and `mpr-ui:account-panel:status`. Event details never contain the account name. The owning auth host emits `mpr-ui:account:updated`, `mpr-ui:account:challenge-issued`, or `mpr-ui:account:disabled` after a successful action. Account disable also clears the shared profile and emits the unauthenticated lifecycle.

Each account action requires a current session. When TAuth rejects an expired session with an empty HTTP 401 response, the controller renews the session through `sessionPath` and repeats the action once for the same user. Set `sessionPath` to an endpoint that renews a session, such as `/auth/session`. When the session cannot be renewed, the panel shows its signed-out message.

An account action runs only for the user that the page shows. The browser shares one session between tabs, so a sign-in in another tab can replace the user. After the user leaves the page, the controller checks the session before it sends an account action. If another user signed in, the panel sends nothing, discards the input, and shows its form for that user. See [account changes in another tab](integration-guide.md#account-changes-in-another-tab).

When a Google account belongs to another account, the `google-link` panel states that conflict and reports the code `account_exists`.

The `google-link` action renders the official Google Identity Services button.
The panel requests a TAuth nonce before it renders the button. It refreshes the
nonce while the panel remains connected. Google returns the ID token to the
JavaScript callback. The panel sends the ID token and nonce to
`auth.account.googleLinkPath`. The action does not use One Tap or an OAuth
redirect callback.

Configure the owner's Google provider for GIS when you use `google-link`. A redirect configuration cannot supply the GIS credential for account linking.

```html
<mpr-account-panel
  action="unlink"
  auth-target="#site-header"
  identities='[{"provider":"password","providerId":"person@example.com","label":"Email sign-in (person@example.com)"}]'
></mpr-account-panel>
```

For `password-link-verify`, `token-fragment-parameter="token"` reads and removes the Pingwin-delivered fragment token under the same rules as `<mpr-password-auth>`.

The component keeps the token when attributes change on the same form, including when `disabled` is removed.
Submission, a different form context, or component removal clears the token. Password values are not kept through these changes.

Google controls use the GIS button `state` field to identify the selected action.
Each pending action keeps the nonce active at the time of the click. Another control cannot replace its callback destination.
Disconnected controls and completed actions reject subsequent credential responses.

TAuth owns password policy, challenge delivery, linked-identity rules, cookies, and account state. `mpr-ui` owns the shared forms and browser auth events. Host apps own route protection, app-specific profile fields, and bespoke account-policy decisions.

## mpr-auth-diagnostics

Use `<mpr-auth-diagnostics>` only on non-production diagnostic pages. Set its required `auth-target` selector to the owning auth surface. The element does not discover or create an auth controller. It displays the target status and safe profile identity fields.

```html
<mpr-login-button id="auth-surface" data-config-url="/config-ui.yaml"></mpr-login-button>
<mpr-auth-diagnostics auth-target="#auth-surface"></mpr-auth-diagnostics>
```

`MPRUI.testing.prepareRedirectProvider(target, providerId)` returns the validated start action without navigation. `MPRUI.testing.navigateRedirectProvider(target, providerId)` starts navigation explicitly. Use `"google"` or `"apple"` for a configured redirect.

### Protected requests

Wait for `mpr-ui:auth:authenticated`. Then send protected requests through `MPRUI.authenticatedFetch()`.

```js
var header = document.querySelector('mpr-header');
var response = await window.MPRUI.authenticatedFetch(header, '/api/workspace');
```

After HTTP 401, the API coordinates one session recovery between requests and browser tabs. It retries a replayable safe request one time.

For a mutation, pass `mutationReplay: "authorization-before-domain-work"` only when the server completes authorization before domain work. The request body must be replayable.

## mpr-auth-provider-chooser

The provider chooser renders a compact ordered set of provider actions. It is the shared primitive for pages that need Google, Apple, and email entry points without expanding into separate login panels by default.

This element is a UI and event primitive. It does not create an auth controller or start provider auth. It does not submit credentials or mark the user authenticated. Use the config-driven header or login button for Google or Apple authentication.

### Required attributes
- `providers`: JSON array ordered from `apple`, `google`, and `email`. The array must be explicit and non-empty. Unknown or duplicate providers fail on `mpr-auth-provider:error`.

### Optional attributes
- `variant`: `stack` by default, or `icon-row` for a horizontal row of square icon buttons. The icon-row variant visually hides provider text labels while preserving accessible button names.

Supported provider IDs:

- `apple`
- `google`
- `email`

Missing, malformed, unknown, or duplicate provider lists and unsupported variants fail on the host with `data-mpr-auth-provider-error` and emit `mpr-auth-provider:error`.

Provider actions include compact decorative marks for Google, Apple, and email. They make the choice scannable. The owning header and login button supply the shared provider action styling for real auth.

Stable error codes:

- `mpr-ui.auth_provider_chooser.providers_required`
- `mpr-ui.auth_provider_chooser.providers_invalid`
- `mpr-ui.auth_provider_chooser.unsupported_provider`
- `mpr-ui.auth_provider_chooser.duplicate_provider`
- `mpr-ui.auth_provider_chooser.unsupported_variant`

### Events
- `mpr-auth-provider:select` (detail includes `provider`).
- `mpr-auth-provider:email-submit` (detail includes `provider: "email"` and `action: "login"`; raw email and password values are not included).
- `mpr-auth-provider:email-mode` (detail includes `mode`, currently `reset-start` or `signup`).
- `mpr-auth-provider:error` (detail includes `code` and `message`).

Provider events are DOM-scoped control events. They are not `mpr-ui:auth:*` lifecycle events. They must not prove that a session exists.

### Example
```html
<mpr-auth-provider-chooser providers='["apple","google","email"]'></mpr-auth-provider-chooser>
```

Smaller provider sets use the same compact primitive:

```html
<mpr-auth-provider-chooser providers='["google"]'></mpr-auth-provider-chooser>
<mpr-auth-provider-chooser providers='["google","email"]'></mpr-auth-provider-chooser>
```

When vertical space is tighter and the surrounding login surface already names the providers, use the square icon row:

```html
<mpr-auth-provider-chooser
  providers='["apple","google","email"]'
  variant="icon-row"
></mpr-auth-provider-chooser>
```

Selecting `email` expands the email/password form in place. Selecting Apple or Google emits only the provider selection event. Email submit events omit raw input values. An owning controller sends credentials directly to the configured auth action. It does not store them in attributes, local storage, logs, or secondary events.

## mpr-dropdown

The dropdown element renders a sectioned link menu. It can open above or below its trigger.

### Required attribute

- `menu`: JSON object with `label`, `placement`, and `sections`.

Each section requires `id`, `label`, `mode`, and a nonempty `links` array. `mode` accepts `static`, `expanded`, or `collapsed`. Each link requires `label` and `href`. Optional link fields are `target` and `rel`.

The parser rejects unknown fields, duplicate section IDs, invalid values, and unsupported link protocols. The element reports a rejected menu through `data-mpr-dropdown-error` and `mpr-dropdown:error`.

### Events

- `mpr-dropdown:toggle`: The detail has `open` and `source`.
- `mpr-dropdown:section-toggle`: The detail has `sectionId` and `expanded`.
- `mpr-dropdown:link-click`: The detail identifies the section, link index, and normalized link.
- `mpr-dropdown:error`: The detail has the stable error `code` and `message`.

### Example

```html
<mpr-dropdown
  menu='{
    "label": "Explore",
    "placement": "bottom",
    "sections": [
      {
        "id": "platform",
        "label": "Platform",
        "mode": "static",
        "links": [{ "label": "Docs", "href": "/docs" }]
      },
      {
        "id": "tools",
        "label": "Tools",
        "mode": "collapsed",
        "links": [{ "label": "MPR UI", "href": "https://github.com/MarcoPoloResearchLab/mpr-ui", "target": "_blank" }]
      }
    ]
  }'
></mpr-dropdown>
```

## mpr-footer

The footer renders product links, privacy links, and an optional theme switch.

The footer wraps utility links and controls when the available width is insufficient.
Utility links remain visible without horizontal scrolling at narrow and intermediate widths.

### Common attributes used by LoopAware
- `prefix-text`: Text in the footer brand region.
- `menu`: Sectioned dropdown JSON. It uses the `<mpr-dropdown>` schema and requires `placement: "top"` in a footer.
- `horizontal-links`: JSON string `{ alignment: "left"|"center"|"right", links: [{ label, href/url, target?, rel? }] }` that renders an inline utility link list inside the same row as the other footer controls.
- `privacy-link-href`: URL for the privacy page.
- `privacy-link-label`: Label for the privacy link.
- `theme-control`: JSON that defines the shared control kind and named mode values.
- `theme-config`: JSON with `attribute`, `modes`, `initialMode`, and `storageKey`.
- `base-class`: Optional space-separated classes for the internal footer root. The component mirrors them to the host only when `sticky="false"`. Use them for host utilities such as `mt-auto` in in-flow layouts.
- `sticky`: `true` or `false`.
- `size`: Optional size preset used by some layouts.

### Slots

- `legal`: Text content centered between the privacy link and the theme and brand controls. The text wraps at narrow widths.
- `menu-prefix`: Additional content inside the brand region.

### Theme event
- `mpr-footer:theme-change` (detail includes `theme`).

### Example
```html
<mpr-footer
  id="page-footer"
  privacy-link-href="/privacy"
  privacy-link-label="Privacy • Terms"
  horizontal-links='{
    "alignment": "left",
    "links": [
      { "label": "Docs", "href": "/docs" },
      { "label": "GitHub", "href": "https://github.com/MarcoPoloResearchLab", "target": "_blank" }
    ]
  }'
  menu='{
    "label": "Explore",
    "placement": "top",
    "sections": [
      {
        "id": "products",
        "label": "Products",
        "mode": "expanded",
        "links": [{ "label": "LoopAware", "href": "https://loopaware.mprlab.com" }]
      }
    ]
  }'
  theme-control='{"kind":"switch","choices":{"off":"light","on":"dark"}}'
  theme-config='{"attribute":"data-bs-theme","modes":["light","dark"],"initialMode":"dark"}'
  sticky="false"
></mpr-footer>
```

## mpr-theme-toggle

`<mpr-theme-toggle>` writes through the shared theme manager. Header, footer, document root, body, and configured targets stay on the same mode.

Attributes:

- `theme-control`: JSON with `kind` and `choices`.
- `label`: Visible control copy.
- `aria-label`: Accessible control name.
- `show-label`: Shows the visible label when true.
- `wrapper-class`, `control-class`, `icon-class`: Optional classes for the component-owned nodes.
- `theme-config`: JSON with `attribute`, `targets`, `modes`, `initialMode`, and `storageKey`.

The component emits the shared `mpr-ui:theme-change` event through the theme manager.

### Explicit theme controls

Each application uses one shared control definition and one mode catalog.
Set `theme-control` on a footer or standalone control.
For the JavaScript component API, set `themeControl` to the same object.
Set the application default with `MPRUI.configureTheme({ control: definition })`.

The control definition has exactly two fields: `kind` and `choices`.
Each named choice refers to one `modes` entry by its `value`.
The `choices` field must include every mode exactly once.

- `switch` uses exactly two named fields: `off` and `on`. The fields must refer to different mode values.
- `quadrant` uses exactly four named fields: `topLeft`, `topRight`, `bottomLeft`, and `bottomRight`. The fields must refer to different mode values.
- `cycle` must have an ordered array of different mode values.

```html
<mpr-theme-toggle
  theme-control='{"kind":"switch","choices":{"off":"light","on":"dark"}}'
  theme-config='{"modes":["light","dark"]}'
></mpr-theme-toggle>

<mpr-footer
  theme-control='{"kind":"quadrant","choices":{"topLeft":"default-light","topRight":"sunrise-light","bottomLeft":"default-dark","bottomRight":"forest-dark"}}'
  theme-config='{"modes":["default-light","sunrise-light","default-dark","forest-dark"]}'
></mpr-footer>
```

These examples belong to separate applications.
All explicit definitions in one application must specify the same kind and mode values.
A definition with different mode values fails with `mpr-ui.theme-control.invalid_config`.
Unknown modes, repeated mode values, extra fields, and unknown kinds also fail with this error.
The obsolete standalone `variant` and footer `theme-switcher` attributes fail with this error.

A standalone control must have its own definition or an application definition.
A footer without either definition has no theme control.
Both components adopt an application definition that is set later.
To change the kind and catalog together, use one `MPRUI.configureTheme({ control, modes })` call.
Remove explicit component definitions before this application update.

### Local theme selection

The theme manager keeps each selected mode in `localStorage` under `mpr-ui:theme`.
The record contains `mode.value` for the selected light, dark, or quadrant color.
The manager uses `initialMode` only when no valid recorded mode is available.
The browser keeps records isolated by origin and browser profile.

For apps on one origin, set a different `storageKey` in each app's `theme-config`.
The header, footer, and standalone control use this same configuration field.
The JavaScript API accepts `MPRUI.configureTheme({ storageKey: "my-app:theme" })`.
Components without an explicit key use the manager's current key.
`MPRUI.setThemeMode(value)` also keeps the selection in local storage.

The manager removes a record whose mode is absent from an explicit `modes` list.
The manager reports each invalid record through the error logger.
Storage access errors include the operation and key.
If a write fails, the selected theme does not change.
After a user selection fails, the control restores its previous state.
The control then sends the `mpr-ui:theme-storage-error` event with `{ code, message }`.
This event propagates to parent elements.
The `code` is `mpr-ui.theme.storage_failed`.
Direct API calls throw the storage error. These calls do not send this event.
If configuration cannot read or remove a record, the active theme configuration does not change.

```html
<mpr-theme-toggle
  theme-control='{"kind":"cycle","choices":["light","dark"]}'
  label="Change theme"
  show-label="true"
  theme-config='{
    "storageKey": "my-app:theme",
    "targets": ["body"],
    "initialMode": "light",
    "modes": [
      { "value": "light", "classList": ["theme-light"] },
      { "value": "dark", "classList": ["theme-dark"] }
    ]
  }'
></mpr-theme-toggle>
```

## mpr-login-button

`<mpr-login-button>` renders one action for each enabled Google, Apple, and password provider. Without `auth-target`, it owns an auth controller. Put `data-config-url="/config-ui.yaml"` on this standalone element so the config loader applies one `auth-config` contract before bundle startup.

Set `auth-target` to the selector of an existing auth owner to use that owner's controller and provider configuration. The owner must be ready before the login button connects. The button does not change or destroy the owner's controller. An invalid target sets `data-mpr-auth-error` and emits `mpr-login:error`.

After the owner configuration changes, the button automatically renders the current provider controls. The button removes its event listener when its target changes or it disconnects.

Presentation attributes are static page data:

- `variant="icon-row"` shows one square button per enabled provider in Google, Apple, and email order. Set `--mpr-auth-provider-size` to change the default 40 px side length. The [compact sign-in example](integration-guide.md#compact-sign-in) uses redirects for Google and Apple.
- `button-text`
- `button-theme`
- `button-size`
- `button-shape`

The button emits the shared `mpr-ui:auth:*` lifecycle and `mpr-login:error`. With `auth.password`, email opens the sign-in and account-creation tabs. With `providers.password.navigateTo`, email opens the specified page on the application origin. Apple starts a redirect. Google starts the configured redirect or the GIS popup. An icon row with Google enabled requires the redirect configuration.

```html
<mpr-login-button
  id="login-surface"
  data-config-url="/config-ui.yaml"
  button-text="signin_with"
  button-theme="outline"
  button-size="large"
  button-shape="pill"
></mpr-login-button>
```

For a dialog with an existing header, use the header as the auth owner:

```html
<dialog aria-labelledby="login-title">
  <h2 id="login-title">Sign in</h2>
  <mpr-login-button
    auth-target="#site-header"
    button-text="signin_with"
    button-size="large"
  ></mpr-login-button>
</dialog>
```

## mpr-user

`<mpr-user>` displays the safe profile snapshot from its owning auth controller and performs configured logout. The config loader supplies `auth-config`. The element does not own a separate browser auth path.

The element uses its default avatar when the authenticated provider profile has no avatar URL. `custom-avatar` mode still requires `avatar-url`.

Attributes:

- `auth-target`: Selector for the owning `<mpr-header>` or `<mpr-login-button>` when the menu is outside that authentication surface.
- `display-mode`: `avatar`, `avatar-name`, `avatar-full-name`, or `custom-avatar`.
- `logout-url` and `logout-label`.
- `avatar-url` and `avatar-label` for a presentation override.
- `menu-items`: JSON array of links or action items. A link has `label` and `href`. An action has `label` and `action`.

An explicit target supplies the initial profile and subsequent authentication events without an additional session request.
An invalid target emits `mpr-user:error` and keeps the menu hidden.
If logout fails, the menu remains available and emits `mpr-user:error`.

Events:

- `mpr-user:toggle`
- `mpr-user:logout`
- `mpr-user:menu-item`
- `mpr-user:error`

```html
<mpr-user
  slot="aux"
  display-mode="avatar-name"
  logout-url="/"
  logout-label="Log out"
  menu-items='[
    { "label": "Account", "href": "/account" },
    { "label": "Open settings", "action": "open-settings" }
  ]'
></mpr-user>
```

## mpr-settings

`<mpr-settings>` owns disclosure state for host-supplied settings content. The `panel` slot and default content render inside the controlled panel. A custom trigger can use the `trigger` slot.

Attributes are `label`, `icon`, `panel-id`, `button-class`, `panel-class`, and `open`. The public `open` property and `toggle(force?)` method update the same state. `mpr-settings:toggle` reports `panelId`, `open`, and `source`.

```html
<mpr-settings label="Preferences">
  <div slot="panel">Application-owned settings controls.</div>
</mpr-settings>
```

## mpr-sites

`<mpr-sites>` renders the packaged MPR Lab catalog or an explicit `links` JSON array. Each link uses `label`, `url`, and optional `target` and `rel` fields.

Attributes:

- `variant`: `list`, `grid`, or `menu`.
- `columns`: Grid column count from one through four.
- `heading`: Optional list heading.
- `links`: Explicit link array. Omit it to use `MPRUI.getFooterSiteCatalog()`.

`mpr-sites:link-click` emits the normalized label, URL, target, relation, and index.

```html
<mpr-sites
  variant="grid"
  columns="2"
  heading="MPR Lab network"
  links='[
    { "label": "MPR Lab", "url": "https://mprlab.com", "target": "_blank" },
    { "label": "LoopAware", "url": "https://loopaware.mprlab.com", "target": "_blank" }
  ]'
></mpr-sites>
```

## mpr-band

`<mpr-band>` is a passive themed container. `category` selects `research`, `tools`, `platform`, `products`, or `custom`. The optional `theme` JSON object can set `background`, `panel`, `panelAlt`, `text`, `muted`, `accent`, `border`, `shadow`, `lineTop`, and `lineBottom`. The element preserves its child layout.

```html
<mpr-band category="tools">
  <mpr-card card='{ "id": "tool", "title": "Tool", "description": "Reusable card." }'></mpr-card>
</mpr-band>
```

## mpr-card

`<mpr-card>` renders one project card. Its required `card` JSON object uses `id`, `title`, and `description`, with optional `status`, `icon`, `url`, and `subscribe` data. `theme` applies card-specific palette values.

Events:

- `mpr-card:card-toggle` when the card changes face.
- `mpr-card:subscribe-ready` after optional subscription content is ready.

```html
<mpr-card
  card='{
    "id": "project-card",
    "title": "Project",
    "description": "A reusable project summary.",
    "status": "production",
    "url": "https://mprlab.com"
  }'
></mpr-card>
```

## mpr-legal-document

The legal document element renders shared Marco Polo Research Lab LLC Terms and Privacy pages for apps that want CDN-delivered legal copy with product-specific overrides.

### Common attributes
- `type`: `terms` or `privacy`.
- `product-name`: Product or service name shown in the title and document body.
- `service-description`: Terms-specific service description.
- `service-data-description`: Privacy-specific data description.
- `effective-date`, `effective-date-text`, `last-updated-date`: Date metadata.
- `company-name`, `company-short-name`, `company-form`, `website-url`, `support-email`, `legal-email`, `phone-display`, `phone-href`: Optional profile overrides.
- `profile`: JSON object for bulk profile overrides.
- `extra-sections`: JSON array of `{ id?, heading, paragraphs?, list? }` inserted before contact.
- `sections`: JSON array that replaces the complete generated section list.

All configured strings are escaped before rendering. Use `extra-sections` for app-specific clauses such as AI outputs, refunds, source-site terms, media-provider APIs, trademark disclaimers, or children/family workflows.

### Example
```html
<mpr-legal-document
  type="privacy"
  product-name="Poodle Scanner"
  service-data-description="uploaded product IDs, scan profiles, generated scores, and saved crawl artifacts"
  extra-sections='[
    {
      "id": "source-site-data",
      "heading": "Source Site Data",
      "paragraphs": ["Users are responsible for confirming that source-site usage is permitted."]
    }
  ]'
></mpr-legal-document>
```

## Entity workspace primitives

The entity-workspace kit is a layout-shell layer. It owns chrome, slots, and event boundaries. Host apps still own:

- auth and API calls
- fetching, pagination, and caching
- domain copy and nouns such as playlist, catalog, video, score, or publish state
- action semantics such as queue, rescore, moderate, or publish

The main rule is simple: `mpr-ui` gives you the workspace grammar, but not the business meaning.

### Cross-app mapping

| Generic primitive | YouTube-style app | Product/catalog app |
| --- | --- | --- |
| `<mpr-entity-rail>` | Playlist rail | Catalog rail |
| `<mpr-entity-tile>` | Playlist tile | Catalog tile |
| `<mpr-entity-workspace>` | Video list workspace | Product list workspace |
| `<mpr-entity-card>` | Video row/card | Product row/card |
| `<mpr-detail-drawer>` | Playlist or video details drawer | Product details drawer |
| `MPRUI.createSelectionState()` | Selected video ids | Selected product ids |

### `MPRUI.createSelectionState()`
- Headless multi-select helper.
- Use it when the host app owns the meaning of selection, but the page needs stable selection mechanics.
- Methods: `replace(ids)`, `toggle(id)`, `setSelected(id, selected)`, `clear()`, `reconcile(validIds)`, `getSelectedIds()`, `isSelected(id)`, `count()`.

Example:

```js
const selectedVideoIds = MPRUI.createSelectionState();

selectedVideoIds.toggle("yt-video-123");
selectedVideoIds.setSelected("yt-video-456", true);
selectedVideoIds.reconcile(["yt-video-123", "yt-video-789"]);

console.log(selectedVideoIds.getSelectedIds());
console.log(selectedVideoIds.count());
```

### `<mpr-workspace-layout>`
- Two-region workspace shell with `header`, `sidebar`, and `content` slots.
- Attributes: `sidebar-width`, `collapsed`, `stacked-breakpoint`.
- Event: `mpr-workspace-layout:sidebar-toggle`.
- Default light DOM content falls into the `content` region.

Use it when:

- the page needs a persistent navigation/filter rail on the left
- the main region holds the active collection or detail surface

Example:

```html
<mpr-workspace-layout sidebar-width="18rem" stacked-breakpoint="64rem">
  <div slot="header">
    <h1>YouTube Library</h1>
  </div>

  <mpr-sidebar-nav slot="sidebar" label="Library sections">
    <button data-mpr-sidebar-key="playlists">Playlists</button>
    <button data-mpr-sidebar-key="uploads">Uploads</button>
  </mpr-sidebar-nav>

  <section slot="content">
    <p>Main workspace content goes here.</p>
  </section>
</mpr-workspace-layout>
```

### `<mpr-sidebar-nav>`
- Sidebar list/tree shell that styles keyed controls supplied by the host.
- Attributes: `label`, `dense`, `variant`.
- Event: `mpr-sidebar-nav:change` when a descendant with `data-mpr-sidebar-key` is clicked.
- Default light DOM content becomes the nav list.

Important usage detail:

- the host supplies the actual clickable controls
- each clickable item must include `data-mpr-sidebar-key`
- the component dispatches a keyed change event, but it does not route or fetch anything by itself

Example:

```html
<mpr-sidebar-nav id="youtube-sidebar" label="Library" variant="surface">
  <button data-mpr-sidebar-key="playlists">Playlists</button>
  <button data-mpr-sidebar-key="watch-later">Watch later</button>
</mpr-sidebar-nav>

<script>
  document
    .getElementById("youtube-sidebar")
    .addEventListener("mpr-sidebar-nav:change", (eventObject) => {
      const sectionKey = eventObject.detail?.key;
      console.log("Switch section:", sectionKey);
    });
</script>
```

### `<mpr-entity-rail>`
- Horizontal collection rail with built-in previous/next controls.
- Attributes: `label`, `empty-label`, `show-nav`, `nav-step`.
- Slots: default rail items plus optional `leading` and `trailing` chrome.
- Events: `mpr-entity-rail:scroll-start`, `mpr-entity-rail:scroll-end`.
- Default light DOM content becomes the rail track.

Use it for:

- playlists
- channels
- feeds
- saved searches
- any horizontally scrollable collection summary

Example:

```html
<mpr-entity-rail id="playlist-rail" label="Playlists" nav-step="720">
  <mpr-entity-tile data-playlist-id="PL-001" selected interactive>
    <div slot="title">Launch Queue</div>
    <div slot="meta">12 videos</div>
  </mpr-entity-tile>

  <mpr-entity-tile data-playlist-id="PL-002" interactive>
    <div slot="title">Uploads</div>
    <div slot="meta">8 videos</div>
  </mpr-entity-tile>
</mpr-entity-rail>
```

Notes:

- selection/open behavior for the tiles is still host-owned
- the rail emits scroll boundary events, not domain selection events
- the host usually handles tile clicks with event delegation on the rail

### `<mpr-entity-tile>`
- Generic collection tile shell.
- Attributes: `selected`, `interactive`, `disabled`, `variant`.
- Slots: `title`, `meta`, `badge`, `actions`, `empty`.
- Default light DOM content becomes the `title` region.

Use it to summarize one collection entry. In a YouTube-oriented app that usually means one playlist, channel, or saved search.

Example:

```html
<mpr-entity-tile selected interactive>
  <div slot="badge">Primary</div>
  <div slot="title">Release Playlist</div>
  <div slot="meta">24 videos · updated today</div>
  <button slot="actions" type="button">Open</button>
</mpr-entity-tile>
```

### `<mpr-entity-workspace>`
- Main detail workspace shell for filters, bulk actions, and list content.
- Attributes: `busy`, `empty`, `selection-count`, `can-load-more`.
- Slots: `heading`, `toolbar`, `filters`, `bulk-actions`, `list`, `empty`, `load-more`.
- Event: `mpr-entity-workspace:load-more`.
- Default light DOM content becomes the `list` region.

Use it when one selected collection drives the main detail area underneath the rail.

Typical host-owned behavior:

- map the selected playlist to the active list of videos
- set `busy` while loading the first page
- set `can-load-more` while `nextPageToken` exists
- listen for `mpr-entity-workspace:load-more` and fetch the next page
- update `selection-count` from `MPRUI.createSelectionState()`

Example:

```html
<mpr-entity-workspace
  id="video-workspace"
  selection-count="2"
  can-load-more
>
  <div slot="heading">
    <h2>Playlist Videos</h2>
  </div>

  <div slot="toolbar">
    <button type="button">Queue selected</button>
  </div>

  <div slot="filters">
    <label>
      Search
      <input type="search" />
    </label>
  </div>

  <mpr-entity-card selected density="compact">
    <div slot="title">Video title</div>
    <div slot="summary">Short description</div>
    <div slot="metric">14.2k views</div>
  </mpr-entity-card>
</mpr-entity-workspace>
```

### `<mpr-entity-card>`
- Dense row/card shell for media, summary, metrics, and actions.
- Attributes: `selected`, `interactive`, `disabled`, `busy`, `density`, `layout`.
- Slots: `select`, `media`, `title`, `meta`, `summary`, `metric`, `actions`, `footer`.
- Default light DOM content becomes the `summary` region.
- `layout="row"` is the default. Use `layout="tile"` for a compact card.
- The tile layout puts media on the left and actions at the top right.
- The title can use more than one line. The summary uses the full width below the title and actions.
- Empty optional regions do not use space. State updates keep action controls and keyboard focus.
- Other `layout` values cause an error.

```html
<mpr-entity-card layout="tile">
  <img slot="media" src="cover.jpg" alt="Book cover" width="40" />
  <div slot="title">A title with multiple lines</div>
  <button slot="actions" type="button">Open</button>
  <div slot="summary">The summary uses the width below the title and actions.</div>
</mpr-entity-card>
```

Use it as the row shell for one detailed entity such as a YouTube video.

Example:

```html
<mpr-entity-card selected density="compact">
  <label slot="select">
    <input type="checkbox" checked />
  </label>

  <img
    slot="media"
    src="https://i.ytimg.com/vi/demo/hqdefault.jpg"
    alt="Video thumbnail"
    width="160"
  />

  <div slot="title">How This Playlist Ships</div>
  <div slot="meta">Published 2026-03-08</div>
  <div slot="summary">Short summary for the video row.</div>
  <div slot="metric">28.4k views</div>

  <button slot="actions" type="button">Open</button>
  <div slot="footer">Queued for review</div>
</mpr-entity-card>
```

### `<mpr-detail-drawer>`
- Side drawer shell for richer entity detail.
- Attributes: `open`, `heading`, `subheading`, `placement`, `busy`.
- Slots: `header-actions`, `body`, `footer`.
- Events: `mpr-detail-drawer:open`, `mpr-detail-drawer:close`.
- Default light DOM content becomes the `body` region.

Use it for richer detail that must not replace the main workspace. In a YouTube-style app, this usually means:

- playlist metadata
- playlist actions
- one video’s details
- moderation or publish metadata

Example:

```html
<mpr-detail-drawer
  id="playlist-drawer"
  heading="Playlist details"
  subheading="Selected playlist"
>
  <button slot="header-actions" type="button">Refresh</button>

  <div slot="body">
    <p>Playlist description, ownership, tags, and API metadata.</p>
  </div>

  <div slot="footer">
    <button type="button">Close</button>
  </div>
</mpr-detail-drawer>
```

## YouTube playlists → videos example

The common pattern is:

- playlists in `<mpr-entity-rail>`
- one selected playlist surfaced in `<mpr-detail-drawer>`
- videos for the selected playlist rendered in `<mpr-entity-workspace>`
- each video rendered as `<mpr-entity-card>`
- selected video ids tracked by `MPRUI.createSelectionState()`

Try the [workspace demo](https://ui.mprlab.com/demo/entity-workspace.html) or run `npm run demo:serve` and visit `/demo/entity-workspace.html` locally. The demo loads sample playlists and videos from JSON. Choose a playlist to update the video list, then use a Details button to inspect a playlist or video.

### Markup skeleton

```html
<mpr-workspace-layout id="youtube-workspace" sidebar-width="18rem">
  <div slot="header">
    <h1>YouTube library</h1>
  </div>

  <mpr-sidebar-nav id="youtube-sidebar" slot="sidebar" label="Library">
    <button data-mpr-sidebar-key="playlists">Playlists</button>
    <button data-mpr-sidebar-key="uploads">Uploads</button>
  </mpr-sidebar-nav>

  <div slot="content">
    <mpr-entity-rail id="playlist-rail" label="Playlists"></mpr-entity-rail>

    <mpr-entity-workspace
      id="video-workspace"
      selection-count="0"
      can-load-more="false"
    >
      <div slot="heading">
        <h2 id="video-workspace-heading">Videos</h2>
      </div>
    </mpr-entity-workspace>
  </div>
</mpr-workspace-layout>

<mpr-detail-drawer
  id="playlist-drawer"
  heading="Playlist details"
  subheading="YouTube playlist"
></mpr-detail-drawer>
```

### Minimal host wiring

```js
const playlistRail = document.getElementById("playlist-rail");
const videoWorkspace = document.getElementById("video-workspace");
const playlistDrawer = document.getElementById("playlist-drawer");
const selectedVideoIds = MPRUI.createSelectionState();

let activePlaylistId = "";
let nextVideoPageToken = "";

document
  .getElementById("youtube-sidebar")
  .addEventListener("mpr-sidebar-nav:change", async (eventObject) => {
    const sectionKey = eventObject.detail?.key;
    if (sectionKey === "playlists") {
      await loadPlaylists();
    }
  });

playlistRail.addEventListener("click", async (eventObject) => {
  const tileElement = eventObject.target.closest("mpr-entity-tile[data-playlist-id]");
  if (!tileElement) {
    return;
  }

  activePlaylistId = tileElement.dataset.playlistId || "";
  selectedVideoIds.clear();

  await loadPlaylistDetails(activePlaylistId);
  await loadPlaylistVideos(activePlaylistId);
});

videoWorkspace.addEventListener("mpr-entity-workspace:load-more", async () => {
  if (!activePlaylistId || !nextVideoPageToken) {
    return;
  }
  await loadPlaylistVideos(activePlaylistId, nextVideoPageToken);
});

async function loadPlaylistDetails(playlistId) {
  playlistDrawer.setAttribute("busy", "");
  playlistDrawer.show();

  const playlist = await fetchPlaylistById(playlistId);

  playlistDrawer.removeAttribute("busy");
  playlistDrawer.setAttribute("heading", playlist.title);
  playlistDrawer.setAttribute("subheading", "YouTube playlist");

  const bodySlot = document.createElement("div");
  bodySlot.slot = "body";

  const description = document.createElement("p");
  description.textContent = playlist.description;

  bodySlot.appendChild(description);
  playlistDrawer.replaceChildren(bodySlot);
}

async function loadPlaylistVideos(playlistId, pageToken) {
  videoWorkspace.setAttribute("busy", "");

  const response = await fetchPlaylistVideos(playlistId, pageToken);
  nextVideoPageToken = response.nextPageToken || "";

  renderVideoCards(response.items);

  videoWorkspace.removeAttribute("busy");
  videoWorkspace.setAttribute(
    "selection-count",
    String(selectedVideoIds.count()),
  );
  videoWorkspace.setAttribute(
    "can-load-more",
    nextVideoPageToken ? "true" : "false",
  );
}
```

### Practical notes

- Treat YouTube playlists as the rail-level collection and videos as the workspace-level entities.
- Keep pagination state such as `nextPageToken` in your app code, not in the custom elements.
- Re-render `selection-count` from `MPRUI.createSelectionState()` after every video checkbox change.
- Open the drawer for playlist metadata or one selected video. The drawer shell supports both cases.
- If a playlist has no videos, set `empty` on `<mpr-entity-workspace>` and render your empty-state content through the `empty` slot.

## Shared product directory

Use `createProductMenu` from `product-catalog.mjs` with the shared catalog.
Set the returned object as the `menu` attribute.
Apply `mpr-product-directory` to the host and load `product-directory.css`.
See the [catalog contract](product-catalog.md) for source and distribution requirements.
