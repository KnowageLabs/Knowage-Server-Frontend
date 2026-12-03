<template>
    <q-dialog :model-value="true" :persistent="saving" style="z-index: 9100" @update:model-value="!$event && emit('close')">
        <q-card class="kn-chat-dataset-dialog">
            <q-card-section class="row items-center">
                <span class="text-h6">{{ $t('ai.dataset.saveAs') }}</span>
                <q-space />
                <q-btn flat round dense icon="close" :disable="saving" :aria-label="$t('common.close')" @click="emit('close')" />
            </q-card-section>
            <q-linear-progress v-if="loading" indeterminate />
            <q-form class="q-pa-md q-gutter-md" @submit="save">
                <q-banner v-if="error" class="bg-red-1 text-negative" role="alert">
                    {{ error }}
                    <template v-if="!scopes.length" #action>
                        <q-btn flat :label="$t('common.retry')" :disable="loading" @click="loadOptions" />
                    </template>
                </q-banner>
                <q-banner v-if="!dataSourceLabel" class="bg-red-1 text-negative" role="alert">{{ $t('ai.dataset.missingDataSource') }}</q-banner>
                <q-input :model-value="query" type="textarea" filled readonly autogrow :label="$t('ai.sidePanel.sql')" />
                <q-input :model-value="dataSourceLabel" filled readonly :label="$t('managers.businessModelManager.dataSource')" data-test="dataset-datasource" />
                <q-input v-model="form.label" filled :label="$t('common.label') + ' *'" maxlength="50" :rules="textRules(50, true)" lazy-rules :disable="loading || saving" data-test="dataset-label" />
                <q-input v-model="form.name" filled :label="$t('common.name') + ' *'" maxlength="50" :rules="textRules(50, true)" lazy-rules :disable="loading || saving" data-test="dataset-name" />
                <q-input v-model="form.description" filled type="textarea" rows="2" :label="$t('common.description')" maxlength="160" :rules="textRules(160)" lazy-rules :disable="loading || saving" />
                <q-select v-model="form.scopeCd" filled :options="scopes" option-label="VALUE_CD" option-value="VALUE_CD" emit-value map-options :label="$t('managers.datasetManagement.scope') + ' *'" popup-content-class="kn-chatbot-popup" :disable="loading || saving" data-test="dataset-scope" />
                <q-select v-model="form.catTypeVn" filled :options="categories" option-label="VALUE_CD" option-value="VALUE_CD" emit-value map-options clearable :label="$t('common.category') + (categoryRequired ? ' *' : '')" popup-content-class="kn-chatbot-popup" :disable="loading || saving" data-test="dataset-category" />
                <div class="row justify-end q-gutter-sm">
                    <q-btn flat :label="$t('common.cancel')" :disable="saving" @click="emit('close')" />
                    <q-btn type="submit" color="primary" unelevated :label="$t('common.save')" :disable="!canSave" :loading="saving" data-test="save-dataset" />
                </div>
            </q-form>
        </q-card>
    </q-dialog>
</template>

<script setup lang="ts">
import { useChatDatasetSave } from './useChatDatasetSave'

const props = withDefaults(defineProps<{ query: string; dataSourceLabel?: string }>(), { dataSourceLabel: '' })
const emit = defineEmits<{ (e: 'close'): void }>()
const { form, scopes, categories, categoryRequired, loading, saving, error, canSave, textRules, loadOptions, save } = useChatDatasetSave(props.query, props.dataSourceLabel, () => emit('close'))
</script>

<style scoped>
.kn-chat-dataset-dialog {
    width: 640px;
    max-width: 95vw;
}
</style>
