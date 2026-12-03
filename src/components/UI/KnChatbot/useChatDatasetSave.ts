import { computed, onMounted, ref } from 'vue'
import axios from 'axios'
import { useI18n } from 'vue-i18n'
import mainStore from '@/App.store'
import { extendedAlphanumeric } from '@/helpers/commons/regexHelper'
import functionalities from '@/UserFunctionalitiesConstants.json'

interface Domain {
    VALUE_ID: number
    VALUE_CD: string
}

export function useChatDatasetSave(query: string, dataSourceLabel: string, onSaved: () => void) {
    const store = mainStore()
    const { t } = useI18n()
    const loading = ref(true)
    const saving = ref(false)
    const error = ref('')
    const scopes = ref<Domain[]>([])
    const categories = ref<Domain[]>([])
    const form = ref({ label: '', name: '', description: '', scopeCd: '', catTypeVn: '' })
    const canCreate = computed(() => store.user?.functionalities?.includes(functionalities.DATASET_MANAGEMENT))
    const categoryRequired = computed(() => form.value.scopeCd !== 'USER')
    const validText = (value: string, maxLength: number, required = false) => (!required || !!value.trim()) && value.length <= maxLength && extendedAlphanumeric.test(value)
    const textRules = (maxLength: number, required = false) => [(value: string) => validText(value ?? '', maxLength, required) || t(required && !value?.trim() ? 'common.required' : 'common.validation.regex')]

    const canSave = computed(
        () =>
            canCreate.value &&
            !loading.value &&
            !saving.value &&
            !!query.trim() &&
            validText(form.value.label, 50, true) &&
            validText(form.value.name, 50, true) &&
            validText(form.value.description, 160) &&
            !!dataSourceLabel.trim() &&
            scopes.value.some((scope) => scope.VALUE_CD === form.value.scopeCd) &&
            (!categoryRequired.value || categories.value.some((category) => category.VALUE_CD === form.value.catTypeVn))
    )

    async function loadOptions() {
        loading.value = true
        error.value = ''
        try {
            const base = `${import.meta.env.VITE_KNOWAGE_CONTEXT}/restful-services`
            const [scopeTypes, categoryTypes] = await Promise.all([
                axios.get(`${base}/domains/listValueDescriptionByType?DOMAIN_TYPE=DS_SCOPE`),
                axios.get(`${base}/domains/listValueDescriptionByType?DOMAIN_TYPE=DATASET_CATEGORY`)
            ])
            scopes.value = scopeTypes.data
            categories.value = categoryTypes.data
            form.value.scopeCd = scopes.value.find((scope) => scope.VALUE_CD === 'USER')?.VALUE_CD ?? ''
        } catch {
            error.value = t('ai.dataset.loadError')
        } finally {
            loading.value = false
        }
    }

    async function save() {
        if (!canSave.value) return
        saving.value = true
        error.value = ''
        const scope = scopes.value.find((item) => item.VALUE_CD === form.value.scopeCd)!
        const category = categories.value.find((item) => item.VALUE_CD === form.value.catTypeVn)
        try {
            await axios.post(`${import.meta.env.VITE_KNOWAGE_CONTEXT}/restful-services/1.0/datasets/`, {
                ...form.value,
                label: form.value.label.trim(),
                name: form.value.name.trim(),
                dsTypeCd: 'Query',
                dataSource: dataSourceLabel,
                query,
                scopeId: scope.VALUE_ID,
                catTypeId: category?.VALUE_ID ?? '',
                catTypeVn: category?.VALUE_CD ?? '',
                pars: [],
                meta: [],
                recalculateMetadata: true,
                isPersisted: false,
                isPersistedHDFS: false
            })
            store.setInfo({ title: t('common.toast.createTitle'), msg: t('ai.dataset.saved') })
            onSaved()
        } catch {
            error.value = t('ai.dataset.saveError')
        } finally {
            saving.value = false
        }
    }

    onMounted(loadOptions)

    return { form, scopes, categories, categoryRequired, loading, saving, error, canSave, textRules, loadOptions, save }
}
