<template>
    <div v-if="previewModel" class="p-grid p-p-4">
        <div v-if="['table'].includes(widgetModel.type)" class="p-col-12 p-grid">
            <div v-if="previewModel.multiselection" class="p-col-12 p-md-4 p-pt-4 p-pr-4">
                <InputSwitch v-model="previewModel.multiselection.enabled" :disabled="previewDisabled" @click="toggleMultiselect"></InputSwitch>
                <label class="kn-material-input-label p-m-3">{{ $t('dashboard.widgetEditor.interactions.enableMultiselection') }}</label>
            </div>
            <div v-if="previewModel.multiselection" class="p-col-12 p-md-4 style-toolbar-container p-pt-3 p-pr-5">
                <WidgetEditorStyleToolbar
                    :options="descriptor.styleToolbarSelectionOptions"
                    :prop-model="{
                        color: previewModel.multiselection.properties.color,
                        'background-color': previewModel.multiselection.properties['background-color']
                    }"
                    :disabled="!previewModel.multiselection.enabled"
                    @change="onStyleToolbarChange($event)"
                ></WidgetEditorStyleToolbar>
            </div>
        </div>
        <div v-if="['table', 'discovery'].includes(widgetModel.type)" class="p-grid p-col-12 p-pt-4 p-ai-center">
            <div v-if="widgetModel.type !== 'chart' && widgetModel.type !== 'customchart'" class="p-col-6 p-sm-12 p-md-6 p-d-flex p-flex-column kn-flex p-px-2">
                <label class="kn-material-input-label"> {{ $t('common.type') }}</label>
                <Dropdown v-model="previewModel.type" class="kn-material-input" :options="descriptor.interactionTypes" option-value="value" :disabled="previewDisabled" @change="onInteractionTypeChanged">
                    <template #value="slotProps">
                        <div>
                            <span>{{ getTranslatedLabel(slotProps.value, descriptor.interactionTypes, $t) }}</span>
                        </div>
                    </template>
                    <template #option="slotProps">
                        <div>
                            <span>{{ $t(slotProps.option.label) }}</span>
                        </div>
                    </template>
                </Dropdown>
            </div>
        </div>
        <div class="p-grid p-col-12">
            <div class="p-sm-12 p-md-6 p-px-2">
                <div class="p-d-flex p-flex-column kn-flex p-mx-2">
                    <label class="kn-material-input-label"> {{ $t('common.dataset') }}</label>
                    <Dropdown v-model="previewModel.dataset" class="kn-material-input" :options="selectedDatasets" option-label="name" option-value="id.dsId" :disabled="previewDisabled" @change="onDatasetChanged"> </Dropdown>
                </div>
            </div>
            <div v-if="previewModel.type === 'singleColumn'" class="p-sm-11 p-md-5">
                <div class="p-d-flex p-flex-column kn-flex p-mx-2">
                    <label class="kn-material-input-label"> {{ $t('common.column') }}</label>
                    <!-- <Dropdown v-model="previewModel.column" class="kn-material-input" :options="getSelectionDatasetColumnOptions()" :disabled="previewDisabled"> </Dropdown> -->
                    <Dropdown v-model="previewModel.column" class="kn-material-input" :options="widgetModel.columns" option-label="alias" option-value="columnName" :disabled="previewDisabled"> </Dropdown>
                </div>
            </div>
            <div v-else-if="previewModel.type === 'icon'" class="p-sm-11 p-md-5 p-p-4">
                <WidgetEditorStyleToolbar :options="[{ type: 'icon' }]" :prop-model="{ icon: previewModel.icon }" :disabled="previewDisabled" @change="onStyleToolbarChange($event)"> </WidgetEditorStyleToolbar>
            </div>
            <div class="p-sm-1 p-md-1">
                <label class="kn-material-input-label"> {{ $t('dashboard.widgetEditor.interactions.directDownload') }}</label>
                <Checkbox v-model="previewModel.directDownload" :binary="true" :disabled="previewDisabled" />
            </div>
        </div>
        <div class="p-col-12 p-px-2">
            <label class="kn-material-input-label">{{ $t('dashboard.generalSettings.menuWidgets.exportFileName') }}</label>
            <InputText v-model="previewModel.exportFileName" class="kn-material-input p-d-block p-w-full" :disabled="previewDisabled" />
            <small class="p-d-block">{{ $t('dashboard.widgetEditor.interactions.previewExportFileNameHint', { driver: '$P{driver}', variable: '$V{variable}' }) }}</small>
            <div v-if="availableExportPlaceholders.length" class="p-mt-2">
                <Button v-for="option in availableExportPlaceholders" :key="option.placeholder" :label="option.placeholder" :title="option.label" class="p-button-outlined p-button-sm p-mr-2 p-mb-2" :disabled="previewDisabled" @click="appendExportPlaceholder(option.placeholder)" />
            </div>
        </div>
        <div v-if="previewModel.parameters.length > 0" class="p-col-12 p-p-2">
            <small class="p-d-block p-mb-2">{{ $t('dashboard.widgetEditor.interactions.previewParametersHint') }}</small>
            <TableWidgetPreviewParameterList class="kn-flex p-mr-2" :widget-model="widgetModel" :prop-parameters="previewModel.parameters" :selected-datasets-columns-map="selectedDatasetColumnNameMap" :dashboard-id="dashboardId" :disabled="previewDisabled" @change="onParametersChanged"></TableWidgetPreviewParameterList>
        </div>
    </div>
</template>

<script lang="ts">
import { defineComponent, PropType } from 'vue'
import { IWidget, IWidgetInteractionParameter, IDataset, IDatasetParameter, IWidgetStyleToolbarModel, IWidgetPreview, IWidgetInteractions } from '@/modules/documentExecution/dashboard/Dashboard'
import { getTranslatedLabel } from '@/helpers/commons/dropdownHelper'
import { emitter } from '../../../../../../DashboardHelpers'
import descriptor from '../WidgetInteractionsDescriptor.json'
import dashboardStore from '../../../../../../Dashboard.store'
import Checkbox from 'primevue/checkbox'
import Dropdown from 'primevue/dropdown'
import TableWidgetPreviewParameterList from './WidgetPreviewParameterList.vue'
import WidgetEditorStyleToolbar from '../../styleToolbar/WidgetEditorStyleToolbar.vue'
import InputSwitch from 'primevue/inputswitch'
import InputText from 'primevue/inputtext'
import { getDashboardParameterPlaceholderOptions, getDashboardVariablePlaceholderOptions } from '../../../../../../helpers/DashboardPlaceholderHelper'

export default defineComponent({
    name: 'table-widget-preview',
    components: {
        Checkbox,
        Dropdown,
        TableWidgetPreviewParameterList,
        WidgetEditorStyleToolbar,
        InputText,
        InputSwitch
    },
    props: {
        widgetModel: { type: Object as PropType<IWidget>, required: true },
        datasets: { type: Array as PropType<IDataset[]> },
        selectedDatasets: { type: Array as PropType<IDataset[]> },
        dashboardId: { type: String, required: true }
    },
    setup() {
        const store = dashboardStore()
        return { store }
    },
    data() {
        return {
            descriptor,
            widget: null as IWidget | null,
            previewModel: null as IWidgetPreview | null,
            dashboardModel: null as any,
            dashboardDatasets: [] as any[],
            selectedDatasetColumnIdMap: {},
            selectedDatasetColumnNameMap: {},
            getTranslatedLabel
        }
    },
    computed: {
        previewDisabled() {
            return !this.previewModel || !this.previewModel.enabled
        },
        widgetType() {
            return this.widgetModel?.type
        },
        availableExportPlaceholders() {
            return [...getDashboardParameterPlaceholderOptions(this.dashboardModel?.drivers ?? []), ...getDashboardVariablePlaceholderOptions(this.dashboardModel?.configuration?.variables ?? [])]
        }
    },
    watch: {
        previewDisabled() {
            this.onPreviewEnabledChange()
        }
    },
    created() {
        this.setEventListeners()
        this.loadWidgetModel()
        this.loadDashboardModel()
        this.loadPreviewModel()
        this.loadSelectedDatasetColumnNames()
    },
    unmounted() {
        this.removeEventListeners()
    },
    methods: {
        setEventListeners() {
            emitter.on('columnRemovedFromPreview', this.onColumnRemovedFromPreview)
        },
        removeEventListeners() {
            emitter.off('columnRemovedFromPreview', this.onColumnRemovedFromPreview)
        },
        onColumnRemovedFromPreview() {
            this.onColumnRemoved()
        },
        loadWidgetModel() {
            this.widget = this.widgetModel
        },
        loadPreviewModel() {
            if (this.widgetModel?.settings?.interactions?.preview) this.previewModel = this.widgetModel.settings.interactions.preview
        },
        appendExportPlaceholder(placeholder: string) {
            if (!this.previewModel) return
            const currentValue = this.previewModel.exportFileName ?? ''
            const separator = currentValue && !/\s$/.test(currentValue) ? ' ' : ''
            this.previewModel.exportFileName = `${currentValue}${separator}${placeholder}`
        },
        loadDashboardModel() {
            this.dashboardModel = this.store.getDashboard(this.dashboardId)
            this.loadDatasetsFromModel()
        },
        loadDatasetsFromModel() {
            this.dashboardDatasets = this.dashboardModel?.configuration.datasets
        },
        onColumnRemoved() {
            this.loadPreviewModel()
        },
        loadSelectedDatasetColumnNames() {
            if (!this.selectedDatasets || this.selectedDatasets.length === 0) return
            this.selectedDatasets.forEach((dataset: IDataset) => this.loadCrossSelectedDatasetColumnName(dataset))
        },
        loadCrossSelectedDatasetColumnName(dataset: IDataset) {
            this.selectedDatasetColumnNameMap[dataset.name] = []
            this.selectedDatasetColumnIdMap[dataset.id.dsId] = []
            for (let i = 0; i < dataset.metadata.fieldsMeta.length; i++) {
                this.selectedDatasetColumnIdMap[dataset.id.dsId].push(dataset.metadata.fieldsMeta[i].name)
                this.selectedDatasetColumnNameMap[dataset.name].push(dataset.metadata.fieldsMeta[i].name)
            }
        },
        onInteractionTypeChanged() {
            if (!this.previewModel) return
            switch (this.previewModel.type) {
                case 'allRow':
                    delete this.previewModel.column
                    delete this.previewModel.icon
                    break
                case 'singleColumn':
                    delete this.previewModel.icon
                    break
                case 'icon':
                    delete this.previewModel.column
            }
        },
        onParametersChanged(parameters: IWidgetInteractionParameter[]) {
            if (this.previewModel) this.previewModel.parameters = parameters
        },
        onStyleToolbarChange(model: IWidgetStyleToolbarModel) {
            if (this.previewModel) this.previewModel.icon = model.icon
            if (this.previewModel && this.previewModel.multiselection) {
                if (model.color !== undefined) this.previewModel.multiselection.properties.color = model.color
                if (model['background-color'] !== undefined) this.previewModel.multiselection.properties['background-color'] = model['background-color']
            }
        },
        getSelectionDatasetColumnOptions() {
            if (!this.previewModel) return []
            return this.previewModel?.dataset && this.selectedDatasetColumnIdMap ? this.selectedDatasetColumnIdMap[this.previewModel.dataset] : []
        },
        onDatasetChanged() {
            if (!this.previewModel) return
            this.previewModel.column = ''
            this.previewModel.parameters = []
            this.previewModel.datasetLabel = this.selectedDatasets?.find((dataset: IDataset) => dataset.id.dsId === this.previewModel?.dataset)?.label
            const index = this.dashboardDatasets.findIndex((dataset: any) => dataset.id === this.previewModel?.dataset)
            if (index !== -1)
                this.previewModel.parameters = this.dashboardDatasets[index].parameters.map((tempParameter: IDatasetParameter) => {
                    return {
                        enabled: true,
                        name: tempParameter.name,
                        type: '',
                        value: ''
                    }
                })
        },
        onPreviewEnabledChange() {
            if (this.widget && this.previewModel?.enabled && this.widgetType !== 'table') {
                if (this.widget.settings.interactions.selection) this.widget.settings.interactions.selection.enabled = false
                if (this.widget.settings.interactions.link) this.widget.settings.interactions.link.enabled = false
                if (this.widget.settings.interactions.crossNavigation) this.widget.settings.interactions.crossNavigation.enabled = false
                if (this.widget.settings.interactions.iframe) this.widget.settings.interactions.iframe.enabled = false
            }
        },
        toggleMultiselect() {
            const interactions = this.widgetModel?.settings?.interactions as IWidgetInteractions
            if (interactions) {
                Object.entries(interactions).forEach(([key, interaction]) => {
                    if (key !== 'preview' && interaction?.enabled) interaction.enabled = false
                })
            }
        }
    }
})
</script>
