// hax-label, Client half: the profile label in the Harness window's header.
//
// A classic browser module for window.__ModuleLoader__ (the Harness client module system): the
// factory registers itself and draws nothing until it is materialized. It registers into
// `conversation.header.leading`, the resident header's leading seat: that slot is declared by
// the conversation shell and rendered before any Session exists, including on the blank
// new-session screen, so the label is on screen from the first paint. The seat is empty in this
// profile, so the label displaces nothing.
//
// The text is NOT in this file. The Host half publishes the row's `config.label` as
// `window.__HAX_PROFILE_LABEL__` before this module boots; this half only draws what it is
// handed, and draws nothing at all when the row carries no label.
window.__ModuleLoader__.load({
  id: '@local/dsh-hax-label',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Host-published page global holding the configured label. */
    const GLOBAL_NAME = '__HAX_PROFILE_LABEL__'

    /**
     * Read the label the Host published.
     * @returns the configured text, or '' when the page carries none.
     */
    function publishedLabel() {
      const published = globalThis[GLOBAL_NAME]
      const label = published === undefined || published === null ? undefined : published.label
      return typeof label === 'string' ? label.trim() : ''
    }

    // Muted, text-only pill: header-sized, not clickable, so it reads as a marker rather than a
    // control and cannot be mistaken for one. Colours come from the host theme.
    const STYLE = {
      alignItems: 'center',
      border: '0.5px solid var(--dsw-alias-border-l1)',
      borderRadius: 999,
      color: 'var(--dsw-alias-label-secondary)',
      display: 'inline-flex',
      flex: 'none',
      fontSize: 11,
      fontWeight: 500,
      height: 20,
      letterSpacing: '0.04em',
      lineHeight: '20px',
      padding: '0 8px',
      pointerEvents: 'none',
      whiteSpace: 'nowrap',
    }

    /**
     * The profile label, or nothing when the Host published none.
     * @returns the label element, or null.
     */
    function ProfileLabel() {
      const label = publishedLabel()
      if (label === '') return null
      return h('span', {
        'data-hax-profile-label': label,
        style: STYLE,
      }, label)
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.header.leading', () => ctx.slots.register({
          name: 'conversation.header.leading',
        }, ProfileLabel))
      },
    }
  },
})
