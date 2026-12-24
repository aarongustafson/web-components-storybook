# Web Components Storybook

A shared workbench for exploring Aaron Gustafson's Web Components, their
configuration, and how they work together.

[Explore the Storybook](https://aarongustafson.github.io/web-components-storybook/)

This pilot includes:

- **form-maxlength-progress:** native enforcement, approaching the limit,
  explicit overrun, single-line input, authored counters and progress, custom
  milestones, and French and Arabic labels.
- **tabbed-interface:** automatic layout, linear presentation, keyboard
  activation, tabs after content, an opening section by ID, responsive fitting,
  visible panel headings, and Arabic content.
- **dynamic-datalist:** suggestions, initial loading with `bootstrap`, a custom
  query key, prefilled input, delayed responses, empty results, request failures,
  and Arabic suggestions.
- **content-warning:** block and inline warnings, reveal feedback, styling, and
  translated reveal labels.
- **form-dropzone:** native file selection, file-type feedback, image previews,
  and translated messages.
- **form-fieldset-progress:** section navigation, per-section validation,
  review, reset, and configuration recovery.
- **form-matching-fields:** matching passwords and email addresses, custom
  mismatch messages, and Hindi feedback.
- **Event proposal:** all three components in one native form.

Use the sidebar to choose a story. Controls adjust supported configuration,
Code shows the authored HTML, Actions records component events, and
Accessibility runs automated checks. Generated API information comes from the
packages' Custom Elements Manifests; the component links lead to their full
references and standalone demos.

Component stories contain only their live examples. Their Docs pages own the
shared explanation and resource links, shown once above the examples. The first
story appears once, not again in the list of alternatives. Each example keeps
its own iframe so mocked request scenarios can't change its neighbors.
Package examples keep their component demo's authored order. Maxlength, tabs,
and datalist each retain one configurable Playground in the same group.
Arabic examples translate the live content and use right-to-left layout
without changing the surrounding English documentation.
CSS shadow parts have a separate, read-only reference in Docs. They aren't
configuration controls; use the displayed `::part()` selectors in your CSS.
The datalist API table excludes example-only arguments: the language belongs
to the surrounding markup, and the starting value belongs to the native input.
Changing its `bootstrap` Control restarts the example from the values in Controls,
because the component reads that setting when it connects. Language changes keep
the entered value while updating the authored suggestions and feedback.
Changing the request key or scenario keeps fetched suggestions in place until
the next response. An empty request key uses the component’s default, `query`.
Only the datalist Playground and combined form start the mock API. The welcome
page and other examples can render without registering that service worker.
The maxlength **Playground** keeps interactive configuration in one place.
Its **Example setup** controls edit the native field and surrounding markup,
not component properties. Choose a textarea or input, generated or authored
feedback, translated labels, and custom proximity stops. The
`fieldMaxlength` control edits the native field's `maxlength`; the component's
`maximum` property remains read-only. Package-owned examples show fixed
configurations alongside the Playground, without duplicate handwritten variants.
Their Docs page contains the shared API reference; the Playground does not add
a second Docs page. Tabbed interface groups its example
arguments under **Example setup**. Storybook event callbacks are hidden from
the API tables; the component events remain documented.
Fixed examples and their behavior modules come from the installed component
packages; edit those upstream rather than recreating alternatives here.

The catalog, Docs, and Storybook shell use paired `Canvas` and `CanvasText`
system colors for reading surfaces, with `LinkText` for links. They follow the
browser's light, dark, and forced-colors settings rather than a fixed palette.
Storybook's JavaScript theme API requires RGB values, so the shell and Docs
resolve their palette from those system colors when the page loads. Reload
after changing system appearance to refresh that palette and syntax highlighting.
The toolbar's background selector also sets the live examples' color scheme,
so text, fields, and component surfaces follow the selected light or dark
background. Reset background returns the examples to your system preference;
the surrounding Docs and sidebar keep their system theme.
Storybook rerenders Docs examples when you change backgrounds, resetting their
local interactions.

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

The renderer's media test uses the tiny silent clip from
[fullscreen-control](https://github.com/aarongustafson/fullscreen-control/blob/0f4b8b0a3be63cfc35c3275a9bdd20ed9808c9a4/demo/sample.mp4);
its MIT notice is retained in [the fixture directory](test/fixtures/media/LICENSE).

Catalog tests follow the selected enrollment's titles, eligible examples, and
order. Scenarios that need excluded examples are skipped; an empty catalog
doesn't have a Docs page to test. The fixed Playgrounds are still tested.

Playwright puts the interactive accessibility addon in manual mode for its own
axe checks and welcome navigation tests, avoiding background scans while a
preview is replaced. Normal catalog visits retain the addon's automatic checks.

Use `npm test -- --project=chromium` for a smaller browser run after building.
The test runner owns its static server and refuses to reuse another process.

## How the catalog is maintained

This is a standalone application, not a monorepo or an npm package to publish.
By default, it installs exact, published component versions. It doesn't read
sibling repositories unless an explicit local enrollment below is selected, and it
doesn't depend on the private workspace. Lit renders story templates
only; the components themselves remain independent.

Stories use Storybook's CSF Next API. Configuration lives in `.storybook/`;
authored examples and catalog-only styles live in `stories/`. Manifests are
loaded directly from the seven installed packages, without copied API metadata
or runtime manifest registration.

Mock Service Worker intercepts the example `./api/cities` requests inside this
site's directory. Search text stays in the browser. The authored status messages
are catalog behavior, not built-in component UI. Unhandled example API requests
are reported as errors. Changing the mock library may require regenerating its
worker with `npx msw init public --save`.

Dependabot proposes dependency and Actions updates through pull requests.
Storybook dependencies are grouped so they can be updated together. Keep the
component references, stories, and tests aligned when reviewing an update.

### Component-owned examples

The component repositories build their static demo pages and versioned
`examples/catalog.json` files from the same HTML, metadata, styles, and behavior
modules. The adapter consumes seven official installed packages and generates
ordinary CSF stories under **Component examples**:

| Component          | Version | Eligible examples |
| ------------------ | ------- | ----------------- |
| Maxlength progress | 1.3.1   | 8                 |
| Tabbed interface   | 3.3.1   | 13                |
| Dynamic datalist   | 3.1.1   | 10                |
| Content warning    | 1.3.2   | 15                |
| Form dropzone      | 1.1.2   | 7                 |
| Fieldset progress  | 1.2.1   | 14                |
| Matching fields    | 1.2.1   | 4                 |

The existing package-example URLs and Playground URL are retained. The former
handwritten alternatives are removed; use the package examples or configure the
Playground instead.

The committed `.storybook/examples.json` explicitly enrolls these seven packages.
Ordinary `npm run storybook` and `npm run build` use each installed runtime,
catalog, and API manifest together. They do not discover sibling checkouts or automatically
enroll other packages.

To try a local checkout instead, first build and check its examples:

```sh
cd ../form-maxlength-progress
npm run examples:build
npm run examples:check
cd ../web-components-storybook
STORYBOOK_MAXLENGTH_ROOT=../form-maxlength-progress npm run storybook
```

Open the **Component examples** group. The override selects runtime code, API
manifest, and compiled examples from the same checkout; an invalid local path
or mismatched catalog version fails rather than falling back to npm.

For a complete local-mode check:

```sh
STORYBOOK_MAXLENGTH_ROOT=../form-maxlength-progress npm run check
```

An explicit `STORYBOOK_EXAMPLES_CONFIG` replaces the committed enrollment.
The legacy `STORYBOOK_MAXLENGTH_ROOT` and `STORYBOOK_MAXLENGTH_CATALOG` selectors
also replace the default; do not combine duplicate maxlength entries. A selected
catalog that is missing, outside the package, or version-mismatched fails
preparation without replacing existing generated stories.

To disable generated catalogs, select a config containing
`{"schemaVersion":1,"components":[]}` and unset both legacy selectors.
Only the three Playgrounds, introduction, and combined-form story remain.
Welcome cards follow the selected enrollment and its configured titles; cards
for unavailable package examples are omitted.

#### Enroll other inline catalogs

Set `STORYBOOK_EXAMPLES_CONFIG` to a JSON file that selects each component and
its input locations. For example, save this as `example-enrollment.json` in
the Storybook repository:

```json
{
	"schemaVersion": 1,
	"components": [
		{
			"name": "form-maxlength-progress",
			"package": "@aarongustafson/form-maxlength-progress",
			"title": "Component examples/Maxlength progress",
			"runtimeRoot": "../form-maxlength-progress",
			"catalogPath": "examples/catalog.json",
			"demoBase": "demo/",
			"registrationExport": "./define.js",
			"cemPath": "custom-elements.json"
		}
	]
}
```

Then run:

```sh
STORYBOOK_EXAMPLES_CONFIG=example-enrollment.json npm run storybook
```

The config path is relative to this application. Each `runtimeRoot` is relative
to the config file, or absolute; it selects the package metadata, runtime,
catalog, and API manifest together. The other paths are relative to that root.
For an installed package, give its root explicitly, such as
`./node_modules/@aarongustafson/form-maxlength-progress`.

`demoBase` is the logical base for resolving catalog module URLs, not a file
to publish. Asset-free inline enrollment doesn't require demo HTML or even
the `demo/` directory. Referenced behavior modules must still exist inside
the selected package, and Vite must be able to bundle their dependencies.

The tabs, datalist, Content Warning, Dropzone, Fieldset Progress, and Matching Fields catalog hashes and npm
integrity metadata are recorded in
[catalog-provenance.json](.storybook/catalog-provenance.json). Enrollment lives
in `.storybook/examples.json`, separately from that verification record.
Package publication doesn't establish browser parity or resolve outstanding
navigation, ID-collision, or manual assistive-technology checks.
Each entry must name the actual tag,
package, and registration export recorded in its catalog. Catalog locations
are explicit inputs, not assumed npm exports. Keep the title stable to preserve
story URLs. The maxlength title above preserves the existing pilot URLs.

Preparation validates all enrolled components before replacing generated files.
Missing runtime, catalog, or CEM files, escaping paths, identity
or version mismatches, and duplicate enrollment fail explicitly. Don't enroll
maxlength through both the config and its legacy environment variables.
Example IDs become JavaScript export names; repeated or trailing hyphens don't
crash preparation. IDs that produce the same export name fail before any files
are replaced.
Preparation also checks normalized Storybook story and Docs IDs across all
selected catalogs and existing handwritten CSF stories before writing or removing
generated files. Storybook's static parser reads handwritten IDs without running
story modules. Choose distinct titles when stories would share an ID; existing valid titles and URLs remain
unchanged.
Generated stories explicitly use those planned IDs, including example IDs with
numbers, rather than relying on Storybook's export-name conversion.
Removing an entry removes its generated stories on the next preparation.
An empty `components` array adds no config-based enrollment; unset legacy
variables too to disable all catalogs.

Catalog `publicFiles` is the producer's Pages allowlist, not a request to copy
files into Storybook. Legacy inline catalogs without it remain supported.
Inline registration and behavior modules enter Vite's normal module graph;
the adapter doesn't copy a checkout or stage a public directory. Pages staging,
npm package `files`, and package exports are separate contracts. Before using a
packed component, verify that its catalog, referenced behavior modules, runtime,
and CEM are actually included; a working local checkout doesn't prove that.
Older catalogs can omit `repository`; their README links use the GitHub
repository metadata in `package.json`.
The [starter's example guide](https://github.com/aarongustafson/web-component-starter/blob/9ce686b/examples/README.md)
owns the producer contract.

`prestorybook` and `prebuild` run `examples:prepare`. Generated files under
`stories/generated/` are ignored; edit the component's sources instead.
After editing examples, rebuild them and restart Storybook, or rerun
`examples:prepare` while the development server is running. This pilot does not
watch sibling source files or build them automatically.

The fixed examples intentionally have no interactive Controls. Storybook's
native Code panel and Docs source blocks show the combined authored source,
preserving file selections without serializing the enhanced DOM. Source viewing,
syntax highlighting, and copying use Storybook's built-in UI; the live example
does not add a separate source viewer.
Behavior modules are imported using `behaviorPath`, resolved against the
component's configured generated demo base, not copied from the catalog's `behavior` text.
Each example can name its own module export through `live.behavior.export`.
Modules mount against the connected example root after markup exists and clean up before
remounting or disposal. Missing modules and paths outside the component are
errors.
Only trusted, build-generated component HTML enters the static-markup renderer;
reader-supplied values must continue using safe Lit bindings.

For initial events that precede normal mounting, a behavior can also name an
optional `live.behavior.prepare` export, such as
`{ "file": "feedback.js", "export": "mount", "prepare": "prepareFeedback" }`.
The adapter calls this function synchronously when the example root is attached,
before queued component initialization. Its children may not exist yet: use
root-delegated listeners, not child queries or DOM changes. Normal mounting
still runs after the markup exists.

Both functions may return cleanup functions. On disposal or remount, the adapter
releases mounted behavior, then early setup, and cancels pending mounts. Early
listeners stay local to their example, including concurrent Docs examples.
This hook does not guarantee interception of events dispatched synchronously
inside a child's `connectedCallback`. Static demo authors must still attach
initial recovery listeners before component registration.

The adapter supports explicitly enrolled inline examples. Declared JavaScript,
CSS, HTML, and MP4 assets share a narrow public URL mapping:
`component-assets/<component-name>/<asset.output>`. For example,
`examples/assets/mock-api.js` in the installed datalist package is served at
`component-assets/dynamic-datalist/examples/assets/mock-api.js`. Relative imports
between declared helpers keep their package-relative layout.
Declare every asset needed at these URLs; undeclared files return 404 rather
than falling back to package or checkout discovery. The two datalist helper
modules are checked together through a native browser module import.

Preparation reads the compiled `asset.output`, not the authored `asset.file`.
Both must be canonical, component-relative paths with matching supported
extensions: `.js`, `.css`, `.html`, `.mp4`, or `.svg`. Only `file`/`output`
pairs are accepted; missing files, symlinks, unsafe paths, and URL collisions
fail explicitly before generated stories change. Vite serves those exact bytes
with their matching content types in development and emits the same namespaced
files in production. The namespace
is reserved; don't place other files there. After changing enrollment or helper
bytes, restart the development server so its mapping is refreshed.
Only `examples:prepare` writes generated stories. Vite's configuration uses the
same read-only plan, so loading a test configuration doesn't replace the running
application's generated files.

For live markup, the renderer resolves local `src` and `href` attributes and
`srcset` candidates against the enrollment's logical `demoBase`, including
custom-element attributes such as an image viewer’s own `srcset`.
URLs matching declared asset outputs use the
namespaced location, including under a nested deployment path. Queries and
fragments survive; external URLs, ordinary fragment links, and undeclared links
are unchanged. Code and Docs source retain the original authored URLs.
This only processes trusted, compiled example HTML, not reader-controlled values.
The renderer does not set a document-wide base or rewrite CSS or JavaScript text.
For `srcset`, it replaces only matching URL tokens, retaining whitespace,
commas, descriptors, and descriptor parentheses. Data URLs and external or
undeclared candidates stay unchanged. The browser still handles `picture`,
`media`, `type`, `sizes`, and pixel density when selecting an image; the
renderer neither validates nor repairs authored descriptors.

Static HTML assets can supply a local iframe presentation. Their relative CSS,
media, and links keep the declared output layout; declare that entire dependency
closure. Nothing discovers or copies those dependencies automatically.

This doesn't copy `publicFiles`, change package exports, execute catalog source
strings, or add helpers to the component's runtime API. Registration and behavior
imports still use Vite's normal module graph and the existing root-scoped
`mount(root)`/cleanup contract. Raster images, other asset kinds, and eligible
`live.context: "document"` examples remain unsupported and fail preparation;
serving a declared HTML asset does not enable that catalog context. Examples marked
`storybook: false` remain excluded, including the document pilots and CDN
registration demonstrations. Generic control mappings and conversion of the
other components' authored examples are not implemented.

The installed-artifact browser gate in `test/module-assets.spec.js` requires
`STORYBOOK_INSTALLED_ARTIFACT_TESTS=1` and an explicitly enrolled datalist catalog.
It is a probe for the pinned installed package, using the default installed
catalog path and the selected enrollment's title, not a generic suite for local
roots, custom catalog paths, or other versions. Ordinary checks don't opt in.
Its concurrent-root and
bodyless-POST probes also require copying
`test/fixtures/concurrent-examples.stories.js` into `stories/test-fixtures/` in
the isolated test checkout. That fixture imports the shipped behavior modules;
it never executes catalog source strings. The fixture isn't part of the default
Storybook. Ordinary checks exercise the enrolled catalogs through
`test/published-catalogs.spec.js`.

The current maxlength catalog location is a pilot-specific convention, not a
promise that other packages publish the same path or provide an npm catalog
export. Discovery for additional components requires explicit enrollment.

### Update the components

Check the npm `latest` releases without changing files:

```sh
npm run components:sync -- --check
```

The check exits nonzero when updates are available. To install them:

```sh
npm run components:sync
npm run check
```

The Node script selects this catalog's `@aarongustafson/*` development
dependencies, resolves all versions before installing, and preserves exact
pins in `package.json` and the lockfile. It refuses deprecated releases and
reports registry or installation failures. Installation skips lifecycle scripts.
It doesn't update Storybook or other tooling, publish packages, or commit files.
Updates can include major versions; review their APIs and run the checks before
merging. Failed validation leaves the updated files available for inspection.

The current component pins are maxlength progress 1.3.1, tabbed interface
3.3.1, dynamic datalist 3.1.1, Content Warning 1.3.2, Form Dropzone 1.1.2,
Fieldset Progress 1.2.1, and Matching Fields 1.2.1.
The catalog uses the preferred maxlength
`limit-reached-message` and `limit-exceeded-message` attributes; the older
`*-label` spellings remain supported upstream. Overrun now participates in native
constraint validation. Tabbed interface's deprecated `fixed-tabs` API isn't
used here; the stories use `presentation` instead.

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
