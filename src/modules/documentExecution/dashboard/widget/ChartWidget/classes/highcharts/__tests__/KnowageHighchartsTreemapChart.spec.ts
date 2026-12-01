import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { KnowageHighchartsTreemapChart } from '../KnowageHighchartsTreemapChart'

const createLabelSettings = (treemapLabelMode?: string, enabled = true, treemapLayoutAlgorithm?: string) =>
    ({
        settings: {
            series: {
                treemapLabelMode,
                treemapLayoutAlgorithm,
                seriesSettings: [{ label: { enabled, style: { fontSize: '18px', fontFamily: 'Arial', fontWeight: '' } } }]
            }
        }
    }) as any

const createLabelLayout = (treemapLabelMode?: string, enabled = true, treemapLayoutAlgorithm?: string) => {
    const chart = new KnowageHighchartsTreemapChart(null)
    const serie = chart.createSerieElement({ column: { columnName: 'Sales' } }, false)
    serie.data = [
        { id: 'group', name: 'Group' },
        { id: 'category', parent: 'group', name: 'A long category name' },
        { id: 'leaf', parent: 'category', name: 'Q1', value: 10 }
    ]
    chart.model.series = [serie]
    chart.updateSeriesLabelSettings(createLabelSettings(treemapLabelMode, enabled, treemapLayoutAlgorithm))
    return serie
}

describe('KnowageHighchartsTreemapChart', () => {
    it.each(['tiles', 'headers', 'badges', 'groups'])('uses relative levels for the %s label layout', (mode) => {
        const serie = createLabelLayout(mode)
        const levels = serie.levels as any[]

        expect(serie.levelIsConstant).toBe(false)
        expect(serie.dataLabels.enabled).toBe(false)
        expect(levels[0].dataLabels).toMatchObject({
            enabled: true,
            headers: mode === 'tiles' || mode === 'headers',
            align: mode === 'groups' ? 'left' : 'center',
            verticalAlign: mode === 'groups' ? 'top' : 'middle'
        })
        expect(levels[1].dataLabels).toMatchObject({ enabled: mode === 'tiles', headers: false })
        expect(levels.slice(2).every((level) => !level.dataLabels.enabled)).toBe(true)
        expect(serie.dataLabels).toMatchObject({
            format: '{point.name}',
            style: { fontFamily: 'Arial', fontSize: '18px' }
        })
        serie.data.forEach((point: any) => {
            expect(point).not.toHaveProperty('dataLabels')
        })
    })

    it.each(['tiles', 'headers', 'badges', 'groups'])('configures %s labels without reading reactive point data', (mode) => {
        const chart = new KnowageHighchartsTreemapChart(null)
        const serie = chart.createSerieElement({ column: { columnName: 'Sales' } }, false)
        const getData = vi.fn(() => [{ id: 'group', name: 'Group' }, { id: 'leaf', parent: 'group', value: 10 }])
        Object.defineProperty(serie, 'data', { get: getData, configurable: true })
        chart.model = reactive(chart.model)
        chart.model.series = [serie]

        chart.updateSeriesLabelSettings(createLabelSettings(mode))

        expect(getData).not.toHaveBeenCalled()
        expect(chart.model.series[0].dataLabels.style).toMatchObject({ fontFamily: 'Arial', fontSize: '18px' })
    })

    it.each(['tiles', 'headers', 'badges', 'groups'])('keeps explicit label backgrounds and font weights in %s mode', (mode) => {
        const chart = new KnowageHighchartsTreemapChart(null)
        const serie = chart.createSerieElement({ column: { columnName: 'Sales' } }, false)
        chart.model.series = [serie]
        const widget = createLabelSettings(mode)
        widget.settings.series.seriesSettings[0].label.backgroundColor = '#ffffff'
        widget.settings.series.seriesSettings[0].label.style.fontWeight = 'normal'

        chart.updateSeriesLabelSettings(widget)

        expect(serie.levels[0].dataLabels).toMatchObject({ backgroundColor: '#ffffff', style: { fontWeight: 'normal' } })
        expect(serie.levels[1].dataLabels).toMatchObject({ backgroundColor: '#ffffff', style: { fontWeight: 'normal' } })
    })

    it.each(['tiles', 'headers', 'badges', 'groups'])('removes nested gutters and color variations in %s mode', (mode) => {
        const serie = createLabelLayout(mode)
        expect(serie.groupPadding).toBe(0)
        expect(serie.levels.every((level: any) => level.colorByPoint === false && !level.colorVariation)).toBe(true)
    })

    it.each(['tiles', 'headers'])('reserves a light header band only for group labels in %s mode', (mode) => {
        const serie = createLabelLayout(mode)
        expect(serie.layoutAlgorithm).toBe('strip')
        expect(serie.levels[0].dataLabels).toMatchObject({ headers: true, backgroundColor: '#dce6f1' })
        expect(serie.levels[1].dataLabels).toMatchObject({ headers: false, backgroundColor: 'transparent' })
    })

    it('uses a centered dark badge without reserving header space', () => {
        const serie = createLabelLayout('badges')
        expect(serie.levels[0].dataLabels).toMatchObject({
            headers: false,
            align: 'center',
            verticalAlign: 'middle',
            backgroundColor: 'rgba(0,0,0,0.65)',
            borderRadius: 3
        })
    })

    it('places unboxed group names at the top left', () => {
        const serie = createLabelLayout('groups')
        expect(serie.levels[0].dataLabels).toMatchObject({
            headers: false,
            align: 'left',
            verticalAlign: 'top',
            backgroundColor: 'transparent',
            padding: 12
        })
    })

    it.each(['squarified', 'strip', 'stripes', 'sliceAndDice'])('allows %s tile arrangement independently of the label layout', (algorithm) => {
        const serie = createLabelLayout('badges', true, algorithm)
        expect(serie.layoutAlgorithm).toBe(algorithm)
        expect(serie.levels[0].dataLabels).toMatchObject({ headers: false, align: 'center', backgroundColor: 'rgba(0,0,0,0.65)' })
    })

    it('uses the default layout when switching away from badges without a saved mode', () => {
        const serie = createLabelLayout('badges')
        const chart = new KnowageHighchartsTreemapChart(null)
        chart.model.series = [serie]
        chart.updateSeriesLabelSettings(createLabelSettings())

        expect(serie.groupPadding).toBe(0)
        expect(serie.layoutAlgorithm).toBe('strip')
        expect(serie.levels[0].dataLabels).toMatchObject({ enabled: true, headers: true, backgroundColor: '#dce6f1' })
        expect(serie.levels[1].dataLabels).toMatchObject({ enabled: true, headers: false, backgroundColor: 'transparent' })
    })

    it.each([undefined, 'auto'])('replaces the removed layout (%s) with group headers and tile labels', (mode) => {
        const serie = createLabelLayout(mode)
        const defaultLayout = createLabelLayout('tiles')
        expect(serie.levels).toEqual(defaultLayout.levels)
        expect(serie.dataLabels).toEqual(defaultLayout.dataLabels)
        expect(serie.layoutAlgorithm).toBe(defaultLayout.layoutAlgorithm)
    })

    it.each(['auto', 'tiles', 'headers', 'badges', 'groups'])('honors the label toggle in %s mode', (mode) => {
        const serie = createLabelLayout(mode, false)
        expect(serie.dataLabels.enabled).toBe(false)
        expect(serie.levels.every((level: any) => level.dataLabels.enabled === false)).toBe(true)
    })

    it('keeps drilldown disabled when reopening a saved chart', () => {
        const savedModel = new KnowageHighchartsTreemapChart(null).model
        savedModel.plotOptions.series.allowTraversingTree = false
        const chart = new KnowageHighchartsTreemapChart(savedModel)
        const serie = chart.createSerieElement({ column: { columnName: 'Sales' } }, false)

        expect(serie.allowTraversingTree).toBe(false)
        expect(serie.allowDrillToNode).toBe(false)
    })

    it('allows disabling and re-enabling native drilldown', () => {
        const chart = new KnowageHighchartsTreemapChart(null)
        chart.model.plotOptions.series.allowTraversingTree = false
        expect(chart.createSerieElement({ column: { columnName: 'Sales' } }, false).allowTraversingTree).toBe(false)

        chart.model.plotOptions.series.allowTraversingTree = true
        const serie = chart.createSerieElement({ column: { columnName: 'Sales' } }, false)
        expect(serie.allowTraversingTree).toBe(true)
        expect(serie.allowDrillToNode).toBe(true)
    })

    it('preserves native drilldown for existing charts without the setting', () => {
        const savedModel = new KnowageHighchartsTreemapChart(null).model
        delete savedModel.plotOptions.series.allowTraversingTree
        const chart = new KnowageHighchartsTreemapChart(savedModel)

        expect(chart.createSerieElement({ column: { columnName: 'Sales' } }, false).allowTraversingTree).toBe(true)
    })

    it('renders first-level groups as labeled headers', () => {
        const chart = new KnowageHighchartsTreemapChart(null)
        const serie = chart.createSerieElement({ column: { columnName: 'Sales' } }, false)
        const groupLevel = serie.levels.find((level) => level.level === 1)

        expect(serie.levels.filter((level) => level.level === 1)).toHaveLength(1)
        expect(groupLevel?.dataLabels).toMatchObject({
            enabled: true,
            headers: true,
            format: '{point.name}',
            style: {
                color: 'contrast',
                textOutline: 'none'
            }
        })
        expect(serie.dataLabels).toMatchObject({
            format: '{point.name}',
            style: {
                color: 'contrast',
                textOutline: 'none'
            }
        })
    })

    it('keeps configured fonts while distinguishing group headers from tile labels', () => {
        const chart = new KnowageHighchartsTreemapChart(null)
        const serie = chart.createSerieElement({ column: { columnName: 'Sales' } }, false)
        serie.data = [
            { id: 'group', name: 'Group' },
            { id: 'leaf', parent: 'group', name: 'A long category name', value: 10 }
        ]
        chart.model.series = [serie]
        chart.updateSeriesLabelSettings({
            settings: {
                series: {
                    seriesSettings: [{ label: { enabled: true, style: { fontSize: '18px', fontFamily: 'Arial', fontWeight: '' } } }]
                }
            }
        } as any)

        expect(serie.levels[0].dataLabels).toMatchObject({
            headers: true,
            align: 'center',
            style: { fontSize: '18px', fontFamily: 'Arial', fontWeight: 'bold' }
        })
        expect(serie.levels[1].dataLabels).toMatchObject({
            headers: false,
            align: 'center',
            style: { fontSize: '18px', fontFamily: 'Arial' }
        })
        expect(serie.data.every((point: any) => !point.dataLabels)).toBe(true)
    })
})
