import { describe, expect, it } from 'vitest'
import { getFormattedDashboardDrivers } from '@/modules/documentExecution/dashboard/helpers/DashboardDriversHelper'
import { parseHtml, parseText } from '../ParserHelper'

const makeDrivers = (parameterValue: { value: string; description: string }[]) =>
    getFormattedDashboardDrivers([{ urlName: 'people', label: 'People', type: 'STRING', multivalue: true, visible: true, driverLabel: 'People', parameterValue } as any])

const widget = (html: string, css = '') => ({ type: 'html', settings: { editor: { html, css } } }) as any
const render = (html: string, drivers: ReturnType<typeof makeDrivers>, css = '') =>
    parseHtml(widget(html, css), drivers, [], [], {}, {}).html

describe('HTML parameter display', () => {
    it('formats multiple values and descriptions without removing data apostrophes or commas', () => {
        const drivers = makeDrivers([
            { value: "D'Angelo", description: 'Milan, Italy' },
            { value: '<Luigi>', description: "L'amico" }
        ])
        const html = render(`<p>[kn-parameter='people']</p><p>[kn-parameter='people' description]</p>`, drivers)
        const paragraphs = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('p')

        expect(paragraphs[0].textContent).toBe("D'Angelo, <Luigi>")
        expect(paragraphs[1].textContent).toBe("Milan, Italy, L'amico")
        expect(paragraphs[0].querySelector('luigi')).toBeNull()
        expect(drivers[0].value).toBe("'D'Angelo','<Luigi>'")
    })

    it('preserves attribute, conditional, CSS and text-widget parameter behavior', () => {
        const drivers = makeDrivers([{ value: 'marco', description: 'Marco' }, { value: 'davide', description: 'Davide' }])
        const html = render(`<p title="[kn-parameter='people']" kn-if="[kn-parameter='people']">[kn-parameter='people']</p>`, drivers)
        const paragraph = new DOMParser().parseFromString(html, 'text/html').querySelector('p')!
        expect(paragraph.textContent).toBe('marco, davide')
        expect(paragraph.getAttribute('title')).toBe("'marco','davide'")

        const textWidget = { type: 'text', settings: { editor: { text: "[kn-parameter='people']" } } } as any
        const text = parseText(textWidget, drivers, [], [], {}, {})
        expect(new DOMParser().parseFromString(text, 'text/html').body.textContent).toBe("'marco','davide'")

        const cssWidget = widget('', `p { content: "[kn-parameter='people']"; }`)
        const css = parseHtml(cssWidget, drivers, [], [], {}, {}).css
        const legacyDrivers = drivers.map((driver) => ({ ...driver, selectedValues: undefined }))
        expect(css).toBe(parseHtml(cssWidget, legacyDrivers, [], [], {}, {}).css)
    })

    it('keeps single selections and drivers without structured selections compatible', () => {
        const single = makeDrivers([{ value: "D'Angelo", description: 'One' }])
        expect(new DOMParser().parseFromString(render("[kn-parameter='people']", single), 'text/html').body.textContent?.trim()).toBe("D'Angelo")

        const legacy = [{ ...single[0], value: "'first','second'", selectedValues: undefined }]
        expect(new DOMParser().parseFromString(render("[kn-parameter='people']", legacy), 'text/html').body.textContent?.trim()).toBe("'first','second'")
    })

    it('updates repeated content when parameter selections change', () => {
        const html = `<p kn-repeat="true">[kn-parameter='people' description]</p>`
        const first = makeDrivers([{ value: '1', description: 'Marco' }, { value: '2', description: '' }])
        const second = makeDrivers([{ value: '3', description: 'Davide' }, { value: '4', description: 'Luigi' }])
        const data = { tempResponse: { rows: [{}, {}] } }
        const firstHtml = parseHtml(widget(html), first, [], [], {}, data).html
        const secondHtml = parseHtml(widget(html), second, [], [], {}, data).html
        const readParagraphs = (value: string) => Array.from(new DOMParser().parseFromString(value, 'text/html').querySelectorAll('p'), (p) => p.textContent)

        expect(readParagraphs(firstHtml)).toEqual(['Marco, ', 'Marco, '])
        expect(readParagraphs(secondHtml)).toEqual(['Davide, Luigi', 'Davide, Luigi'])
    })

    it('keeps calculation placeholders separate from displayed values', () => {
        const drivers = [
            ...makeDrivers([{ value: 'marco', description: 'Marco' }, { value: 'davide', description: 'Davide' }]),
            { urlName: 'number', name: 'Number', type: 'INTEGER', multivalue: false, visible: true, driverLabel: 'Number', value: '2' }
        ]
        const html = render(`<p>[kn-calc=([kn-parameter='number']+1)] [kn-parameter='people']</p>`, drivers)
        const paragraph = new DOMParser().parseFromString(html, 'text/html').querySelector('p')!
        expect(paragraph.textContent).toBe('3 marco, davide')
    })
})
