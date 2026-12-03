<template>
    <q-dialog :model-value="true" :persistent="saving" style="z-index: 9100" @update:model-value="!$event && emit('close')">
        <q-card class="kn-chat-dataset-dialog column no-wrap">
            <q-toolbar class="kn-toolbar kn-toolbar--primary">
                <q-toolbar-title>{{ $t('ai.dataset.saveAs') }}</q-toolbar-title>
                <q-btn flat round dense icon="close" :disable="saving" :aria-label="$t('common.close')" @click="emit('close')" />
            </q-toolbar>
            <q-linear-progress v-if="loading" indeterminate />
            <q-form class="kn-chat-dataset-dialog__form column no-wrap" @submit="save">
                <q-card-section class="scroll">
                    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md" role="alert">
                        <template #avatar><q-icon name="error_outline" /></template>
                        {{ error }}
                        <template v-if="!scopes.length" #action>
                            <q-btn flat :label="$t('common.retry')" :disable="loading" @click="loadOptions" />
                        </template>
                    </q-banner>
                    <q-banner v-if="!dataSourceLabel" rounded class="bg-red-1 text-negative q-mb-md" role="alert">{{ $t('ai.dataset.missingDataSource') }}</q-banner>

                    <div class="row q-col-gutter-sm">
                        <div class="col-12 col-sm-6">
                            <q-input v-model="form.label" outlined dense hide-bottom-space :label="$t('common.label') + ' *'" maxlength="50" :rules="textRules(50, true)" lazy-rules :disable="loading || saving" data-test="dataset-label" />
                        </div>
                        <div class="col-12 col-sm-6">
                            <q-input v-model="form.name" outlined dense hide-bottom-space :label="$t('common.name') + ' *'" maxlength="50" :rules="textRules(50, true)" lazy-rules :disable="loading || saving" data-test="dataset-name" />
                        </div>
                        <div class="col-12">
                            <q-input v-model="form.description" outlined dense hide-bottom-space type="textarea" rows="2" :label="$t('common.description')" maxlength="160" :rules="textRules(160)" lazy-rules :disable="loading || saving" />
                        </div>
                        <div class="col-12 col-sm-6">
                            <q-select v-model="form.scopeCd" outlined dense :options="scopes" option-label="VALUE_CD" option-value="VALUE_CD" emit-value map-options :label="$t('managers.datasetManagement.scope') + ' *'" popup-content-class="kn-chatbot-popup" :disable="loading || saving" data-test="dataset-scope" />
                        </div>
                        <div class="col-12 col-sm-6">
                            <q-select v-model="form.catTypeVn" outlined dense :options="categories" option-label="VALUE_CD" option-value="VALUE_CD" emit-value map-options clearable :label="$t('common.category') + (categoryRequired ? ' *' : '')" popup-content-class="kn-chatbot-popup" :disable="loading || saving" data-test="dataset-category" />
                        </div>
                    </div>

                    <div class="q-mt-md">
                        <q-input :model-value="dataSourceLabel" outlined dense readonly :label="$t('managers.businessModelManager.dataSource')" data-test="dataset-datasource">
                            <template #prepend><q-icon name="storage" size="20px" /></template>
                        </q-input>
                        <q-expansion-item default-opened dense icon="code" :label="$t('ai.sidePanel.sql')" class="q-mt-sm">
                            <pre class="kn-chat-dataset-dialog__sql q-ma-none q-pa-sm bg-grey-1">{{ query }}</pre>
                        </q-expansion-item>
                    </div>
                </q-card-section>
                <q-separator />
                <q-card-actions align="right">
                    <q-btn flat no-caps class="kn-button kn-button--secondary" :label="$t('common.cancel')" :disable="saving" @click="emit('close')" />
                    <q-btn type="submit" unelevated no-caps class="kn-button kn-button--primary" :label="$t('common.save')" :disable="!canSave" :loading="saving" data-test="save-dataset" />
                </q-card-actions>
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

<style lang="scss" scoped>
.kn-chat-dataset-dialog {
    width: 640px;
    max-width: 95vw;
    max-height: 90vh;
    overflow: hidden;
}

.kn-chat-dataset-dialog__form {
    min-height: 0;
}

.kn-chat-dataset-dialog__sql {
    max-height: 180px;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}
</style>
