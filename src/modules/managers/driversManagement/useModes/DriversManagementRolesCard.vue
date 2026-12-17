<template>
    <q-card>
        <q-table v-if="roles" v-model:selected="selectedMode.associatedRoles" :pagination="{ rowsPerPage: 10 }" class="q-pa-sm" :rows="roles" :columns="columns" :filter="filter" :filter-method="filterRoles" selection="multiple" dense data-test="values-list">
            <template #top>
                <q-input v-model="filter" dense outlined square clearable :placeholder="$t('common.search')" :aria-label="$t('common.search')" data-test="search-input">
                    <template #prepend>
                        <q-icon name="search" />
                    </template>
                </q-input>
            </template>
        </q-table>
    </q-card>
</template>
<script lang="ts">
import { defineComponent } from 'vue'
import { normalize } from '../../managerListHelpers'
import type { iRole } from '../../rolesManagement/RolesManagement'

export default defineComponent({
    name: 'roles-card',
    props: {
        roles: {
            type: Array,
            required: false
        },
        selectedModeProp: {
            type: Array,
            required: false
        }
    },
    data() {
        return {
            selectedMode: [] as any,
            filter: null as string | null,
            columns: [
                { field: 'name', name: 'name', label: this.$t('common.roles'), align: 'left', sortable: true },
                { field: 'description', name: 'description', label: this.$t('common.description'), align: 'left' }
            ]
        }
    },
    watch: {
        selectedModeProp() {
            this.selectedMode = this.selectedModeProp as any[]
        }
    },
    mounted() {
        if (this.selectedModeProp) {
            this.selectedMode = this.selectedModeProp as any[]
        }
    },
    methods: {
        filterRoles(rows: readonly iRole[], terms: string) {
            const search = normalize(terms).trim()
            return search ? rows.filter((role) => normalize(role.name).includes(search)) : rows
        }
    }
})
</script>
