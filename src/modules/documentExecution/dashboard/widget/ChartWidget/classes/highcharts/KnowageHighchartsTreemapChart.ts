import { KnowageHighcharts } from './KnowageHighcharts'
import { IVariable, IWidget } from '@/modules/documentExecution/dashboard/Dashboard'
import { updateTreemapChartModel } from './updater/KnowageHighchartsTreemapChartUpdater'
import deepcopy from 'deepcopy'
import { createHierarchyFromData, createTreeSeriesStructureFromHierarchy, getAllColumnsOfSpecificTypeFromDataResponse } from './helpers/setData/HighchartsSetDataHelpers'
import { updateSeriesLabelSettingsWhenOnlySingleSerieIsAvailable } from './helpers/dataLabels/HighchartsDataLabelsHelpers'
import * as highchartsDefaultValues from '../../../WidgetEditor/helpers/chartWidget/highcharts/HighchartsDefaultValues'
import { getTreemapLabelMode } from '../../Highcharts/HighchartsTreemapHelpers'

export class KnowageHighchartsTreemapChart extends KnowageHighcharts {
    constructor(model: any) {
        super()
        this.setSpecificOptionsDefaultValues()
        if (model && model.CHART) this.updateModel(deepcopy(model))
        else if (model && model.plotOptions) {
            this.model = deepcopy(model)
            if (model.chart.type !== 'treemap') {
                this.setSpecificOptionsDefaultValues()
            }
        }
        this.model.chart.type = 'treemap'
        if (!this.model.annotations) this.model.annotations = highchartsDefaultValues.getDefaultAnnotations()
        delete this.model.chart.inverted
        delete this.model.sonification
        if (this.model.plotOptions?.series?.showCheckbox) this.model.plotOptions.series.showCheckbox = false
    }

    updateModel(oldModel: any) {
        updateTreemapChartModel(oldModel, this.model)
    }

    setSpecificOptionsDefaultValues() {
        this.setPlotOptions()
    }

    setPlotOptions() {
        this.model.plotOptions.series.turboThreshold = 15000
        this.model.plotOptions.series.allowTraversingTree = true
    }

    setData(data: any, widgetModel: IWidget, variables: IVariable[]) {
        this.model.series = []

        const attributeColumns = getAllColumnsOfSpecificTypeFromDataResponse(data, widgetModel, 'ATTRIBUTE')
        const measureColumns = getAllColumnsOfSpecificTypeFromDataResponse(data, widgetModel, 'MEASURE')
        const interactions = widgetModel.settings?.interactions
        const interactionsEnabled = interactions.selection.enabled || interactions.crossNavigation.enabled
        this.setTreeData(data, attributeColumns, measureColumns, interactionsEnabled)
        return this.model.series
    }

    setTreeData(data: any, attributeColumns: any[], measureColumns: any[], interactionsEnabled: boolean) {
        if (!data || !measureColumns[0] || attributeColumns.length < 2) return
        const measureColumn = measureColumns[0]
        const serieElement = this.createSerieElement(measureColumn, interactionsEnabled)
        const hierarchy = {} as any
        createHierarchyFromData(this.model, hierarchy, data, attributeColumns, measureColumn)
        const treemapArray = createTreeSeriesStructureFromHierarchy(hierarchy)

        treemapArray.forEach((el: any) => {
            if (el.value === 0) delete el.value
        })
        treemapArray.splice(0, 1)
        serieElement.data = treemapArray
        this.model.series = [serieElement]
        this.model.colors = []
    }

    createSerieElement(measureColumn: any, interactionsEnabled: boolean) {
        const allowTraversingTree = this.model.plotOptions.series.allowTraversingTree ?? true
        const serieElement = {
            id: 0,
            name: measureColumn.column.columnName,
            data: [] as any[],
            type: 'treemap',
            layoutAlgorithm: 'strip',
            allowDrillToNode: !interactionsEnabled && allowTraversingTree,
            allowTraversingTree,
            levelIsConstant: false,
            alternateStartingDirection: true,
            borderColor: 'rgba(255,255,255,0.5)',
            borderWidth: 2,
            groupPadding: 0,
            showInLegend: false,
            animationLimit: 1000,
            dataLabels: {
                enabled: false,
                format: '{point.name}',
                padding: 5,
                allowOverlap: false,
                style: {
                    color: 'contrast',
                    fontSize: '13px',
                    fontWeight: 'normal',
                    textOutline: 'none',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'normal',
                    lineClamp: 3
                }
            },
            levels: [
                {
                    level: 1,
                    dataLabels: {
                        enabled: true,
                        headers: true,
                        format: '{point.name}',
                        align: 'center',
                        backgroundColor: '#dce6f1',
                        padding: 6,
                        style: {
                            color: 'contrast',
                            fontSize: '13px',
                            fontWeight: 'bold',
                            textOutline: 'none',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            lineClamp: 1
                        }
                    },
                    borderWidth: 4,
                    borderColor: '#ffffff',
                    colorByPoint: false
                },
                {
                    level: 2,
                    colorByPoint: false,
                    dataLabels: { enabled: true, headers: false }
                },
                {
                    level: 3,
                    colorByPoint: false,
                    dataLabels: { enabled: false, headers: false }
                },
                {
                    level: 4,
                    colorByPoint: false,
                    dataLabels: { enabled: false, headers: false }
                }
            ]
        }

        return serieElement
    }

    updateSeriesLabelSettings(widgetModel: IWidget) {
        const settings = widgetModel.settings?.series
        const mode = getTreemapLabelMode(settings?.treemapLabelMode)
        const enabled = settings?.seriesSettings?.[0]?.label.enabled !== false
        const headers = mode === 'tiles' || mode === 'headers'
        this.model.series.forEach((serie: any) => {
            const defaults = this.createSerieElement({ column: { columnName: serie.name } }, false)
            serie.dataLabels = defaults.dataLabels
            serie.levels = defaults.levels
            serie.groupPadding = defaults.groupPadding
            serie.borderWidth = defaults.borderWidth
            serie.borderColor = defaults.borderColor
            serie.layoutAlgorithm = settings?.treemapLayoutAlgorithm ?? (headers ? 'strip' : 'squarified')
            serie.data.forEach((point: any) => delete point.dataLabels)
        })
        updateSeriesLabelSettingsWhenOnlySingleSerieIsAvailable(this.model, widgetModel)
        this.model.series.forEach((serie: any) => {
            serie.dataLabels.enabled = false
            serie.levels.forEach((level: any) => {
                const isGroup = level.level === 1
                level.dataLabels = {
                    ...level.dataLabels,
                    enabled: enabled && (isGroup || (mode === 'tiles' && level.level === 2)),
                    headers: headers && isGroup,
                    align: mode === 'groups' ? 'left' : 'center',
                    verticalAlign: mode === 'groups' ? 'top' : 'middle',
                    inside: true,
                    padding: isGroup && mode === 'groups' ? 12 : 6,
                    backgroundColor: isGroup && headers ? '#dce6f1' : isGroup && mode === 'badges' ? 'rgba(0,0,0,0.65)' : 'transparent',
                    borderRadius: mode === 'badges' ? 3 : 0
                }
            })
            serie.data.forEach((point: any) => {
                if (!point.dataLabels) return
                // Let relative levels control labels after native tree traversal.
                for (const property of ['enabled', 'headers', 'align', 'distance', 'padding']) delete point.dataLabels[property]
                if (!point.dataLabels.backgroundColor) delete point.dataLabels.backgroundColor
                delete point.dataLabels.style.whiteSpace
                delete point.dataLabels.style.lineClamp
            })
        })
    }
}
