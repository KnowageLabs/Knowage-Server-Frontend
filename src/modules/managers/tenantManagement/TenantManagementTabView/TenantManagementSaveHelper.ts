import type { iTenant, iTenantToSave } from '../TenantManagement'

const imageFields = ['TENANT_IMAGE', 'TENANT_IMAGE_WIDE'] as const

const isLogoOnlyUpdate = (tenant: iTenant, changedFields: string[]) => !!tenant.TENANT_ID && changedFields.length > 0 && changedFields.every((field) => imageFields.some((imageField) => imageField === field))

export const createTenantSaveRequests = (tenant: iTenant, changedFields: string[], createTenantToSave: () => iTenantToSave) => {
    if (!tenant.TENANT_ID) return [{ path: '/multitenant/save', body: createTenantToSave() }]

    const requests: { path: string; body: Record<string, any> }[] = []
    if (!isLogoOnlyUpdate(tenant, changedFields)) {
        const body = { ...createTenantToSave() }
        delete body.TENANT_IMAGE
        delete body.TENANT_IMAGE_WIDE
        requests.push({ path: '/multitenant/save', body })
    }

    const images = {} as Record<string, string>
    imageFields.forEach((field) => {
        if (changedFields.includes(field)) images[field] = tenant[field] || 'DELETE'
    })
    if (Object.keys(images).length > 0) {
        requests.push({ path: `/multitenant/${encodeURIComponent(tenant.TENANT_NAME)}/logos`, body: images })
    }
    return requests
}
