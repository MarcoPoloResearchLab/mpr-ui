# ISSUES

This active issue tracker contains unresolved, blocked, planning, and recurring work.
Resolved history is in `.mprlab/ISSUES-ARCHIVE.md`.

Read @AGENTS.md (Workflow section), @POLICY.md, and relevant stack guides before implementing changes.

Format: `- [ ] [B042] (P1) {I007} Title`

- `[ ]` open, `[!]` blocked, `[x]` closed.
- Blocked issues (`[!]`) must include a `Blocked:` line in the body.

## BugFixes

- [x] [B079] (P1) Center footer slot content between the controls
  Evidence: The legal slot appends shortcut text after the project menu.
  Requirements: Center the slot between the privacy link and the theme and brand controls. Keep narrow layouts within the viewport.
  Validation: Both stylesheet tests failed before the correction. All nineteen footer browser tests pass after the correction.
  Resolution: The shared legal region centers text and wraps within narrow viewports.
  Full `make ci` passed with 211 Node tests, two runs of 202 browser tests, and the Pages artifact check.

- [x] [B078] (P1) Forward the allocated slot width to the Google button.
  Evidence:
  PoodleScanner landing controls render the personalized Google control inside a cross-origin iframe at the provider default width near 203 pixels while neighboring links fill the slot near 278 to 364 pixels.
  The library never forwards a width to `google.accounts.id.renderButton`, so page styles cannot size the visible control.
  Requirements:
  - Measure the allocated provider slot at render time and forward it as the documented provider `width` minimum, capped at the documented 400 pixel maximum.
  - Forward width only for standard controls with a measurable slot and keep the provider default for hidden surfaces and icon controls.
  - Keep this behavior in mpr-ui without consumer scripts or session logic.
  Validation:
  - Verify the forwarded width and the hidden-surface default through the browser fixture.
  - Run the login-button suite, neighboring auth suites, and the Node suite.
  Results:
  The updated render-call assertion failed before the correction because no width reached the provider.
  All six login-button cases passed after the correction, with 36 neighboring auth cases and 211 Node checks passing.
  Publication:
  Publish this shared correction before the PoodleScanner personalized-geometry fix, which consumes `mpr-ui@latest`.

- [x] [B077] (P1) Keep the account menu available after logout failure.
  Evidence:
  The PoodleScanner shared-menu migration exposed an error path that hides the authenticated avatar after a rejected logout request.
  Both synchronous and asynchronous failures reproduce this behavior in the shared browser fixture.
  Requirements:
  - Preserve the authenticated profile and control dimensions when logout fails.
  - Emit the existing error event with the failure message.
  - Keep the menu available for another logout attempt.
  - Keep this behavior in mpr-ui without consumer CSS or session logic.
  Validation:
  - Verify failure, stable geometry, menu access, and a successful second attempt through the browser.
  - Run final native CI and consumer integration checks.
  Results:
  Both browser cases failed before the correction because the avatar became hidden.
  All eleven account-menu cases passed after the correction.
  Final native CI passed 211 Node checks, 175 browser cases, coverage checks, and Pages artifact validation.
  The consumer candidate passed 50 focused browser checks, including logout failure and a second menu access.
  Publication:
  Publish this shared correction before the PoodleScanner avatar-menu migration.

- [x] [B076] (P1) Keep sign-in progress inside the shared control.
  Source: https://github.com/MarcoPoloResearchLab/mpr-ui/issues/227
  Goal: Authentication progress adds no height to a header, footer, or standalone login control.
  Context:
  PoodleScanner reported a status label below the Google button while authentication succeeded.
  B075 added an internal spinner and removed the pending status from normal layout flow in v4.1.5.
  An existing Chrome tab retained older JavaScript after a normal reload. A hard refresh loaded the corrected styles.
  The existing eight login tests passed but did not cover shared header geometry or standalone animation without the external stylesheet.
  Expected: The standalone spinner animates inside the button with the injected component styles.
  Actual: The standalone spinner remains static because its keyframes require header styles or the external stylesheet.
  Requirements:
  - Keep the progress indicator inside the existing button dimensions.
  - Preserve an accessible status announcement without a visible text row.
  - Keep header, footer, and surrounding content positions unchanged during credential exchange.
  - Keep provider controls available when a Google popup returns no credential.
  - Keep the correction in mpr-ui without application CSS overrides.
  - Preserve the existing video load behavior in PoodleScanner.
  Validation:
  - Verify the initial click, delayed provider response, credential exchange, and recovery at narrow and wide viewport widths.
  - Verify actual spinner animation with injected styles and the external stylesheet.
  - Run final native CI and applicable document checks.
  Results:
  Four new browser cases failed before the correction because the standalone spinner had no active animation.
  The shared auth styles now define their own animation in both delivery forms.
  The new cases cover standalone controls in headers and footers, shared headers, canceled popup intent, and delayed credential exchange.
  All 20 focused browser cases passed after the correction.
  Final native CI passed 211 Node checks, 169 browser cases, coverage checks, and Pages artifact validation.
  The changed prose passed the language checker and scoped review. The governance check reported existing template differences in six unchanged instruction files.
  Publication:
  Verify the deployed consumer with current shared assets after publication. Keep cache activation evidence separate from component validation.

- [x] [B075] (P1) Keep Google login geometry stable during credential exchange.
  Evidence:
  The control height changed from 48 to 66.97 pixels during credential exchange.
  Five login controls initialized Google five times with the same configuration.
  Requirements:
  - Keep the status announcement accessible without a layout change.
  - Show a spinner inside the control during credential exchange.
  - Preserve visible nonce error messages.
  - Match the native Google button dimensions.
  - Reuse Google initialization when the client, nonce, and callback are unchanged.
  Validation:
  Six new browser cases failed before the correction.
  All 13 focused browser cases passed after the correction.
  The tests cover desktop, phone, nonce rotation, and credential callback routing.
  Final `make ci` passed 211 Node checks, 157 browser checks, coverage gates, and Pages artifact validation.
  Publication:
  Source delivery and shared publication are separate operations.

- [x] [B074] (P0) Use the deployed Pinguin gRPC service alias for hosted email.
  The public password signup returned HTTP 502 with `email_challenge_delivery_failed`.
  TAuth could not resolve `pinguin:50051`. The provider publishes `pinguin-grpc:50051` on the shared runtime network.
  Correct the production manifest, its contract test, and the operator documentation.
  Verify email delivery through the public signup flow after deployment.
  Results on 2026-09-15: v4.1.4 completed release, publication, and deployment.
  The dedicated mailbox received the verification and password-reset messages.
  Both public browser forms passed. The old password failed, and the new password restored the same account.
  Resolved: The manifest uses `pinguin-grpc:50051`. The contract test reproduced the mismatch, and complete CI passed after correction.

- [ ] [B072] (P1) Correct stale CDN assets during release activation.
  Goal:
  Activate every required CDN asset for the selected release and identify the exact provider failure when activation cannot complete.

  On September 13, 2026, `make publish` failed for application commit `a53f949acd86f47520be423c201f61a769ffdac2` and release `v4.1.0`.
  Gateway recorded publication receipt `sha256:d209e77dd43582e491ffa0a90c01eba668b3971c07272d0a7dd141bc14795126`.
  The subsequent application script printed six purge requests, then reported `jsDelivr latest/mpr-ui.css did not activate v4.1.0`.
  The overall command exited with status 1.
  Expected: All three assets through both required aliases match the selected release.
  Actual: The CSS through `@latest` remained stale after the activation attempt.

  Read-only checks confirmed the remote release tag identifies the selected application commit.
  All three immutable assets and all three `@4` assets matched the selected release bytes.
  The config and JavaScript through `@latest` matched, but its CSS reported `X-Jsd-Version: 4.0.0`.
  The expected CSS SHA-256 is `5af6a506dc3ca2134481a0b9ec0fdf72dc09baa4ce1cac9d56aa28058a9c528d`.
  The observed CSS SHA-256 is `351bbf6c15054528a651571d8c8bd85536eea76c3e574f9335e6cd413878923f`.
  Both plain URLs and the script's query variants returned that stale CSS during diagnosis.

  The confirmed local defect is incomplete provider result handling in `scripts/activate-jsdelivr.mjs`.
  The script prints its purge message before the request, checks HTTP success, and discards the response body.
  It does not retain the provider request identity, completion status, throttling result, or individual provider results.
  Its terminal error also omits the observed digest and CDN version.
  The original response bodies are unavailable, so the precise provider-side cause remains unresolved.
  A purge rejection, provider failure, or delayed completion must not be asserted without evidence.

  Requirements:
  - Reproduce the actual provider boundary failure before selecting the correction.
  - Validate and retain provider request identities, completion results, throttling results, and individual provider outcomes.
  - Verify immutable release bytes before the first mutable CDN operation.
  - Report the failed URL, expected version, observed version, expected digest, observed digest, and native provider error.
  - Require every declared asset and alias to match the selected release before reporting activation success.
  - Verify the exact public URLs that consumers use. Canonical repository identity does not identify every CDN cache entry.
  - Keep retries bounded and driven by verified provider outcomes.
  - Do not treat an operator retry, increased delay, or new release version as the defect correction.
  - Reuse existing Gateway provider behavior where it supplies the required contract.
  - Name the exact missing generic behavior before introducing a separate application implementation.
  - Keep B073 separate because successful activation handling does not prove rollback.

  Deliverables:
  - Record the provider-level root cause and implement the correction at its owning boundary.
  - Preserve native failure evidence and add public integration coverage.
  - Document the selected installed-runtime integration and any remaining provider limitation.

  Validation:
  - Exercise the real public command with controlled provider responses before implementation.
  - Cover HTTP success with provider rejection, pending completion, throttling, stale CSS, and complete activation.
  - Verify the reported diagnostics identify the actual failing boundary.
  - Run the applicable repository checks after the final source change.
  - Keep live CDN activation separate from fixture validation and subject to publication authorization.

  Evidence: `Makefile`, `scripts/activate-jsdelivr.mjs`, and `tests/deployment-contract.test.js` own the current application flow.
  The [provider purge UI](https://github.com/jsdelivr/www.jsdelivr.com/blob/master/src/views/pages/tools/purge.html) checks completion, throttling, and individual provider results.

  Ownership correction:
  Gateway B566 owns the shared provider diagnostics. Gateway B567 owns the missing restoration contract.
  This repository owns adoption of F014 and removal of the duplicate application script.
  The local implementation declares the CDN assets and uses the installed Gateway command for every lifecycle phase.
  The application script and its duplicate provider tests are removed.
  Public Makefile tests cover execution without a sibling checkout, provider command failure, and an unavailable installed command.
  The initial tests failed because the wrapper required a sibling checkout and the manifest lacked the CDN resource.
  The historical provider response remains unavailable, so the original stale CSS cause is not confirmed.
  Keep this issue open until the required source validation and authorized live activation are verified.
  Source validation passed: `make test-unit` and final `make ci`.
  The final CI included browser coverage, 151 end-to-end scenarios, and the Pages artifact integration check.
  The Governor check reports only the five pre-existing managed-document differences.
  Publication and live activation have not run for these edits.

  Investigation on September 14, 2026:
  The [investigation report](../docs/b072-cdn-investigation.md) and [captured responses](../docs/b072-cdn-evidence.json) record read-only provider checks.
  The original public CSS URL still returns the previous release from the Cloudflare cache.
  The selected immutable CSS, lowercase repository URL, and separate provider hostnames return the correct bytes.
  Query changes and identity, gzip, and Brotli requests still return the stale response through the original URL.
  Response age places its estimated origin time approximately 27 seconds after GitHub release publication.
  A provider-documented race between purge and version-list refresh is the leading explanation, not a confirmed historical purge result.
  The original purge response bodies are unavailable.
  The migration verifies lowercase URLs, while the README and integration guide advertise mixed-case URLs with different observed cache entries.
  This acceptance gap must be corrected before migration can establish freshness of the public delivery URLs.
  B566 improves diagnostics but does not resolve these activation defects.

  Review correction on September 14, 2026:
  The manifest now uses `MarcoPoloResearchLab/mpr-ui`, as used in the README and integration guide.
  An application test compares the declared CDN repository and assets with these public URLs.
  The initial test detected the lowercase repository mismatch.
  A Gateway lifecycle test reproduced publication success while the declared CSS URL returned stale bytes.
  Gateway now keeps the declared CDN repository letter case during normalization and request construction.
  The source identity check still rejects a different repository.
  The application requires a published and installed Gateway runtime with this correction.
  Application source validation passed: `make test-unit` and `make ci`.
  Gateway source validation passed: `make test-jsdelivr` and `make ci`.
  The fixture checks stale CSS rejection, declared URL paths, release receipt preservation, and publication retries.
  Live activation and restoration acceptance remain open.

- [!] [B073] (P1) Restore the previous working release when CDN activation fails.
  Goal:
  Enforce the operator's all-or-nothing deployment contract independently of the activation defect in B072.
  The operation must either complete successfully or fail and restore the complete previously accepted release.
  Blocked: Gateway B567 must supply the generic activation and restoration contract.
  The CDN provider cannot select a previous accepted release for its mutable aliases.

  B072 records the observed activation failure for `v4.1.0` at application commit `a53f949acd86f47520be423c201f61a769ffdac2`.
  After the failure, `@latest` exposed the new config and JavaScript together with CSS that reported `v4.0.0`.
  Expected: Failure restores the previous working release and verifies its assets and behavior.
  Actual: The command exited with status 1 and left mixed release assets exposed.
  No rollback ran.

  `Makefile` invokes the application CDN script after Gateway has sealed its publication receipt and returned success.
  The script has no capture of the previous accepted release, rollback operation, or restored-state verification.
  Its error handler only prints an error and sets the process exit status.
  The successful inner publication receipt does not establish success of the complete operator command.
  A later successful retry would not satisfy the missing rollback requirement for the failed operation.

  Requirements:
  - Capture the complete previously accepted release and its verification evidence before changing any public alias.
  - Define the operation boundary to include all required public asset changes and their acceptance checks.
  - On activation failure, restore all affected public aliases to the previously accepted release.
  - Verify restored asset identities, bytes, and required browser behavior before declaring rollback complete.
  - Preserve the original failure and record each rollback result separately.
  - If rollback fails, report that failure and the exact remaining public state without claiming restoration.
  - Keep the operator command failed after rollback because the requested release did not activate.
  - Report complete success only after every required acceptance check passes.
  - Preserve immutable release artifacts, historical receipts, and unrelated application state.
  - Do not rewrite Git history or immutable tagged assets as a rollback mechanism.
  - Identify any provider limitation that prevents restoration before claiming the all-or-nothing contract is implemented.
  - Do not close this issue merely because B072 is fixed or the application adopts Gateway F014.

  Deliverables:
  - Implement rollback and durable operation evidence at the owning lifecycle boundary.
  - Document the exact restored state and the behavior when restoration cannot complete.
  - Preserve application asset policy while keeping shared lifecycle behavior generic.

  Validation:
  - Reproduce partial activation through the public command before changing production behavior.
  - Inject a failure after each mutable provider boundary and during final verification.
  - Verify restoration of the complete previous release after each failure.
  - Cover interruption, rollback interruption, rollback failure, and a competing newer release.
  - Prevent rollback from overwriting a newer accepted release owned by another operation.
  - Verify consistent browser assets and working controls after restoration.
  - Run the applicable repository checks after the final source change.
  - Keep authorized live rollback qualification separate from local integration evidence.

- [x] [B071] (P1) Keep footer links visible at intermediate widths
  Goal: Show every footer link without horizontal scrolling.
  Evidence: NameSignal at 794 pixels clips its utility links inside a horizontal scrollbar.
  Requirements: Let the shared footer wrap links and controls when space is insufficient. Keep links and dropdown controls accessible.
  Deliverables: Update the standalone CSS and the styles inside the shared bundle. Cover both delivery paths through browser tests.
  Validation: Baseline native CI passed. Verify 390, 794, and 1280 pixel widths before and after the change.
  Validation: The new 794-pixel browser scenario failed before the change. All 11 focused browser scenarios passed after the change.
  Validation: Final native CI passed, including 147 browser scenarios in each browser suite. Shared publication remains a separate step.

- [!] [B070] (P1) Keep the lifecycle fixture output portable in hosted CI
  Goal:
  The lifecycle delegation fixture accepts the same public output on macOS Make and GNU Make.
  Evidence:
  Hosted CI run `34575628430` failed because GNU Make added directory entry and exit messages to the nested fixture output.
  Requirements:
  - Suppress Make directory messages at the fixture process boundary.
  - Preserve the exact release and deployment delegation assertions.
  - Keep production lifecycle commands unchanged.
  Validation:
  - Run the focused lifecycle contract test.
  - Run final native CI.
  - Verify hosted CI on the corrected commit.
  Results:
  - The focused lifecycle contract test passed.
  - Native CI passed 210 Node checks, 141 browser coverage checks, 141 end-to-end checks, and Pages artifact validation.
  - The production lifecycle recipes are unchanged.
  Blocked:
  Hosted CI requires the corrected source on the pull request branch.

- [!] [B069] (P1) {B068} Remove empty status space from standalone login controls
  Goal: An empty authentication status adds no height to a standalone login control.
  Evidence:
  PoodleScanner measured a 56.89-pixel login shell beside 36-pixel navigation links after the provider-map migration.
  The empty status paragraph retains its minimum height and grid gap outside a shared header.
  Requirements:
  - Hide empty status paragraphs for every shared authentication surface.
  - Preserve visible error messages and their accessible status role.
  - Restore the original control height after an error clears.
  Validation:
  - Reproduce the empty space through the real standalone login fixture.
  - Verify narrow and wide geometry before an error, during an error, and after recovery.
  - Pass native CI before source delivery.
  - Qualify the published candidate with application migrations separately.
  Preparation:
  - The empty-status rule now applies to every shared authentication surface.
  - Both new browser cases failed before the CSS change and passed after it.
  - Native CI passed 210 Node checks, 141 browser checks, coverage, and Pages artifact validation.
  Blocked: Hosted qualification, shared publication, and final application qualification remain pending.


- [!] [B068] (P1) Keep authentication errors within the header width
  Goal: Google startup errors remain readable beside application controls at narrow viewport widths.
  Requirements:
  - Let the shared auth region shrink within the available header width.
  - Preserve application controls and visible error text.
  - Preserve normal provider actions and account menus.
  Validation:
  - Reproduce overflow through Google nonce failure in a real browser.
  - Verify narrow and wide header geometry and readable status text.
  - Run final native CI and retain publication as a separate gate.
  Preparation:
  - The auth region can shrink beside application controls, and status text wraps within that region.
  - The new browser regression first failed at 320 and 390 pixels.
  - Final native CI passed 210 Node checks, 139 end-to-end checks, coverage, and Pages artifact validation.
  Blocked: The stacked PR requires hosted qualification, shared publication, and final application qualification.

- [!] [B067] (P1) Clear header authentication after same-page logout
  Goal: A successful user-menu logout leaves its owning header signed out.
  Evidence:
  Prompt Bubbles returns HTTP 204 from logout and navigates to `#top`.
  The user menu clears its profile, but its owning header retains authenticated state.
  The session watcher skips reconciliation while its controller reports authenticated state.
  Requirements:
  - Complete the owning controller logout after the user-menu operation succeeds.
  - Clear its profile and invalidate previous authentication work.
  - Preserve one logout request and the selected redirect.
  Validation:
  - Reproduce the defect with a real header and controlled Google and TAuth responses.
  - Verify visible sign-in controls and a subsequent sign-in at both viewport widths.
  - Run final native CI and record publication separately.
  Results:
  Both regressions failed before the controller change.
  The focused account and protected-request suite passed 28 checks.
  Final native CI passed Node checks, coverage, 136 end-to-end checks, and Pages artifact validation.
  Blocked:
  The stacked PR requires hosted CI after its base satisfies the workflow filter.
  Shared publication and consumer qualification remain pending.

- [!] [B066] (P1) Keep the account menu inside the viewport
  Goal: A user can select each account action at narrow viewport widths.
  Evidence:
  - Social Threader I003 loads the real shared candidate at a 390-pixel viewport width.
  - The sign-out control begins 120.6 pixels beyond the left viewport edge.
  - Pointer activation dismisses the menu without a logout request.
  Requirements:
  - Keep the account menu inside both horizontal viewport edges.
  - Reuse the dropdown positioning calculation.
  - Update the position when an open menu encounters a viewport resize.
  - Preserve keyboard dismissal, focus, and logout behavior.
  Validation:
  - Add a real-header regression before the source fix.
  - Verify narrow and desktop widths, resize, hit testing, and logout.
  - Run final `make ci` and the Social Threader candidate checks.
  Results:
  - Both new viewport regressions failed before the source fix.
  - All 13 account-menu and dropdown checks passed after the fix.
  - Full local CI passed: 210 Node checks, 134 end-to-end checks, coverage, and Pages artifact validation.
  - Social Threader passed all four candidate flows at local and hosted origins, at mobile and desktop widths.
  - The application uses digest-verified shared revision `7c2f9e36453c6081db7641b7efae00c6e271fa39`.
  Blocked:
  - Hosted CI accepts only PRs into `master`. This PR is stacked above I009.
  - Shared publication and public acceptance remain user-owned gates.

- [-] [B064] (P1) {B059} A Google popup attempt can lock the other auth controls.
  Goal:
  The provider controls stay available until Google returns a credential.

  Expected:
  A Google button click opens the provider flow. The email and Apple controls stay available if that flow does not return a credential.

  Actual:
  The Google click listener sets an authentication state before Google returns a credential. This state disables the other provider controls without an end event.

  Requirements:
  - Treat the Google button click as provider intent only.
  - Set the authentication state when Google returns a credential.
  - Keep the other provider controls available after a canceled or rejected Google popup.

  Deliverables:
  - Correct the Google button state transition.
  - Add browser coverage for a Google attempt that returns no credential.
  - Update the integration documentation and changelog.

  Validation:
  - Select the Google control without a credential callback.
  - Verify that the email control stays available.
  - Run `make ci` after the final source, test, and documentation changes.

- [-] [B063] (P1) {F010} The header email form exceeds the available width.
  Goal:
  The header email form stays inside the browser viewport at each supported width.

  Expected:
  The header aligns the email form with the provider controls and contains each form control.

  Actual:
  The email form uses content-box width. Its padding and border can extend past the viewport edge.

  Requirements:
  - Use border-box width for the password form host and its controls.
  - Keep the compact header provider controls unchanged.
  - Keep the email form inside the viewport at narrow widths.

  Deliverables:
  - Correct the password form sizing rules.
  - Add browser coverage for the header email form at narrow widths.
  - Update the component documentation and changelog.

  Validation:
  - Open the email form in the header at each test width.
  - Verify that the form and its controls stay inside the viewport.
  - Run `make ci` after the final source, test, and documentation changes.

- [-] [B062] (P1) {B059,B061} The public auth controller retains the obsolete Google One Tap methods.
  Goal:
  The public auth controller exposes only the current button-based Google authentication contract.

  Expected:
  Google authentication starts only from an official Google Identity Services button.

  Actual:
  `startGoogleSignIn()` and `startProvider("google")` still call the Google One Tap prompt.

  Requirements:
  - Remove the programmatic Google One Tap methods from the auth controller.
  - Remove the unused Google prompt attempt state.
  - Keep Apple redirect actions available through `startAppleSignIn()`.
  - Keep the official Google button and JavaScript credential callback as the only Google start and return paths.
  - Remove obsolete prompt options from unauthenticated state updates.

  Deliverables:
  - Remove the obsolete controller methods and state.
  - Replace tests that call the obsolete methods with button-lifecycle tests.
  - Update the architecture, API, integration, and release documents.

  Validation:
  - Confirm that the public controller does not expose a Google prompt method.
  - Confirm that Google sign-in and account linking use official rendered buttons.
  - Confirm that Apple sign-in still uses its explicit redirect method.
  - Run `make ci` after the final source, test, and documentation changes.

- [-] [B061] (P1) {B059,F010} Google account linking uses the obsolete One Tap prompt.
  Goal:
  The account panel starts a real Google popup flow with the official Google Identity Services button.

  Expected:
  An authenticated user can select the official Google button and link the returned identity through TAuth.

  Actual:
  The account panel submits a custom button and calls the One Tap prompt. This action can end without a visible Google flow.

  Requirements:
  - Render the official Google Identity Services button in the `google-link` account panel.
  - Bind the button to a valid TAuth nonce.
  - Send the returned ID token and nonce to `auth.account.googleLinkPath`.
  - Refresh the nonce while the account panel remains connected.
  - Remove the obsolete account-link prompt path.
  - Keep account status and error events free of credentials and nonce values.

  Deliverables:
  - Reuse the shared Google button renderer in the account panel.
  - Remove the prompt-based Google link controller state.
  - Add unit and browser coverage for the button and identity exchange.
  - Update the component, integration, architecture, demo, and release documents.

  Validation:
  - Sign in on the local demo.
  - Select the account panel Google button and complete the real provider flow.
  - Verify that TAuth records the linked identity.
  - Verify nonce refresh and cleanup behavior.
  - Run `make ci` after the final source, test, and documentation changes.

- [-] [B060] (P1) {F010} The local demo can show an old component bundle.
  Goal:
  The Docker demo always serves the current files from the primary checkout.

  Expected:
  A browser reload shows the current HTML, JavaScript, and CSS files.

  Actual:
  gHTTP responses do not include a cache policy. The browser can reuse old demo files after the source changes.

  Requirements:
  - Set `Cache-Control: no-store` for all local frontend responses.
  - Keep the same-origin `/auth` proxy behavior.
  - Keep the local demo on `http://localhost:4443`.
  - Do not add query parameters to application asset URLs.

  Deliverables:
  - Update the Docker frontend configuration.
  - Add a unit contract for the response header policy.
  - Update the local demo instructions and release notes.

  Validation:
  - Start the stack with `make up`.
  - Verify that HTML, JavaScript, and CSS responses use `Cache-Control: no-store`.
  - Change a served file and verify that a normal browser reload shows the new content.
  - Run `make ci` after the final source, test, and documentation changes.

- [-] [B059] (P1) {F010} Google sign-in does not open in the local demo.
  Goal:
  The Google control starts a real Google popup flow on the local HTTP demo and the public HTTPS demo.

  Expected:
  The Google control opens the Google account flow. TAuth creates a session after it validates the returned ID token and nonce.

  Actual:
  The control calls the Google One Tap prompt. The local HTTP demo blinks and does not show an account flow.

  Requirements:
  - Render the official Google Identity Services button for the popup flow.
  - Bind the rendered button to a valid TAuth nonce.
  - Refresh the nonce before it expires while the control remains connected.
  - Remove each nonce timer when its auth controller disconnects.
  - Keep the JavaScript credential callback as the only Google return path.
  - Do not add an OAuth redirect callback to the mpr-ui Google flow.
  - Support Google-only and mixed-provider controls.
  - Keep the provider controls compact on small and large viewports.
  - Use real Google credentials. Do not add a simulated provider.

  Deliverables:
  - Update the auth controller and provider action renderer.
  - Update the Google button presentation for header and standalone controls.
  - Add browser coverage for the rendered button and nonce lifecycle.
  - Update the integration, architecture, demo, and release documents.

  Validation:
  - Start the local demo at `http://localhost:4443`.
  - Select the Google control and verify that Google shows the account flow.
  - Complete Google authentication and verify that TAuth restores the session.
  - Verify the same JavaScript callback contract at `https://ui.mprlab.com`.
  - Verify the nonce refresh and controller cleanup behavior.
  - Run `make ci` after the final source, config, test, and documentation changes.

  Progress 2026-09-05:
  Google saved `http://localhost` as an authorized JavaScript origin for the configured client.
  The local email test passed without browser errors after this change.
  The complete live suite then reported two passes and five missing-Apple failures.
  Real Google authentication on the hosted site remains necessary for acceptance.

- [ ] [B058] (P1) {F010} The local demo uses a simulated Apple provider.
  Goal:
  The public and local demos use the real Apple provider through one hosted TAuth callback.

  Expected:
  The Apple control opens Apple. TAuth creates a session only after it validates the Apple response.

  Actual:
  The local Apple service accepts the action without an Apple request. The service then creates a fixture identity.

  Local demo acceptance still requires the hosted Apple flow for both allowed local origins.
  Production progress on 2026-09-15: the private input contains the real Apple configuration and replacement key.
  The public v4.1.4 demo completed Apple authentication in Firefox, including a second sign-in after logout.
  Google sign-in, email verification, and password reset also passed on the public demo.

  Requirements:
  - Remove the simulated Apple service and its fixture key.
  - Use `https://tauth-api.mprlab.com/auth/apple/callback` as the Apple callback.
  - Allow `https://ui.mprlab.com` as a TAuth tenant origin.
  - Allow `http://localhost:4443` and `http://127.0.0.1:4443` as TAuth tenant origins.
  - Keep the local browser URL on HTTP.
  - Keep Apple credentials in the canonical private deployment input.
  - Enable the Apple control only after the real provider config is completed.
  - Preserve Google and password authentication.

  Deliverables:
  - Remove the simulated provider from the local Compose runtime.
  - Add the real Apple settings to the F010 TAuth tenant.
  - Configure the public and local browser environments to use the hosted TAuth tenant.
  - Add browser acceptance coverage for each allowed demo origin.

  Validation:
  - Start the local demo at `http://localhost:4443`.
  - Select the Apple control and verify that Apple receives the authorization request.
  - Complete Apple authentication and verify that the local demo restores the hosted TAuth session.
  - Repeat the authentication at `https://ui.mprlab.com`.
  - Verify that no simulated provider code or fixture key remains.
  - Run `make ci` after the final source, config, and documentation changes.

  Progress 2026-09-05:
  The local browser config sets `auth.providers.apple.enabled` to `false`.
  The live test previously required only Google and email controls. The default CI suite excludes the live tests.
  Four new browser tests reproduced the missing Apple control on all authentication pages.
  `make test-demo` now runs the live acceptance suite.
  Apple web authentication is configured for `com.mprlab.ui` under team `Z9ZW6HDGML`.
  The primary App ID is `com.mprlab.ui.primary`. The callback is `https://tauth-api.mprlab.com/auth/apple/callback`.
  Apple registered key `FSPJR9M37P` for this primary App ID.
  Apple reports a completed download, but the private key file is not available in the local filesystem.
  The local Apple endpoint still returns `404` with `apple_login_not_configured`.
  The hosted endpoint returns `403` for the current local request.
  The private key, hosted tenant configuration, and real Apple authentication remain necessary for acceptance.

- [!] [B027] (P1) gix sync: prevent creating a new branch when an explicit target branch is provided.
  Goal:
  Make `gix sync <branch>` commit and push uncommitted changes to the named branch. Do not create a new branch in this mode.

  Blocked: The Gix repository owns this command. File this work in the Gix tracker before implementation.

  Requirements:
  - Preserve the current new-work-branch behavior when the user runs `gix sync` without a branch argument.
  - Commit working-copy changes to the named branch when the user runs `gix sync <existing-branch-name>`.
  - Push those commits to the named branch remote without creating a new branch.
  - The behavior must be consistent regardless of the current checked-out branch when an explicit target branch is provided.
  - Do not silently discard or stash changes. All uncommitted changes at sync time must end up in commits on the target branch.
  - Error clearly if the specified branch does not exist or cannot be checked out, without making partial or unexpected changes.
  - Preserve existing logging and UX patterns. Do not report branch creation in explicit target branch mode.

  Deliverables:
  - Updated `gix sync` implementation (and any related helpers) that distinguishes between `gix sync` and `gix sync <branch>` semantics as described.
  - Any new or updated configuration or flags needed to support the clarified behavior, documented inline in code comments.
  - Inline code comments that explain when the command creates a new branch or commits to an existing branch.
  - Updated user-facing help/usage text for `gix sync` to describe behavior with and without an explicit branch argument.
  - Unit or integration coverage for `gix sync` on master and `gix sync master` on master.
  - Coverage for `gix sync master` from another branch and for the absence of unintended branch creation.

  Validation:
  - Reproduce the original scenario:
    - Start on `master` with uncommitted changes.
    - Run `gix sync master`.
    - Confirm that:
      - No new branch (e.g., `gix/add-...`) is created.
      - New commits containing the previous uncommitted changes are created on `master`.
      - `master` is pushed to the remote as expected.
  - Run `gix sync` on `master` with uncommitted changes. Confirm that it creates and uses a new work branch.
  - Run `gix sync master` from another branch with uncommitted changes. Confirm that it commits and pushes the changes to `master`.
  - Confirm that the explicit target command creates no extra branch.
  - Verify that attempting `gix sync <nonexistent-branch>` produces a clear error and leaves the repository state unchanged apart from any safe checks performed.
  - Confirm logs and CLI output no longer describe branch creation when an explicit existing target branch is provided.

- [x] [B080] (P1) Preserve the TAuth palette after a header update.
  Goal: Keep the shared mode catalog, active mode, quadrant selection, and saved palette consistent.
  Evidence:
  An isolated browser used TAuth's vendored v4.3.2 assets and its actual palette initializer.
  A `brand-label` update reset the four-mode catalog to `dark` and `light`.
  The picker and saved palette retained `sunrise-light`.
  After ArrowRight, the picker showed `default-light`, but the manager retained `dark`.
  The scan found no application-authored header attribute update after mount.
  Deployed-production impact remains unverified.
  Requirements:
  - Add a browser regression through the public header attribute and quadrant control.
  - Verify the current library candidate before any further shared implementation change.
  - Preserve the four-mode catalog after an unrelated header update.
  - Keep the active mode, page palette, control selection, and saved choice consistent.
  - Update TAuth's vendored assets and explicit control configuration together.
  Validation:
  - Verify pointer selection, keyboard selection, and restoration after reload for all four palette modes.
  - Run the affected repositories' required CI checks after the final implementation changes.
  - Use the reproduction and source references in GitHub issue #238.
  Resolution:
  The current candidate passed the reproduction with the actual TAuth initializer before the asset copy.
  TAuth now uses the explicit quadrant control and its existing palette storage key.
  Failed selections restore the control and send a public storage error event.
  Browser tests verify all four modes, header updates, reload, synchronization, failure recovery, and cleanup.
  Final CI passed in TAuth and MPR UI. Independent review found no remaining defects.
  The coverage run retried one existing B048 browser failure. The separate browser suite passed all 288 tests.
  TAuth B135 records the application change. Release, publication, deployment, and public verification remain pending.
  Files: `mpr-ui.js`, `tests/e2e/theme-control.spec.js`, `docs/custom-elements.md`, and TAuth palette files.
  Reference: https://github.com/MarcoPoloResearchLab/mpr-ui/issues/238

- [x] [B081] (P1) Give the complete email panel a background.
  Goal: Keep page content below the email panel out of view.
  Evidence: The header email panel has no background around its tabs and between its controls.
  Requirements:
  - Apply the theme surface color to the complete email panel.
  - Use an opaque elevated surface in the light theme.
  - Preserve sign-in, account creation, and password reset controls.
  Validation:
  - Verify dark and light themes at mobile and desktop widths.
  - Verify external and embedded styles through browser tests.
  - Run `make ci` after the source changes.
  Resolution: The complete email panel uses the theme surface color and control radius.
  Four browser cases failed before the correction. All eight new cases passed after the correction.
  Final `make ci` passed 212 Node tests, both runs of 300 browser tests, coverage checks, and the Pages artifact check.
  Independent review found no defects. Publication remains pending.

- [x] [B082] (P1) Keep the reset token in the shared form.
  The shared form removes the token from the link and uses the token in the password reset request.
  Browser tests verify the reset result, the error display, and removal of the token.

## Improvements

- [ ] [I008] (P1) Define one runtime theme update contract for shell components.
  Goal:
  Header and footer consumers can update the active theme through one public runtime contract.

  Requirements:
  - Define one public API that updates the shared theme state.
  - Keep `theme-config.initialMode` as the startup value only.
  - Reject the obsolete `theme-mode` attribute with the current error.
  - Use the shared theme manager for the header, footer, and `<mpr-theme-toggle>`.
  - Emit the current `mpr-ui:theme-change` event after a successful update.

  Deliverables:
  - Add the runtime theme update API and public documentation.
  - Update component examples that change a theme after startup.
  - Remove obsolete runtime attribute instructions from repository documents.

  Validation:
  - Verify one runtime update changes all configured theme targets.
  - Verify shell components and `<mpr-theme-toggle>` show the same active mode.
  - Verify the obsolete `theme-mode` attribute remains rejected.
  - Run `make ci` after the final source and documentation changes.

- [ ] [I009] (P1) {F007,F008,F009} Migrate applications to the nested auth config contract.
  Goal:
  Applications use the current provider map with matching library assets, markup, and backend config output.
  Publication does not expose an unmigrated application to the new loader through a mutable alias.

  Requirements:
  - Use the [migration and deployment plan](../docs/config-migration-deployment-plan.md) as the procedure and acceptance reference.
  - Confirm production consumers, config producers, exact asset identities, and application owners before publication.
  - Use literal `@latest` for every changed MPR UI library input.
  - Qualify all application release units and their maintenance state before library publication.
  - Replace flat auth keys with the provider map without compatibility reads or aliases for obsolete keys.
  - Change each application's config, loader, bundle, CSS, and affected markup as one release unit.
  - Preserve existing provider enablement and tenant identities during the format migration.
  - Preserve Ledger B003 acceptance through literal `@latest` URLs.
  - Resolve application order, interruption limits, and release selection before the affected execution phase.
  - Keep F010 hosted demo work separate unless the release scope explicitly includes it.
  - Prepare application changes under the September 8, 2026 user authorization.
  - Keep production release, publication, and deployment with the user.

  Deliverables:
  - Maintain the consumer inventory and application migration status in the linked plan.
  - Record application-specific work and acceptance evidence under each application's owner.
  - Record the released library identity and matching public asset digests.
  - Record the result of each application migration and any unresolved dependency.
  - File each reproducible contract defect as a separate bug issue.

  Validation:
  - Verify the protection gate before publication.
  - Verify generated and static YAML through the real application config entry points.
  - Verify rejection of flat keys and acceptance of complete provider maps.
  - Run the plan's browser acceptance matrix for each application.
  - Verify real authentication, session restoration, logout, and protected-request recovery separately from controlled provider tests.
  - Verify fresh and existing browser profiles after each deployment.
  - Verify exact public asset identities separately from CI and publication status.
  - Close this issue only after every required application has an accepted current release unit.

  Progress 2026-09-07:
  The migration plan records the field mapping, initial consumer inventory, deployment sequence, acceptance gates, and open decisions.
  The planning checks passed 18 loader tests and nine browser tests.
  Application implementation, release, publication, deployment, and live acceptance remain pending.

  Progress 2026-09-08:
  The user expanded the investor portal task to prepare this migration.
  The preparation package records 20 repositories and 16 checked patches across 231 files.
  The candidate accepted 18 proposed config origins. Browser checks passed for 205 proposed footer menus.
  The plan now requires literal `@latest` inputs and a qualified coordinated interruption.
  Each application still requires its complete implementation, CI, and public acceptance.

  Progress 2026-09-09:
  The [application preparation record](../docs/i009/README.md) now covers 20 consumer migration PRs.
  Every PR uses final test candidate `768f25936497c5aabd426197d21c2100b6e5d9a1` with verified asset digests.
  The record identifies final commits, local results, hosted results, and remaining source gates.
  PoodleScanner retains its coverage gate. Hecate, Ledger, Social Threader, and Prompt Bubbles retain separate source integration gates.
  All 18 open consumer PRs are ready for review. The llm-proxy and LoopAware PRs are merged.
  Shared publication, the coordinated cache transition, and public acceptance remain open.

- [x] [I010] (P1) {F014,B080} Migrate consumers to explicit theme controls.
  Goal: Use the current theme-control contract in every affected application.
  Evidence:
  The October 16, 2026 scan found 209 obsolete static declarations with `mpr-ui@latest` references across twelve repositories.
  TAuth has one additional obsolete selector in its vendored integration.
  Two JavaScript initializers use obsolete selectors. Interview Room requires canonical theme storage.
  These findings identify source locations, not broken deployed pages.
  Requirements:
  - Use GitHub issue #238 as the complete inventory and acceptance checklist.
  - Replace obsolete selectors with explicit switch, quadrant, or cycle definitions.
  - Require two distinct switch choices and four distinct named quadrant choices.
  - Match every choice to the complete application mode catalog.
  - Keep all explicit declarations in one application consistent.
  - Preserve each application's intended palette, choice mapping, and labels.
  - Update canonical templates and generators before generated output.
  - Assess the twenty-five controls without selectors before any picker change.
  - Record a change or verified exclusion for every inventory location.
  - Coordinate consumer changes before mutable imports receive the new contract.
  - Keep obsolete selectors rejected without aliases or compatibility paths.
  Validation:
  - Verify pointer and keyboard selection, reload restoration, and separate storage keys on a shared origin.
  - Verify rejection of invalid choices and conflicting declarations without loss of valid state.
  - Verify that every required footer and standalone control mounts without a configuration error.
  - Run each affected repository's required CI checks after its final implementation change.
  - Repeat the source scan and explain every remaining obsolete declaration.
  - Record release, publication, deployment, and public verification separately from implementation acceptance.
  Reference: https://github.com/MarcoPoloResearchLab/mpr-ui/issues/238
  Results:
  The explicit controls and canonical storage keys are implemented.
  The [acceptance record](../docs/i010/acceptance.md) covers all 238 inventory locations across 19 repositories.
  The browser check passed for 237 source files and 21 configurations with no failures.
  All fourteen changed consumer repositories and the shared library passed native CI.
  Independent review cleared the source changes and validation evidence.
  TAuth F020 and Prompts B002 provide isolated fixtures for the current tenant contract.
  Files: `mpr-ui.js`, `Makefile`, `tests/e2e/theme-control.spec.js`, `scripts/verify-consumer-themes.mjs`, and `docs/i010/`.
  The inventory lists the consumer HTML and initializer files. Local issue notes record supporting files.
  Operational status:
  Hosted Prompts acquisition of the fixture tool awaits F020 publication.
  Release, publication, deployment, and public verification remain separate from source acceptance.

## Maintenance

### Recurring

- [ ] [M400R] (P2) Backlog hygiene and archive
  Goal:
  Keep the issue tracker reliable, readable, and focused on active work while preserving resolved history in the appropriate archive.

  Requirements:
  - Cadence: run weekly during active development and before each release cut.
  - Validate section names, identifier prefixes, recurrence suffixes, priority markers, dependencies, and duplicate IDs against the current `issues-md-format.md`.
  - Reconcile stale statuses, duplicate issues, broken references, obsolete instructions, and entries filed under the wrong section.
  - Before archival, update source documents with durable results from each resolved non-recurring issue.
  - Preserve the complete issue entry and its ID in the repository archive.
  - Keep active, blocked, planning, and recurring entries visible in `ISSUES.md`.

  Deliverables:
  - Normalized `ISSUES.md` structure and statuses.
  - Updated archive with complete entries removed from the active tracker.
  - A short `Last run:` note summarizing the cleanup and any follow-up issues filed.

  Validation:
  - Re-read `ISSUES.md` after edits and confirm every issue is under the right section with a unique section-aware ID.
  - Confirm recurring entries remain open and keep the `R` suffix.
  - Confirm no active, blocked, recurring, or planning work was archived.
  Last run 2026-09-01: Archived 73 resolved non-recurring issues.
  Reclassified the theme update issue as I008. Marked B027 as blocked by Gix ownership.
  Replaced two obsolete external references with F007. Found no duplicate IDs.

- [ ] [M401R] (P2) Polish open issues
  Goal:
  Keep unresolved work executable by making each open issue concrete, ordered, and testable.

  Requirements:
  - Cadence: run weekly during active development and before handing a repo to automated execution.
  - Review every unresolved non-recurring issue for missing context, dependencies, repro steps, acceptance criteria, and validation expectations.
  - Make priorities concrete and make sure each open issue has actionable deliverables.
  - Merge duplicate open issues or add explicit dependency links when separate entries must remain.
  - Do not close or implement issues as part of this polish pass unless that work is separately requested.

  Deliverables:
  - Open issues with enough detail for a person or agent to execute without rediscovery.
  - New or updated dependency markers where ordering matters.
  - A short `Last run:` note listing the number of issues polished and any blockers found.

  Validation:
  - Sample the open entries after the pass and confirm each has clear next actions and validation expectations.
  - Confirm no recurring runbook was marked complete.
  - Confirm duplicates were merged or explicitly cross-referenced.
  Last run 2026-09-01: Reviewed five unresolved non-recurring issues.
  Polished I008, F007, F008, and F009. B027 remains blocked by Gix ownership.

- [ ] [M402R] (P2) Architecture and policy review
  Goal:
  Catch architecture, policy, and workflow drift before it becomes hidden maintenance debt.

  Requirements:
  - Cadence: run monthly, before large refactors, and after major framework or runtime changes.
  - Review the codebase, docs, and workflow against `AGENTS.md`, `POLICY.md`, stack guides, and the current architecture notes.
  - Look for drift from forward-only contracts, edge-validation boundaries, smart-constructor usage, testing policy, and module ownership.
  - Classify each finding by its requested outcome. Record concrete scope, priority, and validation.
  - Close the pass with a no-action note only when the review finds no actionable drift.

  Deliverables:
  - Correctly classified issues for each actionable architecture or policy drift finding.
  - Updated notes on areas reviewed and areas intentionally left unchanged.
  - A short `Last run:` note with the review scope and outcome.

  Validation:
  - Confirm every finding is represented as an issue with owner-readable context and validation criteria.
  - Confirm no implementation changes were mixed into the review runbook unless separately requested.
  - Confirm all recurring runbooks remain open.

- [ ] [M403R] (P1) Dependency and security audit
  Goal:
  Keep third-party dependencies, runtime versions, and security-sensitive configuration within the current supported contract.

  Requirements:
  - Cadence: run weekly for active apps and before each release cut.
  - Inspect package managers, lockfiles, language toolchains, container bases, and generated clients for known vulnerabilities or stale direct dependencies.
  - Review auth, secret, CORS, CSP, SQL, network, and service-authorization configuration for drift from the current contract.
  - Prefer current supported dependencies. Do not add compatibility shims for obsolete dependency behavior.
  - File each actionable vulnerability, unsupported runtime, or security-contract gap under its outcome-based issue section.

  Deliverables:
  - Documented audit commands or data sources used for the pass.
  - Updated issues for each actionable dependency or security finding.
  - A short `Last run:` note with clean result or follow-up issue IDs.

  Validation:
  - Rerun the repository-native audit, lint, or dependency checks used for the pass.
  - Confirm every finding is either filed, fixed under a separate issue, or explicitly marked not applicable with evidence.
  - Confirm no secrets or private payloads were written into the tracker.

- [ ] [M404R] (P1) CI, release, and artifact health
  Goal:
  Keep the repository's validation, release, publication, and generated artifact surfaces trustworthy.

  Requirements:
  - Cadence: run before every release, publish, or deploy, and weekly for critical services.
  - Verify repository-native CI, lint, format, coverage, release, publish, Docker image, Pages, and artifact workflows still match the documented contract.
  - Examine generated artifacts, release tags, published images, and Pages outputs for source-to-public drift.
  - File concrete follow-up issues for failing gates, stale artifacts, missing release prerequisites, or undocumented workflow changes.
  - Do not do production deployment from this runbook unless the operator explicitly requests that deployment.

  Deliverables:
  - Recorded gate status and artifact surfaces inspected.
  - Follow-up issues for each reproducible CI, release, publish, or artifact drift problem.
  - A short `Last run:` note with commands run and any skipped surfaces.

  Validation:
  - Use repository-native `make` targets or documented release helpers for checks.
  - Confirm release and deployment ownership boundaries remain separate.
  - Confirm public or published artifacts match the intended source revision when that surface is inspected.

- [ ] [M405R] (P1) Code contract and static hygiene
  Goal:
  Keep source contracts explicit, current, and statically guarded against policy drift.

  Requirements:
  - Cadence: run monthly and before large refactors.
  - Scan for dead code, unused exports, duplicated literals, silent fallbacks, legacy aliases, compatibility reads, and zero-but-invalid domain states.
  - Examine static analysis, coverage, schema, and contract guards that prevent drift.
  - File each concrete violation under its outcome-based issue section.
  - Keep the current canonical contract only. Do not preserve obsolete behavior unless a product requirement explicitly says so.

  Deliverables:
  - Issue entries for each actionable static hygiene or contract violation.
  - Notes on static tools, searches, and contract guards used during the pass.
  - A short `Last run:` note with clean result or follow-up issue IDs.

  Validation:
  - Rerun the relevant static checks, contract tests, or repository searches used to identify drift.
  - Confirm every finding has a narrow follow-up issue and does not duplicate existing backlog work.
  - Confirm no implementation changes were mixed into the audit unless separately requested.

- [ ] [M406R] (P1) Production drift and health
  Goal:
  Detect when production, public, or scheduled runtime state has drifted from the intended repository contract.

  Requirements:
  - Cadence: run weekly for deployed services and after each publish or deploy.
  - Compare current source, runtime configuration, published images, public routes, scheduled jobs, and health checks for drift.
  - Inspect real operator-facing surfaces rather than assuming merged source is deployed.
  - File follow-up issues for stale images, stale Pages output, missing routes, failed monitors, invalid production config, or undocumented runtime differences.
  - Stop before production deploy or destructive operator actions unless the operator explicitly requests them.

  Deliverables:
  - Recorded source revision, public artifact, route, image, or health surfaces inspected.
  - Follow-up issues for each source-to-runtime drift finding.
  - A short `Last run:` note with evidence links or commands used.

  Validation:
  - Verify inspected production or public surfaces directly where access is available.
  - Confirm any deploy-required finding is filed with the exact publish/deploy boundary and owner.
  - Confirm no production state was changed by the audit unless explicitly requested.

- [ ] [M407R] (P2) Documentation and runbook hygiene
  Goal:
  Keep durable documentation and runbooks aligned with the current behavior users and operators actually rely on.

  Requirements:
  - Cadence: run before release cuts and after merge bursts that change user-facing or operator-facing behavior.
  - Review README, ARCHITECTURE, PRD, CHANGELOG, docs, runbooks, setup guides, and local workflow notes for stale behavior or missing new contracts.
  - Update docs when closed issues changed durable behavior, public APIs, operator workflows, release semantics, or deployment expectations.
  - Remove or rewrite stale instructions instead of preserving obsolete alternatives.
  - File separate issues for documentation gaps that require product or implementation decisions.

  Deliverables:
  - Updated documentation or filed follow-up issues for each gap.
  - A short `Last run:` note listing docs inspected and changes made.
  - Cross-references from archived issue history to durable docs when useful.

  Validation:
  - Examine links, command names, paths, and public contract descriptions touched by the pass.
  - Confirm docs describe the current canonical path only.
  - Confirm issue archive and active tracker references remain consistent.
  Last run 2026-09-01: Reworked README, architecture, component, integration, and demo references. Added one component gallery, current demo navigation, auth diagnostics, and explicit Apple versus TAuth-fixture acceptance boundaries. Removed two superseded planning and migration documents.

## Features

- [x] [F013] (P1) Bind an external account menu to an explicit authentication owner.
  Evidence:
  A standalone PoodleScanner account menu makes three session requests instead of one during startup and menu configuration.
  Requirements:
  - Add an auth-target selector to the mpr-user DSL.
  - Use the selected owner for the initial profile and subsequent authentication events.
  - Reject invalid targets without a separate session request.
  - Preserve the existing nested-menu contract.
  Validation:
  - Verify an external menu, invalid selectors, missing owners, and non-authentication targets through the browser.
  - Verify one session request during PoodleScanner startup.
  Results:
  All four new browser cases failed before implementation and passed after implementation.
  All fifteen focused account-menu cases passed.
  The PoodleScanner candidate passed its original single-session-request regression and 33 related browser cases.
  Final native CI passed 211 Node checks, 175 browser cases, coverage checks, and Pages artifact validation.

- [x] [F012] (P1) Share the MPR Lab product catalog with web and mobile
  Goal: Supply one product directory contract for Social Threader F003.
  Requirements: Use the current sectioned menu. Keep stable product identifiers, purposes, categories, and verified public destinations.
  Deliverables: Add the catalog, validator, stylesheet, distribution contract, and public verification record.
  Validation: The catalog test failed before implementation. Shared browser tests passed at 320, 390, 768, and 1280 pixels.
  Validation: The Pages artifact test rejected the missing catalog module before the container change.
  Validation: Final `make ci` passed with 151 browser scenarios in each suite and the packaged catalog files.
  Evidence: Social Threader records the imported content hashes in `data/product-catalog-source.json`.
  Evidence: Existing B071 changes remain intact. Source publication remains separate.

- [x] [F009] (P1) Add a reusable custom element that puts menu links into sections.
  Goal:
  A reusable `<mpr-dropdown>` supplies link menu sections. `<mpr-footer>` uses this element as an upward menu for site links.

  Requirements:
  - Make `<mpr-dropdown>` the only owner of menu display, local state, focus, and dismissal behavior.
  - Use one `menu` JSON attribute with `label`, `placement`, and `sections` fields.
  - Support `top` and `bottom` placement values. Use `top` for the footer menu.
  - Give each section a stable `id`, a `label`, a `mode`, and a `links` array.
  - Support `static`, `expanded`, and `collapsed` section modes.
  - Render a heading for `static` mode. Render an accessible disclosure button for the other modes.
  - Give each link a `label`, an `href`, and optional `target` and `rel` values.
  - Validate the complete menu contract at the custom element boundary. Reject unknown fields and invalid values.
  - Keep section state local to each element. Remove all event listeners when the element disconnects.
  - Use button, navigation, list, and disclosure semantics for assistive technology.
  - Return focus to the trigger when Escape closes the menu.
  - Move focus to a section button when that button closes its focused section.
  - Close the menu after an outside pointer action or a link action.
  - Emit `mpr-dropdown:toggle`, `mpr-dropdown:section-toggle`, and `mpr-dropdown:link-click` events.
  - Include the section ID and link data in each link action event.
  - Make long menus scroll inside the available viewport without footer or page clipping.
  - Make `<mpr-footer>` delegate its menu rendering and interaction to `<mpr-dropdown>`.
  - Give `<mpr-footer>` the same `menu` JSON attribute as `<mpr-dropdown>`.
  - Replace the footer `links-collection` contract with the canonical `menu` contract.
  - Remove the footer-specific flat link renderer, dropdown listeners, and unused `style` field.
  - Update all repository consumers to the current contract. Keep no flat-link alias or compatibility path.

  Deliverables:
  - Add the `<mpr-dropdown>` custom element, styles, typed data contract, and public events.
  - Add the canonical `menu` attribute to `<mpr-footer>`.
  - Add a footer example with Platform, Products, and Tools sections.
  - Update the component reference, architecture document, demos, fixtures, and release notes.
  - Remove obsolete footer menu code and obsolete public documentation.

  Validation:
  - Use Playwright to verify the element alone with `top` and `bottom` placement.
  - Verify static, initially expanded, and initially collapsed sections.
  - Verify pointer, keyboard, Escape, outside-action, focus-return, and section-focus behavior.
  - Verify section and link events contain the documented data.
  - Verify malformed menus fail at the element boundary with stable errors.
  - Verify a long footer menu stays visible, reachable, and scrollable in a small viewport.
  - Verify `<mpr-footer>` uses the shared element and has no second dropdown interaction path.
  - Run `make ci` after the final source and documentation changes.

- [!] [F010] (P1) Publish the public component demo site at `ui.mprlab.com`.
  Goal:
  A public site shows the current released library, its components, its authentication controls, and its integration documentation.

  Requirements:
  - Use `https://ui.mprlab.com/` as the canonical public URL.
  - Use `.mprlab/deploy/resources.yml` as the only production manifest.
  - Make `release`, `publish`, and `deploy` delegate to the sibling `mprlab-gateway` repository.
  - Preserve `make up`, `make down`, `up.sh`, `down.sh`, `docker-compose.yml`, and `npm run demo:serve` as local contracts.
  - Declare one `github_pages` resource for `MarcoPoloResearchLab/mpr-ui` and the `gh-pages` branch.
  - Set the Pages verification path to `/.mprlab-release.json`.
  - Build a curated Pages artifact from the exact committed application source.
  - Use a container source to prevent duplicate library and demo files in the repository.
  - Copy only the public library assets, demo assets, documentation pages, and required static data.
  - Exclude local environment files, tests, release tools, repository guidance, and private deployment inputs.
  - Configure the `ui.mprlab.com` CNAME record for `marcopoloresearchlab.github.io`.
  - Verify the `mprlab.com` domain for the `MarcoPoloResearchLab` GitHub organization.
  - Configure the Pages custom domain before the first public activation.
  - Enforce HTTPS after GitHub supplies the certificate.
  - Add `https://ui.mprlab.com` to the canonical browser config.
  - Add one dedicated TAuth tenant for the public demo site.
  - Use a tenant ID that is reserved for the MPR UI demo site.
  - Use `https://tauth-api.mprlab.com/auth/apple/callback` as the Apple callback.
  - Allow `https://ui.mprlab.com` as a TAuth tenant origin.
  - Allow `http://localhost:4443` and `http://127.0.0.1:4443` as TAuth tenant origins.
  - Read provider secrets only from the canonical private deployment input.
  - Keep all provider secrets out of the Pages artifact and Git history.
  - Do not use a simulated external provider.
  - Configure the browser-facing TAuth origin from active deployed state.
  - Enable Google, Apple, and password providers only with complete provider config.
  - Use disposable demo identities for public password and account actions.
  - State which authentication actions are live on each public page.
  - Keep the provider chooser independent from authenticated session state.
  - Show every registered custom element in the public gallery.
  - Show dropdown menus with top and bottom placement values.
  - Show static, expanded, and collapsed dropdown menu sections.
  - Show Google, Apple, email, password, account, and authentication diagnostics components.
  - Give every demo page the same navigation, page title, introduction, and source link.
  - Show the released version and source commit on the site.
  - Remove local-only instructions from the primary public page content.
  - Keep local setup instructions in a separate contributor section.
  - Give each interactive example a clear purpose and a visible expected result.
  - Make all demos usable on small and large viewports.
  - Use accessible names, focus order, disclosure state, and keyboard behavior.
  - Use current Google and Apple authentication presentation requirements.
  - Make each public route load without browser errors or failed asset requests.
  - Add a public acceptance check for the exact released Pages marker.
  - Run public browser checks only after the exact Pages deployment reaches its terminal result.

  Deliverables:
  - Add the canonical production manifest and the curated Pages container source.
  - Add the `ui.mprlab.com` DNS record, Pages domain config, and HTTPS activation.
  - Add the dedicated TAuth tenant contribution and its public browser config.
  - Polish the index, component, provider, authentication, workspace, and standalone demo pages.
  - Add public documentation navigation and release identity presentation.
  - Add Playwright coverage for the built Pages artifact and the deployed public site.
  - Update README, architecture, integration, demo, release, and operator documentation.

  Validation:
  - Run `make ci` after the final source, config, test, and documentation changes.
  - Build the Pages container output and inspect its complete file inventory.
  - Confirm the artifact contains no secret, local environment file, test, or release tool.
  - Confirm two builds from the same commit produce the same public file content.
  - Run `make release`, `make publish`, and `make deploy` as separate lifecycle phases.
  - Confirm the sealed release contains the Pages artifact for the exact application commit.
  - Confirm publication creates the immutable `gh-pages` commit for that release.
  - Confirm deployment activates that commit for `ui.mprlab.com`.
  - Verify the DNS record, GitHub Pages result, TLS certificate, HTTPS URL, and release marker separately.
  - Verify the public marker contains the expected source commit and release version.
  - Run Playwright against every public demo route on desktop and mobile viewports.
  - Verify section controls, keyboard behavior, focus behavior, and menu placement on the public site.
  - Verify the provider chooser emits Google, Apple, and email intent without session changes.
  - Verify password signup, verification, login, session, reset, and logout with a disposable identity.
  - Verify each enabled external provider starts its configured TAuth authorization flow.
  - Complete one real login for each enabled external provider before public acceptance.
  - Confirm every public page has no browser error, failed asset request, or mixed content.
  - Repeat deployment without source changes and verify an idempotent result.

  Progress 2026-09-03:
  `make up` now builds the current sibling TAuth and Pinguin sources. It creates a managed local Pinguin tenant and sends real challenge email through its configured SMTP relay. The demo consumes fragment tokens inside the matching component. Local browser acceptance and `make ci` passed.

  Progress 2026-09-05:
  `Dockerfile.pages` now produces a static artifact with explicit public files.
  `make test-pages` verifies repeatable content and all three controls on four pages with isolated provider responses.
  The hosted browser profile selects tenant `mpr-ui-demo` at `https://tauth-api.mprlab.com`.
  Gateway B535 adds the real email delivery settings and private output that TAuth requires.
  The Apple private key and production Pinguin configuration remain necessary inputs.
  The production manifest, lifecycle connection, hosted tenant, Pages activation, and DNS record remain incomplete.
  `docs/hosted-auth-readiness.md` records the verified provider values and remaining work.

  Progress 2026-09-10:
  The production manifest now declares the Pages site and the `mpr-ui-demo` TAuth tenant.
  The production Make targets now delegate to the sibling Gateway lifecycle.
  The Pages container remains deterministic and excludes repository-only files.
  The previous repository release and jsDelivr deploy scripts are removed.
  The publish target now purges and verifies each mutable jsDelivr alias.
  The isolated lifecycle and production manifest checks pass.
  Native CI passes 210 Node checks, 141 browser coverage checks, 141 end-to-end checks, and Pages artifact validation.

  Blocked:
  The private deployment input is absent.
  GitHub Pages is not configured for this repository.
  The `ui.mprlab.com` hostname does not resolve.
  Real provider and idempotent deployment acceptance remain incomplete.

- [x] [F014] (P1) Define explicit theme controls.
  Goal: Keep theme control appearance and behavior consistent.
  Requirements:
  - Use the same `theme-control` schema for standalone and footer controls.
  - Require two distinct switch choices and four distinct named quadrant choices.
  - Validate every choice against the complete mode catalog.
  - Reject conflicting declarations and obsolete selectors.
  - Preserve valid state when an update fails.
  - Keep keyboard selection, pointer selection, and local storage consistent.
  Validation:
  Baseline CI passed before edits.
  Browser regression tests failed before the production code change.
  The new browser cases pass with explicit mappings, inheritance, rejection, and recovery.
  Final CI passed 212 unit tests, 274 browser tests, coverage checks, and the Pages artifact test.
  Independent review found no remaining defects.

- [x] [F015] Add a JavaScript module for word highlighting during narration.
  Goal:
  - One module can identify the active words at each audio position for Kamu and TellTale on web and mobile clients.
  - A cue is a time interval for one or more words in the text.
  - Kamu uses `shared/reader-synchronization.js` on the web. The mobile client has a second search function, `findActiveReadAlongCue`, in `mobile/App.js`.
  - The local Kamu sample contains 17,114 cues for 22 stories. Of these, 260 contain more than one word.
  - In this sample, 7,498 cues are shorter than 250 ms. A short cue can start and stop between two mobile updates.
  - TellTale receives character times in `services/story/internal/application/listen_worker.go`. The function `listenParagraphCues` in `services/story/internal/application/listen_audio.go` supplies only paragraph times.
  Requirements:
  - Use the binary search and word index from Kamu in `reader-synchronization.mjs`.
  - Make the module operate without `window`, `document`, `mpr-ui.js`, React, Expo, or network access.
  - Supply `createReaderSynchronization({durationMs, wordIds, cues})` as the public entry point.
  - Give each occurrence of a word a different identifier in `wordIds`. Keep the text sequence.
  - Use `{startMs, endMs, wordIds}` for each cue. Use milliseconds for all times.
  - Validate the input at the public entry point. Reject empty input sequences and cues without words.
  - Accept only finite times with `0 <= startMs < endMs <= durationMs`.
  - For each cue after cue `0`, reject the cue if `startMs < previous.endMs`. Accept intervals of silence between cues.
  - Verify that the sequence of all word identifiers in the cues is the same as `wordIds`.
  - If an input is incorrect, give an error that identifies the field and the applicable cue.
  - Make an immutable index from the input. Supply `indexForToken(wordId)` to get the cue index for a word.
  - Use a binary search in `activeIndex(positionMs)` for playback and for each seek.
  - Use `startMs <= positionMs < endMs` for the active cue.
  - Supply `wordIdsForCue(index)` to get all word identifiers for that cue.
  - If no cue is active, give `-1` as the result of `activeIndex(positionMs)`.
  - Supply `nextBoundaryMs(positionMs)` to find the next cue start or end after the specified position.
  - If there is no next boundary, give `null` as the result.
  - Keep the audio clock, timer, text layout, word highlighting, and scroll position in each application.
  - Keep the checks for text and audio identity in the application adapters.
  Deliverables:
  - Supply the module, public type definitions, unit tests, and an example for each application adapter.
  - Include the module in the GitHub Pages artifact.
  - Write the procedure to verify the SHA-256 of a module snapshot for offline mobile clients.
  - Show how the Kamu adapter can change seconds to milliseconds and keep all word identifiers in each cue.
  - Show how TellTale can get word times from character times and keep paragraph times for navigation.
  - Show why TellTale must supply measured word times. Paragraph times cannot identify the active word.
  - Keep application and service changes in the Kamu and TellTale repositories.
  - Show how to set a timer for the next boundary from the audio position and the playback rate.
  - Show how to cancel the timer on pause, seek, rate change, or audio source change.
  - After each change or timer event, use the audio clock to select the active cue again.
  Validation:
  - Use the same test data for a browser and a runtime without browser globals.
  - Use two words for `[100, 140)` and one word for `[200, 300)`.
  - Verify `activeIndex(99) === -1`, `activeIndex(100) === 0`, `activeIndex(140) === -1`, `activeIndex(200) === 1`, and `activeIndex(300) === -1`.
  - Verify `nextBoundaryMs(100) === 140`, `nextBoundaryMs(140) === 200`, and `nextBoundaryMs(300) === null`.
  - After a seek from `250` to `110`, verify that the two words in cue `0` are active again.
  - If two cues have the same boundary, verify that only the cue that starts there is active.
  - Use a test clock to verify the start and end of a 40 ms cue between two 250 ms updates.
  - Verify the word selection after a pause, playback start, rate change, timer delay, and audio source change.
  - Verify different identifiers for two occurrences of the same word in text with punctuation and Unicode combining marks.
  - Verify that the module rejects missing, unknown, duplicate, and out-of-sequence word identifiers.
  - Verify that the module rejects empty cues, nonfinite times, cue overlap, and end times after `durationMs`.
  - Verify that changes to the input after validation cannot change the index.
  - Do the tests with `make test-unit` and `make test-pages`. Verify the browser example with Playwright.

- [x] [F016] Show sign-in buttons in one row.
  Goal:
  - The row has one square button for each available sign-in method.
  Requirements:
  - Use the `icon-row` variant of `mpr-login-button` for Google, Apple, and email, in that sequence.
  - Give each button an `aria-label` and a border.
  - Keep a minimum distance of 5 px between the buttons.
  - Accept one Google config for a TAuth redirect or for Google Identity Services.
  - For email, use a local path in `navigateTo` or show `mpr-password-auth`.
  Validation:
  - Verify the button dimensions, keyboard sequence, and `aria-label` values.
  - Verify each destination and the session status after a redirect.
  - Verify that each config reader rejects incorrect combinations.

## Planning

No active issues.
