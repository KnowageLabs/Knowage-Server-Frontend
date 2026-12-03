import { describe, expect, it, vi } from 'vitest'
import { formatHTMLWidget } from '../HTMLWidgetCompatibilityHelper'

vi.mock('../HTMLWidgetStyleHelper', () => ({ getFormattedStyle: () => ({}) }))
vi.mock('../../common/WidgetInteractionsHelper', () => ({ getFormattedInteractions: () => ({}) }))

describe('HTML widget cockpit parameter migration', () => {
    it('converts legacy descriptions with either quote without changing other content', () => {
        const html = `[kn-parameter='FIRST_description'] [kn-parameter="SECOND_description"] [kn-parameter='VALUE'] [kn-parameter='THIRD' description] plain_description`
        const widget = { id: 'html', type: 'html', dataset: {}, htmlToRender: html, cssToRender: '.plain_description {}' }
        const result = formatHTMLWidget(widget).settings.editor

        expect(result.html).toBe(`[kn-parameter='FIRST' description] [kn-parameter="SECOND" description] [kn-parameter='VALUE'] [kn-parameter='THIRD' description] plain_description`)
        expect(result.css).toBe('.plain_description {}')
        expect(formatHTMLWidget(widget).settings.editor.html).toBe(result.html)
    })

    it.each([undefined, ''])('preserves missing or empty HTML', (html) => {
        const result = formatHTMLWidget({ id: 'html', type: 'html', dataset: {}, htmlToRender: html })
        expect(result.settings.editor.html).toBe(html)
    })
})
