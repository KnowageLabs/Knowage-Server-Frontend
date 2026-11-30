import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import WidgetController from '../WidgetController.vue'
import { addParametersToData } from '../../DashboardDataProxy'
import { createDatasetExportBody } from '../../helpers/DashboardExportHelper'
import { getActiveInteractions } from '../TableWidget/TableWidgetHelper'
import { formatParameterForPreview } from '../interactionsHelpers/PreviewHelper'

const { dashStore } = vi.hoisted(() => ({ dashStore: { dashboards: {} as Record<string, any> } }))

vi.mock('@/App.store', () => ({ default: () => ({}) }))
vi.mock('../../Dashboard.store', () => ({ default: () => dashStore }))
vi.mock('../../DashboardDataProxy', () => ({ addParametersToData: vi.fn(), getWidgetData: vi.fn() }))
vi.mock('../../DashboardHelpers', () => ({ emitter: { on: vi.fn(), off: vi.fn(), emit: vi.fn() }, canEditDashboard: vi.fn(), DATASET_EXPORT_FORMATS: [] }))
vi.mock('../../helpers/DashboardToastHelper', () => ({ showDashboardActionToast: vi.fn(), showDashboardWidgetError: vi.fn() }))
vi.mock('../WidgetRenderer.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../WidgetButtonBar.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../commonComponents/QuickWidgetDialog.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../commonComponents/ChangeWidgetDialog.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../WidgetSearchDialog/WidgetSearchDialog.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../SheetPickerDialog/SheetPickerDialog.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../dataset/DatasetEditorDataTab/DatasetEditorPreview.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../interactionsHelpers/DatasetAssociationsHelper', () => ({ datasetIsUsedInAssociations: vi.fn() }))
vi.mock('../interactionsHelpers/InteractionHelper', () => ({ loadAssociativeSelections: vi.fn() }))
vi.mock('../interactionsHelpers/PreviewHelper', () => ({ formatParameterForPreview: vi.fn() }))
vi.mock('../WidgetControllerHelpers', () => ({ quickWidgetCreateChartFromTable: vi.fn(), quickWidgetCreateTableFromChart: vi.fn() }))
vi.mock('../../helpers/DashboardExportHelper', () => ({ createDatasetExportBody: vi.fn(), createWidgetExportBody: vi.fn() }))
vi.mock('../PivotWidget/PivotWidgetExportHelper', () => ({ enrichPivotWidgetWithSortState: vi.fn() }))
vi.mock('@/helpers/commons/fileHelper', () => ({ downloadDirectFromResponse: vi.fn() }))
vi.mock('dom-to-image-more', () => ({ default: {} }))

describe('Dataset Preview direct downloads', () => {
    let buildBody: typeof createDatasetExportBody
    let inheritParameters: typeof addParametersToData
    let formatParameter: typeof formatParameterForPreview

    beforeAll(async () => {
        const [exports, dataProxy, preview] = await Promise.all([
            vi.importActual<typeof import('../../helpers/DashboardExportHelper')>('../../helpers/DashboardExportHelper'),
            vi.importActual<typeof import('../../DashboardDataProxy')>('../../DashboardDataProxy'),
            vi.importActual<typeof import('../interactionsHelpers/PreviewHelper')>('../interactionsHelpers/PreviewHelper')
        ])
        buildBody = exports.createDatasetExportBody
        inheritParameters = dataProxy.addParametersToData
        formatParameter = preview.formatParameterForPreview
    }, 30000)

    beforeEach(() => {
        vi.clearAllMocks()
        dashStore.dashboards = {}
        vi.mocked(createDatasetExportBody).mockReset()
        vi.mocked(addParametersToData).mockReset()
        vi.mocked(formatParameterForPreview).mockReset()
    })

    it.each(['csv', 'xls'])('resolves the filename from the real table interaction through the %s request', async (format) => {
        vi.mocked(createDatasetExportBody).mockImplementationOnce(buildBody)
        vi.mocked(addParametersToData).mockImplementationOnce(inheritParameters)
        vi.mocked(formatParameterForPreview).mockImplementationOnce(formatParameter)
        const dashboard = {
            drivers: [{ urlName: 'par_year', value: '2026' }],
            configuration: { datasets: [{ id: 12, parameters: [{ name: 'par_year', value: '$P{par_year}' }], drivers: [] }] }
        }
        dashStore.dashboards.dashboard = dashboard
        const controller = {
            dashboardId: 'dashboard',
            dashboards: { dashboard },
            dashStore: { $state: { dashboards: { dashboard } } },
            variables: [{ name: 'current_year', value: 2026 }, { name: 'previous_year', value: 2025 }],
            datasets: [{ id: { dsId: 12 }, parameters: [{ name: 'par_year', defaultValue: '2020', multiValue: false }], drivers: [] }],
            widget: { type: 'table' },
            selectedDataset: null,
            datasetExportFileName: '',
            $http: { post: vi.fn().mockResolvedValue({}) },
            $t: (key: string) => key
        } as any
        for (const name of ['previewInteractionDataset', 'directDownloadDataset', 'getPreviewDrivers']) controller[name] = WidgetController.methods![name].bind(controller)
        const [previewSettings] = getActiveInteractions({ colDef: {} }, {
            preview: { enabled: true, type: 'allRow', dataset: 12, directDownload: true, parameters: [{ name: 'par_year', enabled: true, type: '' }], exportFileName: 'Sales $P{par_year} $V{current_year} $V{previous_year}' }
        } as any)

        await controller.previewInteractionDataset({ previewSettings, directDownloadFormat: format })

        expect(controller.$http.post.mock.calls[0][0]).toContain(`/2.0/export/dataset/12/${format}`)
        expect(controller.$http.post.mock.calls[0][1].fileName).toBe('Sales 2026 2026 2025')
        expect(controller.$http.post.mock.calls[0][1].parameters).toEqual([{ name: 'par_year', multiValue: false, value: '2026' }])

        vi.mocked(createDatasetExportBody).mockImplementationOnce(buildBody)
        vi.mocked(addParametersToData).mockImplementationOnce(inheritParameters)
        vi.mocked(formatParameterForPreview).mockImplementationOnce(formatParameter)
        dashboard.drivers[0].value = '2027'
        controller.variables[0].value = 2027
        controller.variables[1].value = 2026
        await controller.previewInteractionDataset({ previewSettings, directDownloadFormat: format })
        expect(controller.$http.post.mock.calls[1][1].fileName).toBe('Sales 2027 2027 2026')
        expect(controller.$http.post.mock.calls[1][1].parameters[0].value).toBe('2027')
        expect(dashboard.configuration.datasets[0].parameters[0].value).toBe('$P{par_year}')
    })

    it('passes the configured filename and runtime context to the export request', async () => {
        const dashboard = { drivers: [{ urlName: 'year', value: '2026' }], configuration: { variables: [] } }
        const variables = [{ name: 'region', value: 'EMEA' }]
        const body = { fileName: 'Sales 2026 EMEA', parameters: [{ name: 'country', value: 'IT' }] }
        const controller = {
            dashboardId: 'dashboard',
            dashboards: { dashboard },
            variables,
            datasetExportFileName: 'Sales $P{year} $V{region}',
            selectedDataset: { parameters: [{ name: 'country', value: 'IT', multiValue: false }] },
            getPreviewDrivers: vi.fn(() => []),
            $http: { post: vi.fn().mockResolvedValue({}) },
            $t: (key: string) => key
        }
        vi.mocked(createDatasetExportBody).mockReturnValueOnce(body)

        await WidgetController.methods!.directDownloadDataset.call(controller, 12, 'xls')

        expect(createDatasetExportBody).toHaveBeenCalledWith(
            { parameters: [{ name: 'country', value: 'IT', multiValue: false }] },
            'Sales $P{year} $V{region}',
            dashboard,
            variables
        )
        expect(controller.$http.post.mock.calls[0][0]).toContain('/2.0/export/dataset/12/xls')
        expect(controller.$http.post.mock.calls[0][1]).toBe(body)
    })

    it('loads the interaction filename and clears it for a subsequent unconfigured preview', async () => {
        const controller = {
            datasets: [{ id: { dsId: 12 }, parameters: [], drivers: [] }],
            dashboardId: 'dashboard',
            dashStore: { $state: { dashboards: { dashboard: { configuration: { datasets: [{ id: 12, parameters: [], drivers: [] }] } } } } },
            widget: { type: 'table' },
            datasetExportFileName: '',
            selectedDataset: null,
            directDownloadDataset: vi.fn()
        }
        const previewInteractionDataset = WidgetController.methods!.previewInteractionDataset.bind(controller)

        await previewInteractionDataset({ previewSettings: { dataset: 12, directDownload: true, exportFileName: 'Sales $P{year}' }, directDownloadFormat: 'xls' })
        expect(controller.datasetExportFileName).toBe('Sales $P{year}')
        expect(controller.directDownloadDataset).toHaveBeenCalledWith(12, 'xls')

        await previewInteractionDataset({ previewSettings: { dataset: 12, directDownload: true }, directDownloadFormat: 'csv' })
        expect(controller.datasetExportFileName).toBe('')
    })
})
