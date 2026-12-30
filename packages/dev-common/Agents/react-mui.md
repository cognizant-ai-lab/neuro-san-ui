# React & MUI

- Use function components, not class components.
- Let the theme do the work: use the project's theme helpers, palette, typography and spacing rather than hard-coding
  colors, font sizes or rem/px values. If a raw value is unavoidable, use a round number.
- Read colors from `theme.vars`, falling back to `theme`, so they follow the light/dark switch.
- Put repeated styles in a `styled()` component instead of repeating them inline.
- Prefer MUI's default stacking (`theme.zIndex`). Add a custom layer only when the defaults aren't enough.
- Check UI changes in both light and dark themes.
- Use MUI components over native HTML components for things like inputs, checkboxes etc.
- Prefer Box over div to pick up MUI styling.
