<template>
    <div class="q-px-md q-pb-sm">
        <div class="text-caption q-mb-md">{{ $t('treemapBreadcrumbs.hint', { variable: '$V{variable}', parameter: '$P{parameterUrlName}', node: '{name}', column: '{column}' }) }}</div>
        <q-input v-model="model.rootLabel" :label="$t('treemapBreadcrumbs.rootLabel')" class="q-mb-sm" outlined dense @change="modelChanged" />
        <q-input v-model="model.labelTemplate" :label="$t('treemapBreadcrumbs.labelTemplate')" placeholder="{name}" class="q-mb-md" outlined dense @change="modelChanged" />
        <div v-if="model.levelLabels.length" class="text-subtitle2 q-mb-sm">{{ $t('treemapBreadcrumbs.levels') }}</div>
        <q-input
            v-for="level in model.levelLabels"
            :key="level.columnName"
            v-model="level.label"
            :label="getColumnLabel(level.columnName)"
            :placeholder="model.labelTemplate || '{name}'"
            class="q-mb-sm"
            outlined
            dense
            @change="modelChanged"
        />
    </div>
</template>

<script lang="ts">
import { defineComponent, PropType } from 'vue'
import { IWidget, IWidgetColumn } from '@/modules/documentExecution/dashboard/Dashboard'
import { IHighchartsBreadcrumbSettings } from '@/modules/documentExecution/dashboard/interfaces/highcharts/DashboardHighchartsWidget'
import { emitter } from '@/modules/documentExecution/dashboard/DashboardHelpers'
import deepcopy from 'deepcopy'

export default defineComponent({
    name: 'highcharts-breadcrumb-settings',
    props: { widgetModel: { type: Object as PropType<IWidget>, required: true } },
    data() {
        return { model: { rootLabel: '', labelTemplate: '', levelLabels: [] } as IHighchartsBreadcrumbSettings }
    },
    watch: {
        widgetModel() {
            this.loadModel()
        },
        'widgetModel.columns': {
            handler() {
                this.loadModel()
            },
            deep: true
        }
    },
    created() {
        this.loadModel()
    },
    methods: {
        loadModel() {
            const settings = this.widgetModel.settings.configuration?.breadcrumbs as IHighchartsBreadcrumbSettings | undefined
            const columns = this.widgetModel.columns.filter((column: IWidgetColumn) => column.fieldType === 'ATTRIBUTE').slice(0, -1)
            this.model = {
                rootLabel: settings?.rootLabel ?? '',
                labelTemplate: settings?.labelTemplate ?? '',
                levelLabels: columns.map((column: IWidgetColumn) => ({
                    columnName: column.columnName,
                    label: settings?.levelLabels?.find((level) => level.columnName === column.columnName)?.label ?? ''
                }))
            }
        },
        getColumnLabel(columnName: string) {
            const column = this.widgetModel.columns.find((column: IWidgetColumn) => column.columnName === columnName)
            return column?.alias || columnName
        },
        modelChanged() {
            this.widgetModel.settings.configuration.breadcrumbs = deepcopy(this.model)
            emitter.emit('refreshChart', { id: this.widgetModel.id, breadcrumbsOnly: true })
        }
    }
})
</script>
