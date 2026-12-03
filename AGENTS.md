# Working on this catalog

This is a Storybook application, not a component package. Keep it independent
of sibling checkouts and private workspace tooling.

- Use published component packages, exact dependency versions, and the lockfile.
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
- Review lifecycle cleanup, repeated work, untrusted input, dependencies,
  narrow layouts, and contrast modes before publishing.
- Don't publish npm packages, bump component versions, or create release tags.
