import { describe, expect, it, vi } from 'vitest'
import { createTenantSaveRequests } from './TenantManagementSaveHelper'

const tenant = {
    TENANT_ID: '1',
    TENANT_NAME: 'DEFAULT_TENANT',
    TENANT_IMAGE: 'data:image/png;base64,logo',
    TENANT_IMAGE_WIDE: 'data:image/png;base64,wide'
}

describe('Tenant logo saving', () => {
    it('saves only the changed logo without reading datasources or other settings', () => {
        const createTenantToSave = vi.fn(() => {
            throw new Error('Unrelated tenant settings must not be read')
        })

        expect(createTenantSaveRequests(tenant, ['TENANT_IMAGE'], createTenantToSave)).toEqual([
            {
                path: '/multitenant/DEFAULT_TENANT/logos',
                body: { TENANT_IMAGE: tenant.TENANT_IMAGE }
            }
        ])
        expect(createTenantToSave).not.toHaveBeenCalled()
    })

    it('removes the wide logo without replacing the standard logo', () => {
        expect(createTenantSaveRequests({ ...tenant, TENANT_IMAGE_WIDE: 'DELETE' }, ['TENANT_IMAGE_WIDE'], vi.fn())).toEqual([
            {
                path: '/multitenant/DEFAULT_TENANT/logos',
                body: { TENANT_IMAGE_WIDE: 'DELETE' }
            }
        ])
    })

    it('saves both logos in a single dedicated request', () => {
        expect(createTenantSaveRequests(tenant, ['TENANT_IMAGE', 'TENANT_IMAGE_WIDE'], vi.fn())).toEqual([
            {
                path: '/multitenant/DEFAULT_TENANT/logos',
                body: { TENANT_IMAGE: tenant.TENANT_IMAGE, TENANT_IMAGE_WIDE: tenant.TENANT_IMAGE_WIDE }
            }
        ])
    })

    it('separates other tenant changes from logo changes without mutating the payload', () => {
        const body = { ...tenant, DS_LIST: [{ ID: 1 }], TENANT_MFA: true }

        expect(createTenantSaveRequests(tenant, ['TENANT_MFA', 'TENANT_IMAGE'], () => body)).toEqual([
            {
                path: '/multitenant/save',
                body: { TENANT_ID: '1', TENANT_NAME: 'DEFAULT_TENANT', DS_LIST: [{ ID: 1 }], TENANT_MFA: true }
            },
            {
                path: '/multitenant/DEFAULT_TENANT/logos',
                body: { TENANT_IMAGE: tenant.TENANT_IMAGE }
            }
        ])
        expect(body.TENANT_IMAGE).toBe(tenant.TENANT_IMAGE)
        expect(body.TENANT_IMAGE_WIDE).toBe(tenant.TENANT_IMAGE_WIDE)
    })

    it('does not rewrite logos when only tenant settings change', () => {
        const requests = createTenantSaveRequests(tenant, ['DS_LIST'], () => ({ ...tenant, DS_LIST: [] }))

        expect(requests).toHaveLength(1)
        expect(requests[0].path).toBe('/multitenant/save')
        expect(requests[0].body).not.toHaveProperty('TENANT_IMAGE')
        expect(requests[0].body).not.toHaveProperty('TENANT_IMAGE_WIDE')
    })

    it('preserves the existing tenant creation request including its logos', () => {
        const newTenant = { ...tenant, TENANT_ID: '' }
        const body = { ...newTenant, DS_LIST: [{ ID: 1 }] }

        expect(createTenantSaveRequests(newTenant, ['TENANT_NAME', 'TENANT_IMAGE'], () => body)).toEqual([{ path: '/multitenant/save', body }])
    })
})
