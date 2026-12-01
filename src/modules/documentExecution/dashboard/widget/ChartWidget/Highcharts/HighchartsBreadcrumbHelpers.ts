import { IDashboardDriver, IVariable, IWidget } from '@/modules/documentExecution/dashboard/Dashboard'
import { IHighchartsBreadcrumbSettings, IHighchartsChartModel } from '@/modules/documentExecution/dashboard/interfaces/highcharts/DashboardHighchartsWidget'
import { replaceVariablesAndDriversPlaceholders } from '../../interactionsHelpers/InteractionsParserHelper'
import Highcharts from 'highcharts/esm/highcharts.js'

interface IBreadcrumb {
    level: number
    levelOptions: { name?: string }
}

interface IBreadcrumbContext {
    variables: IVariable[]
    drivers: IDashboardDriver[]
}

interface IBreadcrumbChart {
    options?: { chart?: { type?: string } }
    breadcrumbs?: { update: (options: Record<string, unknown>) => void; redraw: () => void }
}

const escapeLabel = (label: string) => label.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)

export const configureTreemapBreadcrumbs = (model: IHighchartsChartModel, widget: IWidget, getContext: () => IBreadcrumbContext) => {
    if (model.chart.type !== 'treemap') return

    const columns = widget.columns.filter((column) => column.fieldType === 'ATTRIBUTE')
    const backgroundColor = typeof model.chart.backgroundColor === 'string' ? model.chart.backgroundColor : '#ffffff'
    const selectedColor = Highcharts.SVGRenderer.prototype.getContrast(backgroundColor)
    model.series?.forEach((series) => {
        const breadcrumbs = Highcharts.merge(model.plotOptions?.series?.breadcrumbs, model.plotOptions?.treemap?.breadcrumbs, series.breadcrumbs)
        const originalFormatter = breadcrumbs.formatter
        // The native selected color follows the browser theme, not the widget background.
        series.breadcrumbs = Highcharts.merge({ buttonTheme: { states: { select: { style: { color: selectedColor } } } } }, breadcrumbs, {
            formatter: function (this: { showFullPath?: boolean }, breadcrumb: IBreadcrumb) {
                const settings = widget.settings.configuration?.breadcrumbs as IHighchartsBreadcrumbSettings | undefined
                const column = columns[breadcrumb.level - 1]
                const override = settings?.levelLabels?.find((level) => level.columnName === column?.columnName)?.label
                const template = breadcrumb.level === 0 ? settings?.rootLabel : override?.trim() ? override : settings?.labelTemplate
                const fallback = () => originalFormatter?.call(this, breadcrumb)
                if (!template?.trim()) return fallback()

                const { variables, drivers } = getContext()
                const label = template.replace(/\$[VP]\{[^{}]+\}|\{(?:name|column)\}/g, (placeholder) => {
                    if (placeholder === '{name}') return String(breadcrumb.levelOptions.name ?? '')
                    if (placeholder === '{column}') return column?.alias || column?.columnName || ''
                    return String(replaceVariablesAndDriversPlaceholders(placeholder, variables, drivers) ?? '')
                })
                if (!label.trim()) return fallback()

                return `${this?.showFullPath === false ? '\u2190 ' : ''}${escapeLabel(label)}`
            }
        })
    })
}

export const refreshTreemapBreadcrumbs = (chart?: IBreadcrumbChart) => {
    if (chart?.options?.chart?.type !== 'treemap' || !chart.breadcrumbs) return

    // Rebuild only breadcrumb buttons, preserving the active tree and rendered points.
    chart.breadcrumbs.update({})
    chart.breadcrumbs.redraw()
}
