# Working on this catalog

This is a Storybook application, not a component package. Keep it independent
of sibling checkouts and private workspace tooling.

- Use published component packages, exact dependency versions, and the lockfile.
- The maxlength example pilot has an explicit `STORYBOOK_MAXLENGTH_ROOT` local
  override. Use it for runtime, manifest, and compiled examples together; never
  silently read sibling checkouts. Normal builds remain published-package-only.
- `STORYBOOK_EXAMPLES_CONFIG` explicitly enrolls inline catalogs with package,
  tag/name, title, runtime root, catalog path, generated demo base, registration
  import, and CEM path. Runtime roots resolve relative to the config file; other
  paths resolve within that root. Keep runtime and API metadata from the same
  source/version, and don't mix duplicate config/legacy enrollment.
- Treat the generated demo base as a logical URL reference directory. Inline
  packages need not ship that directory or demo HTML; validate the resolved
  behavior modules and their dependencies instead.
- Component-owned content enters through its versioned example catalog. Edit
  those example sources at the component, rebuild, and rerun `examples:prepare`;
  never edit ignored generated story files.
- The committed `.storybook/examples.json` explicitly enrolls published maxlength,
  tabs, datalist, Content Warning, Dropzone, Fieldset Progress, and Matching Fields
  catalogs by default. Keep one
  interactive Playground for maxlength, tabs, and datalist alongside the
  package-owned examples, not duplicate handwritten variants or Docs pages.
  Preserve the Playground IDs and existing maxlength generated example URLs.
  Environment config and legacy selectors replace this default; an explicit
  empty config disables catalogs. Never discover other packages or sibling
  checkouts automatically. `STORYBOOK_MAXLENGTH_CATALOG` selects a package-relative
  catalog path; it is not a universal npm export convention. Missing enrolled
  catalogs must fail with actionable diagnostics, not silently disable stories.
- `publicFiles` belongs to producer Pages staging, not Storybook file copying or
  npm packaging. Preserve legacy inline catalogs without it. Keep eligible
  document contexts and other unsupported assets rejected. Only explicitly
  declared `.js`, `.css`, `.html`, `.mp4`, and `.svg` file/output pairs with matching
  extensions map to
  `component-assets/<name>/<output>`; read compiled output bytes, preserve
  relative layout, and refuse unsafe paths, symlinks, missing files and
  collisions before writes. Resolve declared live `src`/`href` asset URLs
  and image/source `srcset` candidate URLs against the logical demo base;
  retain descriptors and native selection. Preserve authored source, external/undeclared
  links, and deployment prefixes. HTML assets are not catalog document-context
  support. Honor `storybook: false` before context checks.
- Work through feature branches and pull requests.
- Don't modify component runtime code here. Report defects upstream.
- Keep examples HTML-first, labeled, keyboard-operable, and translatable.
- Use Lit bindings, not `innerHTML`, for values controlled by readers.
- Keep suggestion endpoints mocked and scoped to this site's directory.
- Preserve authored, minimal HTML in the Code panel; don't serialize enhanced DOM.
- Link to component references and demos rather than duplicating their manuals.
- Keep component stories example-only. Put shared instructions and resource
  links once in Docs, and retain iframe isolation between request scenarios.
- Never describe Storybook as a genuine no-JavaScript test or automated axe
  results as proof of accessibility.
- Add focused behavior tests before implementation. Run `npm run check`.
- Before navigation or forced-remount tests, use `waitForStoryReady` to wait for
  the pinned Storybook render's `finished` phase. Visible content and a hidden
  manager spinner do not establish this; remounting a pending render can reload
  its iframe and invalidate same-document cleanup assertions.
- Review lifecycle cleanup, repeated work, untrusted input, dependencies,
  narrow layouts, and contrast modes before publishing.
- Don't publish npm packages, bump component versions, or create release tags.
