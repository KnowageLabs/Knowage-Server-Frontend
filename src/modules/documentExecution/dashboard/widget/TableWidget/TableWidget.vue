<template>
    <div class="kn-table-widget-container p-d-flex p-d-row kn-flex">
        <div v-if="selectedColumn" class="multiselect-overlay kn-cursor-pointer" @click="applyMultiSelection">
            <i class="fas fa-bolt p-mr-2" />
            {{ $t('dashboard.tableWidget.launchSelection') }}
        </div>
        <div v-if="multiSelectedLinkRows.length > 0" class="multiselect-overlay kn-cursor-pointer" @click="applyMultiLink">
            <i class="fas fa-external-link-alt p-mr-2" />
            {{ $t('dashboard.tableWidget.launchSelection') }}
        </div>
        <div v-if="multiSelectedPreviewRows.length > 0" class="multiselect-overlay kn-cursor-pointer" @click="applyMultiPreview">
            <i class="fas fa-eye p-mr-2" />
            {{ $t('dashboard.tableWidget.launchSelection') }}
        </div>
        <div v-if="multiSelectedCrossNavRows.length > 0" class="multiselect-overlay kn-cursor-pointer" @click="applyMultiCrossNav">
            <i class="fas fa-share-alt p-mr-2" />
            {{ $t('dashboard.tableWidget.launchSelection') }}
        </div>

        <ag-grid-vue class="kn-table-widget-grid ag-theme-alpine kn-flex" :grid-options="gridOptions" :context="context" :theme="themeBalham"> </ag-grid-vue>
        <ContextMenu ref="interactionMenu" :model="interactionsMenuItems" />

        <PaginatorRenderer v-if="showPaginator" :prop-widget="propWidget" :prop-widget-pagination="widgetModel.settings.pagination" @page-changed="$emit('pageChanged')" />
        <TruncationDialog v-if="truncateDialogVisible" :cellContent="truncateDialogCellContent" :visible="truncateDialogVisible" :dashboard-id="dashboardId" @close="truncateDialogVisible = false" />
    </div>
</template>

<script lang="ts">
import { emitter, DATASET_EXPORT_FORMATS } from '../../DashboardHelpers'
import { mapActions } from 'pinia'
import { IDataset, ISelection, ITableWidgetColumnStyle, ITableWidgetColumnStyles, ITableWidgetVisualizationTypes, IVariable, IWidget, IWidgetInteractions, ITableWidgetLink } from '../../Dashboard'
import { defineComponent, PropType } from 'vue'
import { createNewTableSelection, isConditionMet, formatRowDataForCrossNavigation, getFormattedClickedValueForCrossNavigation, getActiveInteractions, replaceTooltipConfigurationVariablesAndParametersPlaceholders } from './TableWidgetHelper'
import { executeTableWidgetCrossNavigation, updateStoreSelections } from '../interactionsHelpers/InteractionHelper'
import { openNewLinkTableWidget } from '../interactionsHelpers/InteractionLinkHelper'
import { startTableWidgetIFrameInteractions } from '../interactionsHelpers/IFrameInteractionHelper'
import mainStore from '../../../../../App.store'
import dashboardStore from '../../Dashboard.store'
import descriptor from '../../dataset/DatasetEditorDescriptor.json'
import CellRenderer from './CellRenderer'
import HeaderRenderer from './HeaderRenderer.vue'
import TooltipRenderer from './TooltipRenderer.vue'
import SummaryRowRenderer from './SummaryRowRenderer.vue'
import HeaderGroupRenderer from './HeaderGroupRenderer.vue'
import PaginatorRenderer from './PaginatorRenderer.vue'
import store from '../../Dashboard.store'
import ContextMenu from 'primevue/contextmenu'
import TruncationDialog from './TruncationDialog.vue'
import { replaceVariablesPlaceholdersByVariableName } from '../interactionsHelpers/InteractionsParserHelper'
import deepcopy from 'deepcopy'
import { themeBalham } from 'ag-grid-community'
import { AgGridVue } from '@/composables/useAgGrid'

export default defineComponent({
    name: 'table-widget',
    components: {
        AgGridVue,
        // eslint-disable-next-line vue/no-unused-components
        HeaderRenderer,
        // eslint-disable-next-line vue/no-unused-components
        SummaryRowRenderer,
        // eslint-disable-next-line vue/no-unused-components
        HeaderGroupRenderer,
        // eslint-disable-next-line vue/no-unused-components
        TooltipRenderer,
        PaginatorRenderer,
        ContextMenu,
        TruncationDialog
    },
    props: {
        propWidget: { type: Object as PropType<IWidget>, required: true },
        editorMode: { type: Boolean, required: false },
        datasets: { type: Array as PropType<IDataset[]>, required: true },
        dataToShow: { type: Object as any, required: true },
        propActiveSelections: { type: Array as PropType<ISelection[]>, required: true },
        dashboardId: { type: String, required: true },
        propVariables: { type: Array as PropType<IVariable[]>, required: true }
    },
    emits: ['pageChanged', 'sortingChanged', 'launchSelection', 'datasetInteractionPreview'],
    setup() {
        const store = dashboardStore()
        const appStore = mainStore()
        return { store, appStore }
    },
    data() {
        return {
            descriptor,
            widgetModel: {} as IWidget,
            gridOptions: null as any,
            columnsNameArray: [] as any,
            rowData: [] as any,
            columnDefs: [] as any,
            gridApi: null as any,
            columnApi: null as any,
            overlayNoRowsTemplateTest: null as any,
            tableData: [] as any,
            showPaginator: false,
            activeSelections: [] as ISelection[],
            multiSelectedCells: [] as any,
            selectedColumn: false as any,
            selectedColumnArray: [] as any,
            context: null as any,
            interactionsMenuItems: [] as any,
            truncateDialogVisible: false,
            truncateDialogCellContent: '',
            variables: [] as IVariable[],
            themeBalham: themeBalham,
            multiSelectedLinkRows: [] as any[],
            multiSelectedPreviewRows: [] as any[],
            multiSelectedCrossNavRows: [] as any[]
        }
    },
    watch: {
        'appStore.locale'() {
            this.gridApi?.redrawRows()
        },
        propWidget: {
            handler() {
                this.loadWidgetModel()
                if (!this.editorMode) this.refreshGridConfiguration(true)
            },
            deep: true
        },
        dataToShow() {
            this.tableData = this.dataToShow
            this.refreshGridConfiguration(true)
            this.updatePagination()
        },
        propActiveSelections() {
            this.loadActiveSelections()
        },
        propVariables() {
            this.loadVariables()
            this.refreshColumnsIfVariableConditionsExist()
        }
    },
    beforeMount() {
        this.context = { componentParent: this }
    },
    created() {
        this.setEventListeners()
        this.loadVariables()
        this.loadWidgetModel()
        this.loadActiveSelections()
        this.setupDatatableOptions()
        this.loadActiveSelectionValue()
        this.tableData = this.dataToShow
        this.updatePagination()
    },
    unmounted() {
        this.removeEventListeners()
    },
    methods: {
        ...mapActions(store, ['setSelections']),
        ...mapActions(dashboardStore, ['getDashboardDrivers']),
        loadWidgetModel() {
            this.widgetModel = this.propWidget
        },
        setEventListeners() {
            emitter.on('refreshTable', this.refreshGridConfigurationWithoutData)
            emitter.on('selectionsDeleted', this.onSelectionsDeleted)
        },
        removeEventListeners() {
            emitter.off('refreshTable', this.refreshGridConfigurationWithoutData)
            emitter.off('selectionsDeleted', this.onSelectionsDeleted)
        },
        loadActiveSelections() {
            this.activeSelections = this.propActiveSelections
        },
        loadActiveSelectionValue() {
            if (this.editorMode) return false
            const index = this.activeSelections.findIndex((selection: ISelection) => selection.datasetId === this.widgetModel.dataset && selection.columnName === this.widgetModel.columns[0]?.columnName)
            if (index !== -1) {
                const modalSelection = this.widgetModel.settings.interactions.selection
                const selection = this.activeSelections[index]
                if (modalSelection.multiselection.enabled) {
                    this.setSelectedCellForMultiselected(selection.columnName)
                    this.multiSelectedCells = selection.value
                }
            }
        },
        loadVariables() {
            this.variables = this.propVariables
        },
        refreshColumnsIfVariableConditionsExist() {
            const visCond = this.widgetModel.settings?.visualization?.visibilityConditions
            if (!visCond?.enabled) return
            const hasVariableCondition = visCond.conditions.some((condition) => condition.condition.type === 'variable')
            if (!hasVariableCondition) return
            const gridColumns = this.createGridColumns(this.tableData?.metaData?.fields)
            this.gridApi?.setGridOption('columnDefs', gridColumns)
            this.gridApi?.redrawRows()
        },
        setSelectedCellForMultiselected(columnName: string) {
            if (!columnName || !this.tableData || !this.tableData.metaData) this.selectedColumn = ''
            const index = this.tableData.metaData.fields?.findIndex((field: any) => field.header === columnName)
            this.selectedColumn = index !== -1 ? this.tableData.metaData.fields[index].name : ''
        },
        setupDatatableOptions() {
            this.gridOptions = {
                // PROPERTIES
                columnDefs: this.columnDefs,
                tooltipShowDelay: 100,
                tooltipMouseTrack: true,
                overlayNoRowsTemplate: this.overlayNoRowsTemplateTest,
                defaultColDef: { flex: 1 },
                rowSelection: 'single',
                enableCellSpan: true,
                suppressMovableColumns: true,
                suppressDragLeaveHidesColumns: true,
                suppressRowGroupHidesColumns: true,
                suppressRowHoverHighlight: true,
                suppressRowClickSelection: true,
                suppressCellFocus: true,
                suppressMultiRangeSelection: true,
                suppressRowVirtualisation: false,
                rowHeight: 25,

                // EVENTS
                onCellClicked: this.onCellClicked,

                // CALLBACKS
                onGridReady: this.onGridReady,
                getRowStyle: this.getRowStyle,
                getRowHeight: this.getRowHeight
            }
        },
        onGridReady(params) {
            this.gridApi = params.api
            this.columnApi = params.columnApi

            this.refreshGridConfiguration(true)
        },
        async refreshGridConfiguration(updateData?: boolean) {
            const gridColumns = this.createGridColumns(this.tableData?.metaData?.fields)
            this.toggleHeaders(this.widgetModel.settings.configuration.headers)
            this.gridApi?.setGridOption('columnDefs', gridColumns)

            if (updateData) this.updateData(this.tableData?.rows)
        },
        refreshGridConfigurationWithoutData() {
            if (this.editorMode) {
                const gridColumns = this.createGridColumns(this.tableData?.metaData?.fields)
                this.toggleHeaders(this.widgetModel.settings.configuration.headers)
                this.gridApi?.setGridOption('columnDefs', gridColumns)
                this.gridApi?.redrawRows()
            }
        },
        toggleHeaders(headersConfiguration) {
            const headerHeight = headersConfiguration.enabled ? this.parseHeight(this.widgetModel.settings.style.headers.height, 25) : 0
            this.gridApi?.setGridOption('headerHeight', headerHeight)
        },
        parseHeight(value: any, defaultValue: number): number {
            if (value === undefined || value === null || value === '') return defaultValue
            const numValue = typeof value === 'number' ? value : parseInt(String(value), 10)
            return isNaN(numValue) ? defaultValue : numValue
        },
        getRowHeight() {
            const rowsConfiguration = this.widgetModel.settings.style.rows
            if (rowsConfiguration.height && rowsConfiguration.height != 0) return rowsConfiguration.height
            else return 25
        },
        createGridColumns(responseFields = [] as any[]) {
            const columns = [] as any
            const columnGroups = {}
            this.columnsNameArray = []

            const dashboardDrivers = this.getDashboardDrivers(this.dashboardId)
            const dashboardVariables = this.variables
            const dataset = { type: 'SbiFileDataSet' }

            const conditionalStyles = this.getFormattedConditionalStyles(this.propWidget.settings.conditionalStyles)
            const columnDataMap = {}
            this.widgetModel.columns.forEach((widgetColumn) => {
                const matchingResponseField = responseFields.find((field) => typeof field === 'object' && widgetColumn.alias.toLowerCase() === field.header.toLowerCase())
                if (matchingResponseField && widgetColumn.id !== undefined) columnDataMap[widgetColumn.id] = matchingResponseField.name
            })
            // const selectedColumnsIds = this.propWidget.columns.map((currElement) => {
            //     return currElement.id
            // })
            // const columnsWithConditionalStyles = conditionalStyles.conditions.filter((condition) => selectedColumnsIds.includes(condition.target))
            const columnsWithConditionalStyles = conditionalStyles.conditions

            if (this.widgetModel.settings.configuration.rows.indexColumn) {
                columns.push({
                    colId: 'indexColumn',
                    // pinned (summary) rows are not data rows, so they get no index number
                    valueGetter: `node.rowPinned ? '' : node.rowIndex + 1`,
                    headerName: '',
                    pinned: 'left',
                    width: 55,
                    sortable: false,
                    filter: false,
                    headerComponent: HeaderRenderer,
                    headerComponentParams: { propWidget: this.widgetModel },
                    cellRenderer: CellRenderer,
                    cellRendererParams: { colId: 'indexColumn', propWidget: this.widgetModel, columnDataMap, columnsWithConditionalStyles }
                })
            }

            for (const datasetColumn in this.widgetModel.columns) {
                for (const responseField in responseFields) {
                    const thisColumn = this.widgetModel.columns[datasetColumn]

                    if (typeof responseFields[responseField] == 'object' && ((dataset.type == 'SbiSolrDataSet' && thisColumn.alias.toLowerCase() === responseFields[responseField].header) || thisColumn.alias.toLowerCase() === responseFields[responseField].header.toLowerCase())) {
                        this.columnsNameArray.push(responseFields[responseField].name)
                        const tempCol = {
                            hide: this.getColumnVisibilityCondition(this.widgetModel.columns[datasetColumn].id, 'hide'),
                            colId: this.widgetModel.columns[datasetColumn].id,
                            headerName: this.widgetModel.columns[datasetColumn].alias,
                            columnName: this.widgetModel.columns[datasetColumn].columnName,
                            field: responseFields[responseField].name,
                            measure: this.widgetModel.columns[datasetColumn].fieldType,
                            resizable: true,
                            headerComponent: HeaderRenderer,
                            headerComponentParams: { colId: this.widgetModel.columns[datasetColumn].id, propWidget: this.widgetModel },
                            cellRenderer: CellRenderer,
                            cellRendererParams: {
                                colId: this.widgetModel.columns[datasetColumn].id,
                                propWidget: this.widgetModel,
                                multiSelectedCells: this.multiSelectedCells,
                                selectedColumnArray: this.selectedColumnArray,
                                multiSelectedLinkRows: this.multiSelectedLinkRows,
                                multiSelectedPreviewRows: this.multiSelectedPreviewRows,
                                multiSelectedCrossNavRows: this.multiSelectedCrossNavRows,
                                dashboardDrivers: dashboardDrivers,
                                dashboardVariables: dashboardVariables,
                                columnDataMap,
                                columnsWithConditionalStyles
                            }
                        } as any
                        if (tempCol.measure === 'MEASURE') tempCol.aggregationSelected = this.widgetModel.columns[datasetColumn].aggregation

                        //COLUMN WIDTH
                        const colWidth = this.getColumnWidth(tempCol.colId)
                        if (colWidth && colWidth != 0) {
                            tempCol.minWidth = colWidth
                            tempCol.maxWidth = colWidth
                        }

                        //ROWSPAN MANAGEMENT
                        // Uses AG Grid v33's virtualisation-aware Cell Spanning API (enableCellSpan + spanRows).
                        // spanRows: true spans contiguous leaf rows with equal values in this column, independently
                        // per column, and keeps the span rendered even when the group's first row is virtualised out.
                        if (this.widgetModel.settings.configuration.rows.rowSpan.enabled && (this.widgetModel.settings.configuration.rows.rowSpan.columns ?? []).includes(this.widgetModel.columns[datasetColumn].id)) {
                            // Summary rows are pinned and each carries its own label/value, so they must never merge.
                            tempCol.spanRows = (params) => !params.nodeA?.rowPinned && !params.nodeB?.rowPinned
                            // A spanned cell floats over several rows, so it inherits no row-level getRowStyle
                            // background (that lives on the row <div>). Paint the alternated-row colour on the tall
                            // .ag-cell itself, mirroring getRowStyle and keyed on the origin rowIndex so the whole
                            // merge is one solid tone.
                            //
                            // The colour must be rendered OPAQUE: alternated colours can be semi-transparent (e.g.
                            // rgba(0,89,179,0.26)), and a transparent merged cell lets the rows it floats over show
                            // through — producing an off colour and a visible seam where the underlying row colours
                            // meet. Compositing the colour over an opaque white base (a flat gradient layered on #fff)
                            // makes it opaque and matches a normal single-layer striped row, for any colour format.
                            tempCol.cellStyle = (params) => {
                                const alternatedRows = this.widgetModel.settings.style.rows?.alternatedRows
                                if (alternatedRows?.enabled && typeof params.node?.rowIndex === 'number') {
                                    let color: string | undefined
                                    if (alternatedRows.oddBackgroundColor && params.node.rowIndex % 2 === 0) color = alternatedRows.oddBackgroundColor
                                    else if (alternatedRows.evenBackgroundColor && params.node.rowIndex % 2 !== 0) color = alternatedRows.evenBackgroundColor
                                    if (color) return { background: `linear-gradient(${color}, ${color}), #ffffff` }
                                }
                                return null
                            }
                        }

                        // SUMMARY ROW  -----------------------------------------------------------------
                        const summaryRowsConfiguration = this.widgetModel.settings.configuration.summaryRows
                        if (summaryRowsConfiguration.enabled) {
                            tempCol.cellRendererSelector = (params) => {
                                if (params.node.rowPinned && summaryRowsConfiguration.enabled) {
                                    return {
                                        component: SummaryRowRenderer,
                                        params: {
                                            summaryRows: summaryRowsConfiguration.list.map((row) => {
                                                return row.label
                                            }),
                                            propWidget: this.widgetModel,
                                            hideSummary: this.getColumnVisibilityCondition(this.widgetModel.columns[datasetColumn].id, 'hideFromSummary')
                                        }
                                    }
                                } else {
                                    // rows that are not pinned don't use any cell renderer
                                    return undefined
                                }
                            }
                        }
                        // HEADERS CONFIGURATION  -----------------------------------------------------------------
                        const headersConfiguration = this.widgetModel.settings.configuration.headers
                        if (headersConfiguration.enabled && headersConfiguration.custom.enabled) {
                            headersConfiguration.custom.rules.forEach((rule) => {
                                rule.target.forEach((columnId) => {
                                    if (columnId === tempCol.colId) {
                                        switch (rule.action) {
                                            case 'hide':
                                                tempCol.headerName = ''
                                                break
                                            case 'setLabel':
                                                if (rule.compareType === 'parameter' && rule.parameter) {
                                                    const driver = dashboardDrivers.find((d: any) => d.name === rule.parameter)
                                                    tempCol.headerName = driver?.value || rule.value || ''
                                                } else if (rule.compareType === 'variable' && rule.variable) {
                                                    const variable = dashboardVariables.find((v: any) => v.name === rule.variable)
                                                    if (variable) {
                                                        if (rule.variableKey && variable.pivotedValues) {
                                                            tempCol.headerName = variable.pivotedValues[rule.variableKey] || rule.value || ''
                                                        } else {
                                                            tempCol.headerName = variable.value || rule.value || ''
                                                        }
                                                    }
                                                } else {
                                                    rule.value ? (tempCol.headerName = rule.value) : ''
                                                }
                                                break
                                        }
                                    }
                                })
                            })
                        }

                        // TOOLTIP CONFIGURATION  -----------------------------------------------------------------
                        const tooltipConfig = this.getColumnTooltipConfig(tempCol.colId)
                        if (tooltipConfig !== null) {
                            const tooltipVisType = this.widgetModel.settings.visualization.visualizationTypes.enabled ? this.getColumnVisualizationType(tempCol.colId) : null
                            tempCol.tooltipComponent = TooltipRenderer
                            tempCol.tooltipField = tempCol.field
                            tempCol.headerTooltip = tooltipConfig.header.enabled ? tooltipConfig.header.text : null
                            tempCol.tooltipComponentParams = { tooltipConfig: tooltipConfig, precision: tooltipVisType?.precision ?? 0 }
                        } else {
                            tempCol.headerTooltip = null
                        }

                        // PAGINATION CONFIGURATION  -----------------------------------------------------------------
                        const pagination = this.widgetModel.settings.pagination
                        if (pagination.enabled) {
                            this.showPaginator = true
                        } else this.showPaginator = false

                        // VISUALIZATION TYPE CONFIGURATION  -----------------------------------------------------------------
                        const visTypes = this.widgetModel.settings.visualization.visualizationTypes as ITableWidgetVisualizationTypes
                        if (visTypes.enabled) {
                            const colVisType = this.getColumnVisualizationType(tempCol.colId)
                            tempCol.pinned = colVisType.pinned
                            if (colVisType.type.toLowerCase() === 'multiline text') {
                                tempCol.autoHeight = true
                                tempCol.wrapText = responseFields[responseField].type === 'text'
                                tempCol.cellStyle = { 'white-space': 'normal', wordBreak: 'break-word' }
                            }
                        }

                        // CUSTOM MESSAGE CONFIGURATION  -----------------------------------------------------------------
                        const customMessageConfig = this.widgetModel.settings.configuration.customMessages
                        if (customMessageConfig) {
                            if (customMessageConfig.hideNoRowsMessage) this.gridApi?.hideOverlay()
                            if (customMessageConfig.noRowsMessage) this.overlayNoRowsTemplateTest = customMessageConfig.noRowsMessage
                        }

                        // COLUMN GROUPING -----------------------------------------------------------------
                        const group = this.getColumnGroup(this.widgetModel.columns[datasetColumn])
                        if (group) {
                            if (typeof columnGroups[group.id] != 'undefined') {
                                columns[columnGroups[group.id]].children.push(tempCol)
                            } else {
                                columnGroups[group.id] = columns.length
                                columns.push({
                                    colId: group.id,
                                    headerName: group.label,
                                    headerGroupComponent: HeaderGroupRenderer,
                                    headerGroupComponentParams: { colId: group.id, propWidget: this.widgetModel },
                                    children: [tempCol]
                                })
                            }
                        } else columns.push(tempCol)
                        break
                    }
                }
            }

            //ICON COLUMN STUFF --------------------------------------------------------------------------
            let createIconColumn = false
            const interactions = this.widgetModel.settings.interactions as IWidgetInteractions
            for (const interactionName in interactions) {
                const interaction = interactions[interactionName]
                if (interaction.enabled === true && interaction.type === 'icon') {
                    createIconColumn = true
                    break
                } else if (interaction.enabled === true && interaction.links?.length > 0) {
                    interaction.links.forEach((link) => {
                        if (link.type === 'icon') createIconColumn = true
                    })
                }
            }

            if (createIconColumn) {
                columns.push({
                    colId: 'iconColumn',
                    valueGetter: `node.rowIndex + 1`,
                    headerName: '',
                    pinned: 'right',
                    width: 100,
                    sortable: false,
                    filter: false,
                    headerComponent: HeaderRenderer,
                    headerComponentParams: { propWidget: this.widgetModel },
                    cellRenderer: CellRenderer,
                    cellRendererParams: {
                        colId: 'iconColumn',
                        propWidget: this.widgetModel
                    }
                })
            }

            return columns
        },
        getFormattedConditionalStyles(conditionalStyle: ITableWidgetConditionalStyles) {
            const formattedContidionalStyle = deepcopy(conditionalStyle)
            formattedContidionalStyle.conditions?.forEach((tempCondition: ITableWidgetConditionalStyle) => {
                if (tempCondition.condition?.formula) tempCondition.condition.formula = replaceVariablesPlaceholdersByVariableName(tempCondition.condition.formula, this.variables)
            })

            return formattedContidionalStyle
        },
        activateInteractionFromClickedIcon(cell: { type: string; index: string | null; icon: string; node: object }) {
            switch (cell.type) {
                case 'selection':
                    this.startSelectionInteraction(cell.node, this.widgetModel.settings.interactions.selection)
                    break
                case 'crossNavigation':
                    this.startCrossNavigation(cell.node)
                    break
                case 'link':
                    this.startLinkInteraction(cell.node, this.widgetModel.settings.interactions.link?.links[cell.index ?? 0])
                    break
                case 'preview':
                    this.startPreview(cell.node, this.widgetModel.settings.interactions.preview)
                    break
                case 'iframe':
                    this.startIframeInteraction(cell.node)
                    break
            }
        },
        getColumnGroup(col) {
            const modelGroups = this.widgetModel.settings.configuration.columnGroups.groups
            if (this.widgetModel.settings.configuration.columnGroups.enabled && modelGroups && modelGroups.length > 0) {
                for (const k in modelGroups) {
                    if (modelGroups[k].columns.includes(col.id)) {
                        return modelGroups[k]
                    }
                }
            } else return false
        },
        getColumnTooltipConfig(colId) {
            const tooltipConfig = this.widgetModel.settings.tooltips

            let columntooltipConfig = null as any
            tooltipConfig[0].enabled ? (columntooltipConfig = tooltipConfig[0]) : ''
            tooltipConfig.forEach((config) => {
                config.target.includes(colId) ? (columntooltipConfig = config) : ''
            })

            const dashboardDrivers = this.getDashboardDrivers(this.dashboardId)
            columntooltipConfig = replaceTooltipConfigurationVariablesAndParametersPlaceholders(columntooltipConfig, this.variables, dashboardDrivers)

            return columntooltipConfig
        },
        getRowStyle(params) {
            const rowStyles = this.widgetModel.settings.style.rows

            if (rowStyles.alternatedRows && rowStyles.alternatedRows.enabled) {
                if (rowStyles.alternatedRows.oddBackgroundColor && params.node.rowIndex % 2 === 0) {
                    return { background: rowStyles.alternatedRows.oddBackgroundColor }
                }
                if (rowStyles.alternatedRows.evenBackgroundColor && params.node.rowIndex % 2 != 0) {
                    return { background: rowStyles.alternatedRows.evenBackgroundColor }
                }
            }
        },
        getColumnVisibilityCondition(colId, propertyToReturn) {
            const visCond = this.widgetModel.settings.visualization.visibilityConditions
            let columnHidden = false as boolean

            if (visCond.enabled) {
                const colConditions = visCond.conditions.filter((condition) => condition.target.includes(colId))
                //We always take the 1st condition as a priority for the column and use that one.
                if (colConditions[0]) {
                    // saved dashboards can contain 'Always' (capitalized), created by the "Add condition" button
                    if (colConditions[0].condition.type?.toLowerCase() === 'always') {
                        columnHidden = colConditions[0][propertyToReturn]
                    } else {
                        const dashboardDrivers = this.getDashboardDrivers(this.dashboardId)
                        isConditionMet(colConditions[0].condition, colConditions[0].condition.value, this.variables, dashboardDrivers) ? (columnHidden = colConditions[0][propertyToReturn]) : ''
                    }
                }
            }

            return columnHidden
        },
        getColumnVisualizationType(colId) {
            const visTypes = this.widgetModel.settings.visualization.visualizationTypes as ITableWidgetVisualizationTypes

            const colVisType = visTypes.types.find((visType) => visType.target.includes(colId))
            if (colVisType) return colVisType
            else return visTypes.types[0]
        },
        columnHasIconVisualization(colId): boolean {
            const visTypes = this.widgetModel.settings.visualization.visualizationTypes as ITableWidgetVisualizationTypes
            if (!visTypes.enabled) return false
            const type = this.getColumnVisualizationType(colId)?.type?.toLowerCase()
            return type === 'icon' || type === 'text & icon'
        },
        getColumnWidth(colId) {
            const colStyles = this.widgetModel.settings.style.columns as ITableWidgetColumnStyles

            const colStyle = colStyles.styles.find((style) => style.target.includes(colId)) as ITableWidgetColumnStyle

            if (colStyle) return colStyle.properties.width
            else return colStyles.styles[0].properties.width
        },
        updateData(data) {
            if (this.widgetModel.settings.configuration.summaryRows.enabled) {
                const rowsNumber = this.widgetModel.settings.configuration.summaryRows.list.length
                this.gridApi?.setGridOption('rowData', data.slice(0, data.length - rowsNumber))
                this.gridApi?.setGridOption('pinnedBottomRowData', data.slice(-rowsNumber))
            } else {
                this.gridApi?.setGridOption('rowData', data)
                this.gridApi?.setGridOption('pinnedBottomRowData', [])
            }
        },
        onCellClicked(node: any) {
            // Being pinned is a layout choice only; indexColumn is the only column with no real interaction data.
            if (this.editorMode || node.colDef.colId === 'indexColumn') return
            // An icon-only cell can have an empty underlying value on purpose, so it must not be blocked here.
            if ((node.value === '' || node.value == undefined) && !this.columnHasIconVisualization(node.colDef.colId)) return

            this.executeInteractions(node)
            if (node.colDef.measure == 'MEASURE') return

            const params = { force: true }
            this.gridApi?.refreshCells(params)
        },
        executeInteractions(node: any) {
            const activeInteractions = getActiveInteractions(node, this.widgetModel.settings.interactions) as any[]

            const linkSettings = this.widgetModel.settings.interactions.link
            const hasEligibleLinksForMultiselect = linkSettings?.multiselection?.enabled && linkSettings.links.some((link) => link.parameters.length > 0 && link.parameters.some((param) => param.type === 'dynamic' && param.enabled))
            const hasLinkInteraction = activeInteractions.some((interaction) => interaction.interactionType === 'link')

            const previewSettings = this.widgetModel.settings.interactions.preview
            const hasPreviewMultiselect = previewSettings?.multiselection?.enabled && previewSettings.parameters?.some((param) => param.type === 'dynamic' && param.enabled)
            const hasPreviewInteraction = activeInteractions.some((interaction) => interaction.interactionType === 'preview')

            const crossNavSettings = this.widgetModel.settings.interactions.crossNavigation
            const hasCrossNavMultiselect = crossNavSettings?.multiselection?.enabled && crossNavSettings.parameters?.some((param) => param.type === 'dynamic' && param.enabled)
            const hasCrossNavInteraction = activeInteractions.some((interaction) => interaction.interactionType === 'crossNavigation')

            if (hasEligibleLinksForMultiselect && hasLinkInteraction) {
                const linkInteraction = activeInteractions.find((interaction) => interaction.interactionType === 'link')
                this.startLinkInteraction(node, linkInteraction)
                return
            }

            if (hasPreviewMultiselect && hasPreviewInteraction) {
                const previewInteraction = activeInteractions.find((interaction) => interaction.interactionType === 'preview')
                this.startPreview(node, previewInteraction)
                return
            }

            if (hasCrossNavMultiselect && hasCrossNavInteraction) {
                const crossNavInteraction = activeInteractions.find((interaction) => interaction.interactionType === 'crossNavigation')
                this.startCrossNavigation(node, crossNavInteraction)
                return
            }

            if (activeInteractions.length > 1) {
                this.createInteractionsMenuItems(node, activeInteractions)
                const interactionsMenuRef = this.$refs.interactionMenu as any
                interactionsMenuRef.toggle(node.event)
            } else if (activeInteractions.length === 1) {
                this.startInteraction(node, activeInteractions[0])
            }
        },
        createInteractionsMenuItems(node: any, activeInteractions: any[]) {
            this.interactionsMenuItems = []
            activeInteractions.forEach((activeInteraction: any) => {
                if (activeInteraction.interactionType === 'preview' && activeInteraction.directDownload) {
                    this.interactionsMenuItems.push({
                        node: node,
                        interaction: activeInteraction,
                        label: activeInteraction.interactionType,
                        items: DATASET_EXPORT_FORMATS.map((format: string) => ({ label: format, command: () => this.startPreview(node, activeInteraction, format) }))
                    })
                } else {
                    this.interactionsMenuItems.push({ node: node, interaction: activeInteraction, label: activeInteraction.interactionType, command: () => this.startInteraction(node, activeInteraction) })
                }
            })
        },
        startInteraction(node: any, activeInteraction: any) {
            switch (activeInteraction.interactionType) {
                case 'selection':
                    this.startSelectionInteraction(node, this.widgetModel.settings.interactions.selection)
                    break
                case 'crossNavigation':
                    this.startCrossNavigation(node, activeInteraction)
                    break
                case 'link':
                    this.startLinkInteraction(node, activeInteraction)
                    break
                case 'preview':
                    this.startPreview(node, this.widgetModel.settings.interactions.preview)
                    break
                case 'iframe':
                    this.startIframeInteraction(node)
                    break
            }
        },

        startSelectionInteraction(node: any, selectionSettings: any) {
            if (selectionSettings.multiselection?.enabled) this.handleMultiSelection(node, selectionSettings)
            else this.handleSingleSelection(node, selectionSettings)
        },

        handleMultiSelection(node: any, selectionSettings: any) {
            const { valueToToggle, columnToTrack } = this.getSelectionValues(node, selectionSettings)

            this.updateMultiSelectionState(valueToToggle, columnToTrack)
            this.refreshGridCells()
        },
        getSelectionValues(node: any, selectionSettings: any) {
            let valueToToggle = node.value
            let columnToTrack = node.colDef.field

            const targetColumn = this.determineTargetColumn(selectionSettings)

            if (targetColumn) {
                const columnData = this.getColumnValueById(targetColumn, node)
                if (columnData) {
                    valueToToggle = columnData.value
                    const columnIndex = this.getColumnIndexById(targetColumn)
                    columnToTrack = `column_${columnIndex + 1}`
                }
            }

            return { valueToToggle, columnToTrack }
        },
        updateMultiSelectionState(valueToToggle: any, columnToTrack: string) {
            if (!this.selectedColumn || this.selectedColumn !== columnToTrack) {
                this.multiSelectedCells.splice(0, this.multiSelectedCells.length)
                this.selectedColumn = columnToTrack
            }

            this.toggleMultiSelectedValue(valueToToggle)
            this.updateSelectedColumnArray(columnToTrack)
        },
        toggleMultiSelectedValue(value: any) {
            const existingIndex = this.multiSelectedCells.indexOf(value)
            if (existingIndex === -1) this.multiSelectedCells.push(value)
            else this.multiSelectedCells.splice(existingIndex, 1)

            if (this.multiSelectedCells.length === 0) this.selectedColumn = false
        },
        updateSelectedColumnArray(columnToTrack: string) {
            this.selectedColumnArray.pop()
            this.selectedColumnArray.push(columnToTrack)
        },

        handleSingleSelection(node: any, selectionSettings: any) {
            const { selectedValue, selectedColumnName } = this.getSingleSelectionValues(node, selectionSettings)
            updateStoreSelections(createNewTableSelection([selectedValue], selectedColumnName, this.widgetModel, this.datasets), this.activeSelections, this.dashboardId, this.setSelections, this.$http)
        },
        getSingleSelectionValues(node: any, selectionSettings: any) {
            let selectedValue = node.value
            let selectedColumnName = node.colDef.columnName

            const targetColumn = this.determineTargetColumn(selectionSettings)

            if (targetColumn) {
                const columnData = this.getColumnValueById(targetColumn, node)
                if (columnData) {
                    selectedValue = columnData.value
                    selectedColumnName = columnData.name
                }
            }

            return { selectedValue, selectedColumnName }
        },
        determineTargetColumn(selectionSettings: any): string | null {
            if (selectionSettings.type === 'icon') return selectionSettings.modalColumn || null
            return selectionSettings.modalColumn || null
        },

        refreshGridCells() {
            const params = { force: true }
            this.gridApi?.refreshCells(params)
        },
        getColumnIndexById(columnId: string | number): number {
            return this.widgetModel.columns.findIndex((column) => column.id == columnId)
        },
        getColumnValueById(columnId: string | number, node: any): { value: any; name: string } | null {
            const columnIndex = this.getColumnIndexById(columnId)
            if (columnIndex === -1) return null

            return { value: node.data[`column_${columnIndex + 1}`], name: this.widgetModel.columns[columnIndex].columnName }
        },

        startCrossNavigation(node: any, crossNavInteraction?: any) {
            const crossNavSettings = crossNavInteraction || this.widgetModel.settings.interactions.crossNavigation
            const hasMultiselection = crossNavSettings?.multiselection?.enabled && crossNavSettings.parameters?.some((param) => param.type === 'dynamic' && param.enabled)

            if (hasMultiselection) {
                const rowIndex = node.rowIndex ?? node.value - 1 // in case of icon interaction, rowIndex is not present
                if (!this.multiSelectedCrossNavRows) this.multiSelectedCrossNavRows = []

                const existingRowIndex = this.multiSelectedCrossNavRows.findIndex((row) => row.rowIndex === rowIndex)
                if (existingRowIndex === -1) this.multiSelectedCrossNavRows.push({ node, rowIndex })
                else this.multiSelectedCrossNavRows.splice(existingRowIndex, 1)

                this.refreshGridCells()
            } else {
                const formattedRow = formatRowDataForCrossNavigation(node, this.dataToShow)
                const formattedClickedValue = getFormattedClickedValueForCrossNavigation(node, this.dataToShow)
                executeTableWidgetCrossNavigation(formattedClickedValue, formattedRow, crossNavSettings, this.dashboardId)
            }
        },
        applyMultiCrossNav() {
            const crossNavSettings = this.widgetModel.settings.interactions.crossNavigation
            const formattedRows = this.multiSelectedCrossNavRows.map(({ node }) => formatRowDataForCrossNavigation(node, this.dataToShow))
            const mergedFormattedRow = this.mergeFormattedRowsForCrossNav(formattedRows, crossNavSettings)
            const formattedClickedValue = this.multiSelectedCrossNavRows.length > 0 ? getFormattedClickedValueForCrossNavigation(this.multiSelectedCrossNavRows[0].node, this.dataToShow) : { value: '', type: 'string' }

            executeTableWidgetCrossNavigation(formattedClickedValue, mergedFormattedRow, crossNavSettings, this.dashboardId)

            this.multiSelectedCrossNavRows.splice(0, this.multiSelectedCrossNavRows.length)
            this.refreshGridCells()
        },
        mergeFormattedRowsForCrossNav(formattedRows: any[], crossNavSettings: any) {
            if (!formattedRows || formattedRows.length === 0) return {}
            const mergedRow = { ...formattedRows[0] }

            if (crossNavSettings.parameters) {
                crossNavSettings.parameters.forEach((param: any) => {
                    if (param.type === 'dynamic' && param.enabled && param.column) {
                        const uniqueValues = new Set()

                        formattedRows.forEach((row) => {
                            if (row[param.column]?.value !== undefined && row[param.column]?.value !== null) uniqueValues.add(row[param.column].value)
                        })

                        const valuesArray = Array.from(uniqueValues)
                        if (valuesArray.length > 0) mergedRow[param.column] = { value: valuesArray, type: mergedRow[param.column]?.type || 'string' }
                    }
                })
            }

            return mergedRow
        },
        startPreviewOld(node: any, activeInteraction: any) {
            const formattedRow = formatRowDataForCrossNavigation(node, this.dataToShow)
            this.$emit('datasetInteractionPreview', { formattedRow: formattedRow, previewSettings: activeInteraction })
        },
        startPreview(node: any, activeInteraction: any, directDownloadFormat?: string) {
            const previewSettings = activeInteraction || this.widgetModel.settings.interactions.preview
            const hasMultiselection = previewSettings?.multiselection?.enabled && previewSettings.parameters?.some((param) => param.type === 'dynamic' && param.enabled)

            if (hasMultiselection) {
                const rowIndex = node.rowIndex ?? node.value - 1 //in case of icon interaction, rowIndex is not present, we use value instead
                if (!this.multiSelectedPreviewRows) this.multiSelectedPreviewRows = []

                const existingRowIndex = this.multiSelectedPreviewRows.findIndex((row) => row.rowIndex === rowIndex)
                if (existingRowIndex === -1) this.multiSelectedPreviewRows.push({ node, rowIndex })
                else this.multiSelectedPreviewRows.splice(existingRowIndex, 1)

                this.refreshGridCells()
            } else {
                const formattedRow = formatRowDataForCrossNavigation(node, this.dataToShow)
                this.$emit('datasetInteractionPreview', { formattedRow: formattedRow, previewSettings: activeInteraction, domEvent: node?.event, directDownloadFormat: directDownloadFormat })
            }
        },
        applyMultiPreview() {
            const previewSettings = this.widgetModel.settings.interactions.preview
            const formattedRows = this.multiSelectedPreviewRows.map(({ node }) => formatRowDataForCrossNavigation(node, this.dataToShow))
            const mergedFormattedRow = this.mergeFormattedRowsForPreview(formattedRows, previewSettings)

            this.$emit('datasetInteractionPreview', { formattedRow: mergedFormattedRow, previewSettings: previewSettings })

            this.multiSelectedPreviewRows.splice(0, this.multiSelectedPreviewRows.length)
            this.refreshGridCells()
        },
        mergeFormattedRowsForPreview(formattedRows: any[], previewSettings: any) {
            if (!formattedRows || formattedRows.length === 0) return {}
            const mergedRow = { ...formattedRows[0] }
            if (previewSettings.parameters) {
                previewSettings.parameters.forEach((param: any) => {
                    if (param.type === 'dynamic' && param.enabled && param.column) {
                        const uniqueValues = new Set()

                        formattedRows.forEach((row) => {
                            if (row[param.column]?.value !== undefined && row[param.column]?.value !== null) uniqueValues.add(row[param.column].value)
                        })

                        const valuesArray = Array.from(uniqueValues)
                        if (valuesArray.length > 0) mergedRow[param.column] = { value: valuesArray }
                    }
                })
            }

            return mergedRow
        },

        startLinkInteraction(node: any, activeInteraction: any) {
            if (!activeInteraction) return

            const linkSettings = this.widgetModel.settings.interactions.link
            const hasEligibleLinks = linkSettings.links.some((link) => link.parameters.length > 0 && link.parameters.some((param) => param.type === 'dynamic' && param.enabled))

            if (linkSettings.multiselection?.enabled && hasEligibleLinks) {
                const rowIndex = node.rowIndex ?? node.value - 1 //in case of icon interaction, rowIndex is not present, we use value instead
                if (!this.multiSelectedLinkRows) this.multiSelectedLinkRows = []

                const existingRowIndex = this.multiSelectedLinkRows.findIndex((row) => row.rowIndex === rowIndex)
                if (existingRowIndex === -1) this.multiSelectedLinkRows.push({ node, rowIndex })
                else this.multiSelectedLinkRows.splice(existingRowIndex, 1)

                this.refreshGridCells()
            } else {
                const formattedRow = formatRowDataForCrossNavigation(node, this.dataToShow)
                openNewLinkTableWidget(formattedRow, this.dashboardId, this.variables, activeInteraction)
            }
        },
        applyMultiLink() {
            const linkSettings = this.widgetModel.settings.interactions.link
            const allLinks = linkSettings.links

            if (allLinks.length === 1) this.executeMultiLinkInteraction(allLinks[0])
            else {
                this.createMultiLinkMenuItems(allLinks)
                const interactionsMenuRef = this.$refs.interactionMenu as any
                interactionsMenuRef.show(event)
            }
        },
        createMultiLinkMenuItems(eligibleLinks: any[]) {
            this.interactionsMenuItems = []
            eligibleLinks.forEach((link: any) => {
                this.interactionsMenuItems.push({ link: link, label: `${link.baseurl}`, command: () => this.executeMultiLinkInteraction(link) })
            })
        },
        executeMultiLinkInteraction(selectedLink: any) {
            const formattedRows = this.multiSelectedLinkRows.map(({ node }) => formatRowDataForCrossNavigation(node, this.dataToShow))

            this.multiSelectedLinkRows.splice(0, this.multiSelectedLinkRows.length)

            const params = { force: true }
            this.gridApi?.refreshCells(params)

            openNewLinkTableWidget(formattedRows, this.dashboardId, this.variables, selectedLink)
        },

        startIframeInteraction(node: any) {
            const formattedRow = formatRowDataForCrossNavigation(node, this.dataToShow)
            startTableWidgetIFrameInteractions(formattedRow, this.widgetModel.settings.interactions.iframe, this.dashboardId, this.variables, window)
        },
        applyMultiSelection() {
            const modalSelection = this.widgetModel.settings.interactions.selection

            let tempSelection = null as ISelection | null
            if (modalSelection.modalColumn) {
                const modalColumnIndex = this.widgetModel.columns.findIndex((column) => column.id == modalSelection.modalColumn)
                const modalColumnName = this.widgetModel.columns[modalColumnIndex].columnName
                tempSelection = createNewTableSelection(this.multiSelectedCells, modalColumnName, this.widgetModel, this.datasets)
            } else {
                const columnIndex = this.selectedColumn?.split('_')[1]
                if (columnIndex || columnIndex === 0) tempSelection = createNewTableSelection(this.multiSelectedCells, this.widgetModel.columns[columnIndex - 1].columnName, this.widgetModel, this.datasets)
            }
            if (tempSelection) {
                this.updateActiveSelectionsWithMultivalueSelection(tempSelection)
                updateStoreSelections(tempSelection, this.activeSelections, this.dashboardId, this.setSelections, this.$http)
                this.$emit('launchSelection')
            }

            this.removeSelectedValues()
            this.selectedColumn = ''
        },

        updateActiveSelectionsWithMultivalueSelection(tempSelection: ISelection) {
            const index = this.activeSelections.findIndex((activeSelection: ISelection) => activeSelection.datasetId === tempSelection.datasetId && activeSelection.columnName === tempSelection.columnName)
            if (index !== -1) {
                this.activeSelections[index] = tempSelection
            } else {
                this.activeSelections.push(tempSelection)
            }
        },
        mapRow(rowData) {
            const keyMap = {}
            for (const r in rowData) {
                for (const f in this.tableData?.metaData?.fields) {
                    if (this.tableData?.metaData?.fields[f].dataIndex == r) keyMap[this.tableData?.metaData?.fields[f].header] = rowData[r]
                }
            }
            return keyMap
        },
        onSelectionsDeleted(selections: any) {
            const index = selections.findIndex((selection: ISelection) => selection.datasetId === this.widgetModel.dataset && selection.columnName === this.widgetModel.columns[0]?.columnName)
            if (index !== -1) this.removeSelectedValues()
        },
        removeSelectedValues() {
            this.multiSelectedCells = []
        },
        sortingChanged(updatedSorting) {
            this.widgetModel.settings.sortingColumn = updatedSorting.colId
            this.widgetModel.settings.sortingOrder = updatedSorting.order
            this.$emit('sortingChanged')
        },
        updatePagination() {
            const pagination = this.propWidget.settings.pagination
            if (pagination.enabled) {
                this.widgetModel.settings.pagination.properties.totalItems = this.dataToShow?.results
            }
        },
        toggleTruncatedDialog(cellContent) {
            this.truncateDialogCellContent = cellContent
            this.truncateDialogVisible = true
        }
    }
})
</script>
<style lang="scss">
/* Spanned-cell background is painted on the tall .ag-cell via the column's cellStyle callback
   (see ROWSPAN MANAGEMENT), because a merged cell has no backing row to pick up getRowStyle and
   the CellRenderer's inner <span> only covers ~one row's height. */
.ag-cell {
    .barContainer {
        width: 100%;
        height: 100%;
        display: inline-flex;
        .innerBar {
            height: 100%;
            margin: 1px;
        }
    }
}
.multiselect-overlay {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    font-size: 0.8rem;
    background-color: #f1f5f9;
    min-height: 25px;
    max-height: 25px;
    border-top: 1px solid #3b678c;
    border-bottom: 1px solid #3b678c;
    text-align: center;
    width: 100%;
    z-index: 9999;
}
</style>
