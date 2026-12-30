# Testing Guidelines

- Write tests for all new features and bug fixes. Prioritize meaningful tests over coverage percentage.
- jsdom does no layout, so visual problems (overlap, clipping, z-order) won't show up in tests.
- When a test fails, including after a dependency upgrade, work out whether the production code or the test is out
  of step with how the app should behave, and fix that one. Don't assume it's the test.
- Don't change production code only to raise coverage or to make it easier to test, apart from test ids and
  selectors. If the production code needs to change on its own merits, change it.
- Use `it.each` or a helper for near-duplicate tests.
- Test, and name tests for, what the user sees and does, not implementation details such as state, props or
  handlers.
- Use React Testing Library's query priority: `*ByRole` (with the accessible name), `*ByLabelText`,
  `*ByPlaceholderText`, `*ByText`, `*ByDisplayValue`, then `*ByAltText` and `*ByTitle`. Use `*ByTestId` or `container`
  queries only when none of these work. If an element has no accessible name, add an `aria-label`.
- Use `getBy*`, `getAllBy*`, `findBy*` and `findAllBy*` results directly. They already throw when nothing matches,
  so wrapping them in `toBeInTheDocument()` adds nothing.
- Use `toHaveBeenCalledWith` and similar matchers, not `mock.calls`.
- Use `vi.mocked()` instead of casting mocks.
- Use the constants the code exports instead of retyping string literals.
- Don't rely only on an absence assertion. `expect(queryByX(...)).not.toBeInTheDocument()` also passes when the
  render failed or the test never reached the state under test. Pair it with a positive assertion that proves the
  test reached that state: assert that the element was present before and is gone after, or assert what shows in
  its place.
- For transient UI (spinners, toasts), also assert that it goes away.
