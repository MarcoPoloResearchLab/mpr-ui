# Architecture

`mpr-ui` is a browser-delivered web-component library. `mpr-ui.js` registers the `<mpr-*>` element set. It exposes a small `window.MPRUI` namespace for auth controllers, protected requests, theme state, legal documents, catalogs, and selection state. `mpr-ui.css` contains the shared tokens and component styles. `mpr-ui-config.js` validates `/config-ui.yaml`, applies auth configuration to the declared elements, and then loads the bundle.

The custom-element DSL is the primary public surface. Namespace functions exist for browser integrations that need explicit controllers or headless state.

## Delivery and composition

```text
/config-ui.yaml
       |
       v
mpr-ui-config.js ---- validates one origin and one auth contract
       |
       v
  auth-config attributes
       |
       v
    mpr-ui.js -------- registers elements and shared namespace
       |
       +---- shell and content components
       +---- one auth controller per owning auth surface
       +---- shared theme manager
       +---- shared protected-request recovery
```

Applications load the CSS, optional Google Identity Services client, js-yaml, config loader, and bundle marker. The config loader must run before the auth-bearing bundle. Direct TAuth browser clients and template-level auth paths are outside the current contract.

## Public custom elements

| Family | Elements | Ownership |
| --- | --- | --- |
| Shell | `<mpr-header>`, `<mpr-footer>`, `<mpr-dropdown>`, `<mpr-theme-toggle>` | Global page chrome, navigation, sectioned menus, privacy action, and shared theme state |
| Authentication | `<mpr-login-button>`, `<mpr-password-auth>`, `<mpr-account-panel>`, `<mpr-auth-diagnostics>`, `<mpr-auth-provider-chooser>`, `<mpr-user>` | Provider actions, credential forms, account actions, safe diagnostics, provider intent, and authenticated profile menu |
| General content | `<mpr-settings>`, `<mpr-sites>`, `<mpr-legal-document>`, `<mpr-band>`, `<mpr-card>` | Host settings content, site catalogs, legal copy, palette containers, and project cards |
| Entity workspace | `<mpr-workspace-layout>`, `<mpr-sidebar-nav>`, `<mpr-entity-rail>`, `<mpr-entity-tile>`, `<mpr-entity-workspace>`, `<mpr-entity-card>`, `<mpr-detail-drawer>` | Generic collection/detail chrome and event boundaries. Host apps own data and domain behavior |

Every element extends `MPRUI.MprElement`. Connection calls `render()`, observed attribute changes call `update()`, and disconnection calls `destroy()`. Components capture declared light-DOM slots before controlled markup is rendered. Event listeners and document-level handlers are removed during update or disconnection.

The complete attribute, slot, method, and event matrix is in [`docs/custom-elements.md`](docs/custom-elements.md).

## Namespace

| Export | Responsibility |
| --- | --- |
| `createAuthHeader(host, options)` | Create the shared auth controller for a mounted surface. |
| `createAuthOptions(options)` | Validate and normalize an imperative auth contract. |
| `renderAuthHeader(host, options)` | Resolve a host and render the auth header controller. |
| `authenticatedFetch(authTarget, input, init?, policy?)` | Send a protected request with one coordinated session recovery and permitted retry. |
| `resolveAuthProfileSnapshot(authTarget)` | Read the current safe profile snapshot from an auth target. |
| `configureTheme(config)` | Configure the shared theme targets and modes. |
| `setThemeMode(mode)` | Set the active shared theme mode. |
| `getThemeMode()` | Return the active mode. |
| `onThemeChange(listener)` | Subscribe to theme changes and receive an unsubscribe function. |
| `getFooterSiteCatalog()` | Return a clone of the packaged MPR Lab site catalog. |
| `getLegalProfile()` | Return a clone of the shared MPR Lab legal profile. |
| `getLegalDocument(options)` | Build a Terms or Privacy document model. |
| `renderLegalDocument(host, options)` | Render and update a legal-document model. |
| `getBandProjectCatalog()` | Return packaged project-card data. |
| `createSelectionState()` | Create immutable-id selection state for host-owned collections. |
| `createCustomElementRegistry(target?)` | Register custom-element definitions once for the target registry. |
| `MprElement` | Shared custom-element lifecycle base. |

The controller from `createAuthHeader()` exposes `startRedirectProvider(providerId)` for an explicit Google or Apple redirect.
`startAppleSignIn()` starts the Apple action on the same controller.
For Google Identity Services (GIS), the rendered Google button owns the popup and uses the controller nonce and credential methods.

`MPRUI.testing` exposes test-only auth state, redirect actions, and Google Identity driver helpers. Production application behavior must use the ordinary public lifecycle.

## Authentication ownership

### Browser configuration

`/config-ui.yaml` is the only browser auth input. The selected environment contains:

- `tauthUrl`, `tenantId`, `logoutPath`, and `sessionPath`.
- Explicit `providers.google`, `providers.apple`, and `providers.password` entries.
- The complete password route set for inline forms or `providers.password.navigateTo` for email navigation.
- The complete account route set when account panels are used.

The loader applies the validated contract to `<mpr-header>` or `<mpr-login-button>` and to the related password, account, user, and diagnostics elements. One owning surface creates one auth controller. A tenant is immutable after controller initialization.

### Provider flows

Google popup sign-in and Google account linking use the official GIS button.
The controller requests a TAuth nonce before
it renders each button. The controller refreshes the nonce every four minutes
while the control remains connected. Google returns the ID token to the
JavaScript callback. The controller sends the token and nonce to TAuth. These
flows do not use One Tap or an OAuth redirect callback.

Google redirects and Apple sign-in share one controller action. The controller validates `startPath` and `returnTo`, attaches the tenant, records a restore hint, emits `authenticating`, and navigates the top-level page. If navigation fails to start, the controller removes only the hint that this attempt created. TAuth owns provider secrets, callback processing, and session cookies. The returning page restores the session through `sessionPath`.

When the browser restores the sign-in page from the back-forward cache, a persisted `pageshow` event releases the pending redirect and re-enables the provider buttons. This event leaves the session hint unchanged after navigation starts.

Each enabled Google entry selects one flow. `clientId`, `loginPath`, and `noncePath` select GIS. `startPath` and `returnTo` select a redirect. The YAML loader and `createAuthOptions()` reject incomplete or combined settings. A [compact sign-in row](docs/integration-guide.md#compact-sign-in) uses the redirect flow for Google.

The email action opens the configured local `navigateTo` destination without recording a restore hint. An inline password form uses `auth.password` instead. The two configurations are mutually exclusive.

Password and account components resolve the controller from `auth-target` or their owning ancestor. They do not create an independent controller or probe the session. Passwords and challenge values remain local to the immediate request. Public events contain stable status data and no credential values.

`<mpr-auth-provider-chooser>` owns provider-choice presentation and safe intent events only. It does not create an auth controller, start provider mechanics, or establish authenticated state.

### Shared lifecycle

All providers converge on the same events:

- `mpr-ui:auth:status-change`
- `mpr-ui:auth:authenticated`
- `mpr-ui:auth:unauthenticated`
- `mpr-ui:auth:error`

Auth-bearing hosts reflect the current phase through `data-mpr-auth-status`. Authenticated hosts also reflect safe user identity fields used by the shared user menu. Credentials, provider tokens, password values, and challenge values are not reflected.

### Session restore

A page load reads the session only when a restore hint exists. This request can renew the session, and TAuth accepts each refresh token once. A second use of the same token ends the sign-in in every tab. The request therefore runs inside the Web Lock that session recovery uses.

The bundle sends every TAuth request itself. It does not call the functions of the TAuth browser client, even when a page loads that client.

A page that waits for the lock sends its request with the renewed cookies. It reads the hint again first, because another tab can end the session during the wait. It sends no request after a sign-out, or after a sign-in supplied the profile. A running sign-in delays session restore, so an earlier account cannot replace the new one.

The wait for the lock ends after 10 seconds, and a request inside the lock ends after 30 seconds. Session restore treats both results as temporary failures. Retries after a temporary failure start outside the lock, so other tabs can continue.

Logout, Google credential exchange, and the password actions that sign in a user also use the lock. Otherwise the late answer to a session request in another tab could replace their cookies. These requests come from the user, so the controller sends them without the lock when the wait ends or the Web Locks API is missing.

A Web Lock applies to one origin. Pages on different origins that share a session can still renew it at the same time.

### Account checks

Browser tabs share one session cookie, so another tab can replace the signed-in user. The user must leave the page to do this. The controller therefore trusts its account only until the page loses focus.

After that, the next return or account action sends one request to `sessionPath` inside the Web Lock that session recovery uses. A changed `user_id` goes through the ordinary authenticated event, and HTTP 204 goes through the ordinary unauthenticated event. An account action is sent only after TAuth confirms its requester. A failed check keeps the user signed in and the account unconfirmed.

The `password-change`, `unlink`, and `disable` actions replace or end the session. They hold the lock from the check of the requester to the answer, so a sign-in in another tab waits for them. The controller rejects these actions when the wait for the lock ends or the Web Locks API is missing.

A check is valid only while the user stays on the page or away from it. The controller ignores a result that arrives after the user left or returned, and a waiting account action repeats the check.

Only the page with focus starts a check on its own. Each check can renew the session, and concurrent renewals from several origins would end it.

TAuth sends no browser message at sign-in, and sites on other origins can share its session. For these reasons the controller reads the session instead of listening for a message.

### Protected requests

`MPRUI.authenticatedFetch()` sends the initial request with credentials. After HTTP 401 it coordinates one recovery request for the auth URL, tenant, and session path. Concurrent callers and browser tabs share that recovery through Web Locks and a generation record. The record contains result status only.

Replayable `GET`, `HEAD`, and `OPTIONS` requests can run one more time after recovery. A mutation can retry only when the caller declares `mutationReplay: "authorization-before-domain-work"`, the server finishes authorization before domain work, and the request body can be cloned.

## Dropdown and footer ownership

`<mpr-dropdown>` is the only owner of sectioned-menu rendering and interaction. Its required `menu` object contains `label`, `placement`, and `sections`. Each section has a stable `id`, label, mode, and nonempty links collection.

- `static` renders a heading and visible links.
- `expanded` renders an initially open disclosure.
- `collapsed` renders an initially closed disclosure.
- `top` opens above the trigger.
- `bottom` opens below the trigger.

The component owns outside-pointer dismissal, Escape handling, link dismissal, section focus return, viewport clamping, and public menu events. `<mpr-footer>` composes this same element and requires `placement: "top"` for its menu.

## Theme ownership

One shared theme manager applies modes to configured selectors, `document.documentElement`, and `document.body`. A mode can set an attribute value, class list, and dataset values. `<mpr-theme-toggle>` and the footer theme control write through that manager. Header and footer receive the same current mode.

Consumers observe `mpr-ui:theme-change` on `document` or subscribe with `MPRUI.onThemeChange(listener)`.

## General content ownership

- `<mpr-settings>` owns disclosure state and panel visibility. The host owns the settings content and meaning.
- `<mpr-sites>` renders the packaged site list or an explicit catalog and emits normalized link actions.
- `<mpr-legal-document>` builds shared Terms or Privacy copy from the MPR Lab legal profile plus product data. Text is escaped. Product-specific clauses are supplied as structured sections.
- `<mpr-band>` applies palette CSS variables and leaves its child layout unchanged.
- `<mpr-card>` owns card rendering, flip state, CTA behavior, and optional deferred subscription content.

## Entity-workspace ownership

The entity components own layout, slots, loading/empty presentation, scroll controls, selection presentation, and generic events. Host applications own fetches, pagination data, filters, domain names, route changes, selection meaning, and domain actions.

`MPRUI.createSelectionState()` supplies stable selected-ID mechanics without coupling the components to a domain model.

## Validation boundaries

- JSON and YAML configuration is validated at the component or loader edge.
- Unknown fields, invalid enums, duplicate identifiers, incomplete providers, unsafe return targets, and unsupported link protocols fail at that edge.
- Core rendering and interaction logic assumes valid normalized data.
- User-facing strings are escaped before controlled HTML is produced.
- External auth requests use the configured TAuth boundary and `credentials: "include"`.
- UI components do not own app-specific network calls.

## Demonstration coverage

| Demo | Architecture surface |
| --- | --- |
| [`index.html`](index.html) | Shared demo navigation and a featured workspace preview |
| [`demo/components.html`](demo/components.html) | Navigation, appearance, and content specimens with in-place variants |
| [`demo/entity-workspace.html`](demo/entity-workspace.html) | JSON-backed collection and detail composition with selection, filtering, and pagination |
| [`demo/tauth-demo.html`](demo/tauth-demo.html) | Provider intent preview, a choice of header or standalone auth owner, password and account flows, and diagnostics |

## Validation

`make ci` runs Node regression tests, browser-side coverage, and Playwright behavior tests. Public component changes require black-box checks of behavior, visibility, events, focus, and cleanup. Visual demo changes also require a real-browser inspection of the affected pages.
