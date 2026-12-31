// Plan 032 S1: light or dark is DSH's own theme (`useTheme`, set through the theme service), so the column DSH draws
// and our places always agree. Colours are the chosen theme's (v3/themes.js; Plan 046 removed the old skins).
/** Light or dark from DSH's theme snapshot; dark when the prop is missing (a test, or a page without the theme). */
export function schemeOf(useTheme) {
  const scheme = typeof useTheme === 'function' ? useTheme((s) => s?.active?.colorScheme) : null
  return scheme === 'light' ? 'light' : 'dark'
}
