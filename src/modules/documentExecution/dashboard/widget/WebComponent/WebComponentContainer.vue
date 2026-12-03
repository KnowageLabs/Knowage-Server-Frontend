<template>
    <widget-web-component id="webComponent" ref="webComponent" class="kn-flex"></widget-web-component>
</template>

<script lang="ts">
import { defineComponent, PropType } from 'vue'
import { IDashboardDriver, IDataset, ISelection, IVariable } from '../../Dashboard'
import './component/WidgetWebComponent'
import { mapActions, mapState } from 'pinia'
import store from '../../Dashboard.store'
import appStore from '../../../../../App.store'
import { IWidget } from '../../Dashboard'
import { parseHtml, parseText } from '../WidgetEditor/helpers/htmlParser/ParserHelper'
import { executeHTMLandTextWidgetCrossNavigation, updateStoreSelections } from '../interactionsHelpers/InteractionHelper'
import { startHTMLAndCustomChartIFrameInteractions } from '../interactionsHelpers/IFrameInteractionHelper'
import { composeCssWithHoistedImports } from '../../helpers/common/DashboardCssHelper'

export default defineComponent({
    name: 'widget-component-container',
    props: {
        propWidget: { type: Object as PropType<IWidget>, required: true },
        widgetData: { type: Object as any, required: true },
        dashboardId: { type: String, required: true },
        propActiveSelections: { type: Array as PropType<ISelection[]>, required: true },
        variables: { type: Array as PropType<IVariable[]>, required: true },
        editorMode: { type: Boolean }
    },
    emits: ['interaction', 'pageChanged', 'launchSelection', 'sortingChanged', 'datasetInteractionPreview'],
    data() {
        return {
            dataToShow: {} as any,
            activeSelections: [] as ISelection[],
            htmlContent: '' as string,
            webComponentCss: '' as string,
            webComponentRef: null as any
        }
    },
    watch: {
        locale() {
            this.loadHTML()
        },
        widgetData() {
            this.loadDataToShow()
        },
        propActiveSelections() {
            this.loadActiveSelections()
        },
        variables() {
            this.loadDataToShow()
        },
        drivers: {
            handler() {
                this.loadHTML()
            },
            deep: true
        },
        // Without this, content saved in the widget editor stays stale until something else happens to
        // change widgetData/variables too, e.g. a full dashboard reload.
        propWidget: {
            handler() {
                this.loadHTML()
            },
            deep: true
        }
    },
    mounted() {
        this.webComponentRef = this.$refs.webComponent as any
        this.loadActiveSelections()
        this.loadDataToShow()
    },
    computed: {
        ...mapState(store, ['dashboards']),
        ...mapState(appStore, ['locale']),
        drivers(): IDashboardDriver[] {
            return this.getDashboardDrivers(this.dashboardId) ?? []
        }
    },
    methods: {
        ...mapActions(store, ['getInternationalization', 'setSelections', 'getAllDatasets', 'getDashboardDrivers']),
        ...mapActions(appStore, ['setError']),
        async loadDataToShow() {
            this.dataToShow = this.widgetData
            await this.loadHTML()
        },
        loadActiveSelections() {
            this.activeSelections = this.propActiveSelections
        },
        async loadHTML() {
            if (this.propWidget.type !== 'html' && this.propWidget.type !== 'text') return
            let temp = {} as any
            if (this.propWidget.type === 'html') {
                temp = parseHtml(this.propWidget, this.drivers, this.variables, this.activeSelections, this.getInternationalization(), this.dataToShow)
                this.htmlContent = temp.html
                const dashboardCss = this.dashboards[this.dashboardId]?.configuration?.cssToRender ?? ''
                this.webComponentCss = composeCssWithHoistedImports(dashboardCss, temp.css ?? '')
            } else {
                this.htmlContent = parseText(this.propWidget, this.drivers, this.variables, this.activeSelections, this.getInternationalization(), this.dataToShow)
                this.webComponentCss = ''
            }

            if (!this.webComponentRef) return
            this.webComponentRef.widgetType = this.propWidget.type
            this.webComponentRef.htmlContent = this.propWidget.type === 'text' ? '<div style="position: absolute;height: 100%;width: 100%;">' + this.htmlContent + '</div>' : this.htmlContent
            this.webComponentRef.webComponentCss = this.webComponentCss
            this.webComponentRef.addEventListener('selectEvent', this.onSelect)
            this.webComponentRef.addEventListener('previewEvent', this.onPreview)
            this.webComponentRef.addEventListener('crossNavEvent', this.onCrossNavigation)
            this.webComponentRef.addEventListener('iframeInteractionEvent', this.onIframeInteraction)
        },
        onSelect(event: any) {
            if (this.editorMode || !event.detail) return
            const rawValue = event.detail.selectionValue
            const selectionColumnName = event.detail.selectionColumn
            let parsedValue: (string | number)[]
            try {
                const parsed = JSON.parse(rawValue)
                parsedValue = Array.isArray(parsed) ? parsed : [rawValue]
            } catch {
                try {
                    // Handle JS array notation with single quotes: ['val1','val2']
                    const jsonCompatible = rawValue?.replace(/'/g, '"')
                    const parsed = JSON.parse(jsonCompatible)
                    parsedValue = Array.isArray(parsed) ? parsed : [rawValue]
                } catch {
                    parsedValue = [rawValue]
                }
            }
            updateStoreSelections(this.createNewSelection(parsedValue, selectionColumnName), this.activeSelections, this.dashboardId, this.setSelections, this.$http)
        },
        getDatasetLabel(datasetId: number) {
            const datasets = this.getAllDatasets()
            const index = datasets.findIndex((dataset: IDataset) => dataset.id.dsId == datasetId)
            return index !== -1 ? datasets[index].label : ''
        },
        createNewSelection(value: (string | number)[], columnName: string) {
            return { datasetId: this.propWidget.dataset as number, datasetLabel: this.getDatasetLabel(this.propWidget.dataset as number), columnName: columnName, value: value, aggregated: false, timestamp: new Date().getTime() }
        },
        onPreview(event: any) {
            if (this.editorMode || !event.detail) return
            const previewConfiguration = this.propWidget.settings.interactions.preview
            if (!previewConfiguration?.enabled) return
            const datasetLabel = event.detail.datasetLabel
            const domEvent = { pageX: event.detail.pageX, pageY: event.detail.pageY, stopPropagation: () => {}, preventDefault: () => {} }
            this.$emit('datasetInteractionPreview', { datasetLabel: datasetLabel, previewSettings: previewConfiguration, domEvent: domEvent })
        },
        onCrossNavigation(event: any) {
            if (this.editorMode || !event.detail || !this.propWidget) return
            const crossNavigationConfiguration = this.propWidget.settings.interactions.crossNavigation
            if (!crossNavigationConfiguration?.enabled) return
            const crossValue = event.detail.crossValue
            executeHTMLandTextWidgetCrossNavigation(crossValue, crossNavigationConfiguration, this.dashboardId)
        },
        onIframeInteraction(event: any) {
            if (this.editorMode || !event.detail || !this.propWidget) return
            const iframeInteractionSettings = this.propWidget.settings.interactions.iframe
            if (!iframeInteractionSettings?.enabled) return
            const iframeMessageValue = event.detail.iframeMessage
            startHTMLAndCustomChartIFrameInteractions(iframeMessageValue, iframeInteractionSettings, this.dashboardId, this.variables, window)
        }
    }
})
</script>
<style lang="scss" scoped>
.widget-container {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background-color: #fff;
    flex: 1;
    .widget-container-renderer {
        flex: 1;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
}
</style>
