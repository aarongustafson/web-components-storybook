# Web Components Storybook

A shared workbench for exploring Aaron Gustafson's Web Components, their
configuration, and how they work together.

[Explore the Storybook](https://aarongustafson.github.io/web-components-storybook/)

This pilot includes:

- **form-maxlength-progress:** native enforcement, approaching the limit,
  explicit overrun, and French labels.
- **tabbed-interface:** automatic layout, linear presentation, and keyboard
  activation.
- **dynamic-datalist:** suggestions, delayed responses, empty results, and
  request failures.
- **Event proposal:** all three components in one native form.

Use the sidebar to choose a story. Controls adjust supported configuration,
Code shows the authored HTML, Actions records component events, and
Accessibility runs automated checks. Generated API information comes from the
packages' Custom Elements Manifests; the component links lead to their full
references and standalone demos.

## Run locally

Use Node.js 24 LTS and npm:

```sh
npm ci
npm run storybook
```

Open the localhost URL printed by Storybook. The development server binds only
to `127.0.0.1`.

To check the static build:

```sh
npm run build
npm run preview
```

Open `http://127.0.0.1:6197/`. The preview configuration preserves the query
strings Storybook uses for direct story links.

## Validate changes

Install the browser binaries once:

```sh
npx playwright install chromium firefox webkit
```

Then run:

```sh
npm run check
```

This checks formatting, builds the site, and runs Playwright tests in Chromium,
Firefox, and WebKit. Tests cover controls, authored source, keyboard navigation,
counts, translations, suggestion states, and a combined form. Automated axe
checks cover representative rendered stories.

Playwright owns its axe runs and puts the interactive accessibility addon in
manual mode for those visits, avoiding overlapping scans. Normal catalog visits
retain the addon's automatic checks.

Use `npm test -- --project=chromium` for a smaller browser run after building.
The test runner owns its static server and refuses to reuse another process.

## How the catalog is maintained

This is a standalone application, not a monorepo or an npm package to publish.
It installs exact, published component versions. It doesn't read sibling
repositories or depend on the private workspace. Lit renders story templates
only; the components themselves remain independent.

Stories use Storybook's CSF Next API. Configuration lives in `.storybook/`;
authored examples and catalog-only styles live in `stories/`. Manifests are
loaded directly from the three installed packages, without copied API metadata
or runtime manifest registration.

Mock Service Worker intercepts the example `./api/cities` requests inside this
site's directory. Search text stays in the browser. The authored status messages
are catalog behavior, not built-in component UI. Unhandled example API requests
are reported as errors. Changing the mock library may require regenerating its
worker with `npx msw init public --save`.

Dependabot proposes dependency and Actions updates through pull requests.
Storybook dependencies are grouped so they can be updated together. Keep the
component references, stories, and tests aligned when reviewing an update.
A local-source override is deliberately outside this pilot.

## GitHub Pages

In the repository's **Settings → Pages**, choose **GitHub Actions** as the build
source. The workflow validates pull requests without deploying them. After
changes reach `main`, it checks and builds the site, uploads only
`storybook-static`, and deploys through a separate dependent job.

Draft pull requests run formatting, script tests, and a production build on
Node 24. They do not install Playwright's browser engines or run browser tests.
The same runner handles these required build checks and the ready-only browser
steps. If browser checks move to a separate job, guard that job itself against
drafts; step guards alone still allocate its runner.
Marking a pull request ready runs full Chromium, Firefox, and WebKit verification;
subsequent ready pushes, `main`, and manual dispatches also run the full suite.
Returning to draft starts the cheaper checks and cancels the previous PR run.
Only first attempts for the same PR share a workflow concurrency group. Reruns
use their original run IDs: GitHub retains the original event payload, so an old
draft rerun must not cancel or displace newer ready verification. Main pushes and
manual dispatches also use unique run IDs, so newer runs cannot replace their
pending verification. Pages deployments use a separate shared concurrency group:
active deployments are serialized and never cancelled by a newer run. GitHub
can replace a pending deployment with a newer pending deployment; this does not
skip either run's verification. After acquiring that lock, a deployment checks
the current `main` SHA and skips superseded artifacts with an explicit notice,
so an older build finishing late cannot roll Pages back. A failed SHA lookup
fails the job instead of deploying without the check.
This cancellation applies to Actions runs, not shared cloud sandbox compute.

The existing **Build and browser checks** check name is unchanged. A green check
on a draft means only the draft checks passed; it is not full verification or
merge approval. There is no manual browser-skip input. Ready PRs cannot skip the
browser steps, and a failed browser suite fails the check. Keep this check
required if configuring branch protection or rulesets. Verification has a
30-minute job limit (recent full runs took about 13–16 minutes); the separate
Pages deployment has a 10-minute limit. Local `npm run check` is unchanged.

Copilot review automation is configured separately from Actions. In GitHub's
repository rulesets and Copilot code-review settings, inspect automatic review
on draft PRs and review-on-every-push options before enabling them. Personal or
organization settings may also apply. This workflow does not modify those
settings or request a paid review on every draft push.

Build assets, story links, API mocks, and the service worker use relative paths
so the catalog can live under `/web-components-storybook/`. No tokens or paid
hosting services are needed in the application. The deployment job uses GitHub's
short-lived Actions permissions.

## What this pilot doesn't prove

Storybook needs JavaScript. Linear tabs are an enhanced presentation, not a
no-JavaScript test. Use the components' standalone demos and existing browser
suites for native fallbacks, loading failures, and release validation.

Automated accessibility checks don't establish conformance or screen-reader
support. Native datalist popup behavior varies by browser and operating system.
Continue manual keyboard, zoom, contrast, and assistive-technology review.

The combined form sends nothing, saves nothing, and has no submission endpoint.
This catalog complements the components' demos and references; it doesn't
replace their repositories, release workflows, or tests.
