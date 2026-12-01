import { describe, expect, it, vi } from 'vitest'
import Highcharts from 'highcharts/esm/highcharts.js'
import 'highcharts/esm/modules/treemap.js'
import { configureTreemapBreadcrumbs, refreshTreemapBreadcrumbs } from '../HighchartsBreadcrumbHelpers'

const createFixture = (breadcrumbs: Record<string, unknown> = {}) => {
    const widget = {
        columns: [
            { columnName: 'Family', fieldType: 'ATTRIBUTE' },
            { columnName: 'Category', alias: 'Product category', fieldType: 'ATTRIBUTE' },
            { columnName: 'Quarter', fieldType: 'ATTRIBUTE' },
            { columnName: 'Sales', fieldType: 'MEASURE' }
        ],
        settings: { configuration: { breadcrumbs } }
    } as any
    const context = {
        variables: [{ name: 'currency', value: 'EUR' }],
        drivers: [{ name: 'Fiscal year', urlName: 'year', value: '2026', description: 'FY 2026' }]
    } as any
    const model = {
        chart: { type: 'treemap', animation: false, width: 500, height: 300 },
        plotOptions: { series: {} },
        accessibility: { enabled: false },
        series: [
            {
                type: 'treemap',
                name: 'Sales',
                allowTraversingTree: true,
                animation: false,
                dataLabels: { enabled: false },
                data: [
                    { id: 'food', name: 'Food' },
                    { id: 'meat', parent: 'food', name: 'Meat' },
                    { id: 'q1', parent: 'meat', name: 'Q1', value: 10 },
                    { id: 'q2', parent: 'meat', name: 'Q2', value: 20 },
                    { id: 'drink', name: 'Drink' },
                    { id: 'juice', parent: 'drink', name: 'Juice' },
                    { id: 'dq1', parent: 'juice', name: 'Q1', value: 30 }
                ]
            }
        ]
    } as any
    return { widget, context, model }
}

const renderFixture = (fixture: ReturnType<typeof createFixture>) => {
    configureTreemapBreadcrumbs(fixture.model, fixture.widget, () => fixture.context)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const chart = Highcharts.chart(container, fixture.model) as any
    chart.series[0].setRootNode('meat', true)
    return {
        chart,
        labels: () => chart.breadcrumbs.list.map((breadcrumb) => chart.breadcrumbs.elementList[breadcrumb.level].button.text.element.textContent),
        destroy() {
            chart.destroy()
            container.remove()
        }
    }
}

describe('treemap breadcrumb labels', () => {
    it.each([
        ['#ffffff', '#000000'],
        ['#111111', '#FFFFFF']
    ])('keeps the active label readable on a %s background after hover and refresh', (backgroundColor, expectedColor) => {
        const fixture = createFixture({
            rootLabel: 'pippo',
            labelTemplate: 'pluto',
            levelLabels: [
                { columnName: 'Family', label: 'paperino' },
                { columnName: 'Category', label: 'cornacchione' }
            ]
        })
        fixture.model.chart.backgroundColor = backgroundColor
        const treemap = renderFixture(fixture)
        try {
            const activeButton = () => treemap.chart.breadcrumbs.elementList[2].button
            expect(treemap.labels()).toEqual(['pippo', 'paperino', 'cornacchione'])
            expect(activeButton().state).toBe(2)
            expect(activeButton().text.styles.color).toBe(expectedColor)

            activeButton().setState(1)
            activeButton().setState(2)
            expect(activeButton().text.styles.color).toBe(expectedColor)

            refreshTreemapBreadcrumbs(treemap.chart)
            expect(activeButton().text.styles.color).toBe(expectedColor)
            expect(treemap.chart.series[0].rootNode).toBe('meat')
        } finally {
            treemap.destroy()
        }
    })

    it('preserves explicit breadcrumb colors and other state settings inherited from plot options', () => {
        const fixture = createFixture()
        fixture.model.plotOptions.series.breadcrumbs = { buttonTheme: { states: { hover: { fill: '#eeeeee' } } } }
        fixture.model.plotOptions.treemap = { breadcrumbs: { buttonTheme: { states: { select: { style: { color: '#123456', fontWeight: 'normal' } } } } } }
        const treemap = renderFixture(fixture)
        try {
            const button = treemap.chart.breadcrumbs.elementList[2].button
            expect(button.text.styles.color).toBe('#123456')
            expect(button.text.styles.fontWeight).toBe('normal')
            expect(treemap.chart.breadcrumbs.options.buttonTheme.states.hover.fill).toBe('#eeeeee')
        } finally {
            treemap.destroy()
        }
    })

    it('renders root, common and column-specific templates without changing node names', () => {
        const fixture = createFixture({
            rootLabel: 'Overview $P{year}',
            labelTemplate: '{column}: {name} ($V{currency})',
            levelLabels: [{ columnName: 'Category', label: 'Category {name} - $P{year_description}' }]
        })
        const treemap = renderFixture(fixture)
        try {
            expect(treemap.labels()).toEqual(['Overview 2026', 'Family: Food (EUR)', 'Category Meat - FY 2026'])
            expect(treemap.chart.series[0].points.find((point) => point.id === 'meat').name).toBe('Meat')
            expect(fixture.widget.settings.configuration.breadcrumbs.rootLabel).toBe('Overview $P{year}')
        } finally {
            treemap.destroy()
        }
    })

    it('updates current values and templates without redrawing points or losing drilldown and selections', () => {
        const fixture = createFixture({
            rootLabel: 'Overview $P{year}',
            labelTemplate: '{column}: {name} ($V{currency})',
            levelLabels: [{ columnName: 'Category', label: 'Category {name}' }]
        })
        const treemap = renderFixture(fixture)
        try {
            const series = treemap.chart.series[0]
            const point = series.points.find((point) => point.id === 'q1')
            point.select(true, false)
            const list = treemap.chart.breadcrumbs.list
            const redraw = vi.spyOn(treemap.chart, 'redraw')
            fixture.context.variables[0].value = 'USD'
            fixture.context.drivers[0].value = '2027'
            fixture.widget.settings.configuration.breadcrumbs.rootLabel = 'All $P{year}'
            fixture.widget.settings.configuration.breadcrumbs.levelLabels[0].label = ''

            refreshTreemapBreadcrumbs(treemap.chart)

            expect(treemap.labels()).toEqual(['All 2027', 'Family: Food (USD)', 'Product category: Meat (USD)'])
            expect(treemap.chart.series[0]).toBe(series)
            expect(series.points.find((candidate) => candidate.id === 'q1')).toBe(point)
            expect(point.selected).toBe(true)
            expect(series.rootNode).toBe('meat')
            expect(treemap.chart.breadcrumbs.list).toBe(list)
            expect(redraw).not.toHaveBeenCalled()

            fixture.widget.settings.configuration.breadcrumbs = {}
            refreshTreemapBreadcrumbs(treemap.chart)
            expect(treemap.labels()).toEqual(['Sales', 'Food', 'Meat'])
        } finally {
            treemap.destroy()
        }
    })

    it('keeps native breadcrumb labels when settings are missing or resolve to empty text', () => {
        const fixture = createFixture()
        delete fixture.widget.settings.configuration.breadcrumbs
        const treemap = renderFixture(fixture)
        try {
            expect(treemap.labels()).toEqual(['Sales', 'Food', 'Meat'])
            fixture.widget.settings.configuration.breadcrumbs = { rootLabel: '$P{missing}', labelTemplate: '$V{missing}' }
            refreshTreemapBreadcrumbs(treemap.chart)
            expect(treemap.labels()).toEqual(['Sales', 'Food', 'Meat'])
        } finally {
            treemap.destroy()
        }
    })

    it('preserves zero values, escapes text and does not expand placeholders inside node names', () => {
        const fixture = createFixture({ labelTemplate: '{name}: $V{currency} / $P{year}' })
        fixture.context.variables[0].value = 0
        fixture.context.drivers[0].value = 0
        configureTreemapBreadcrumbs(fixture.model, fixture.widget, () => fixture.context)
        const formatter = fixture.model.series[0].breadcrumbs.formatter

        expect(formatter({ level: 1, levelOptions: { name: '<Food & $V{currency}>' } })).toBe('&lt;Food &amp; $V{currency}&gt;: 0 / 0')
        expect(formatter.call({ showFullPath: false }, { level: 1, levelOptions: { name: 'Food' } })).toBe('\u2190 Food: 0 / 0')
    })

    it('preserves configured native formatters when no custom label applies and leaves other chart types unchanged', () => {
        const fixture = createFixture()
        const formatter = vi.fn(() => 'Existing label')
        fixture.model.series[0].breadcrumbs = { formatter }
        configureTreemapBreadcrumbs(fixture.model, fixture.widget, () => fixture.context)
        expect(fixture.model.series[0].breadcrumbs.formatter({ level: 1, levelOptions: { name: 'Food' } })).toBe('Existing label')

        fixture.model.chart.type = 'column'
        fixture.model.series[0].breadcrumbs.formatter = formatter
        configureTreemapBreadcrumbs(fixture.model, fixture.widget, () => fixture.context)
        expect(fixture.model.series[0].breadcrumbs.formatter).toBe(formatter)
    })
})
