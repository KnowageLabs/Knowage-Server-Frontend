import { iParameter } from '@/components/UI/KnParameterSidebar/KnParameterSidebar'
import { IDashboard, IDashboardDatasetDriver, IDashboardDriver, IDashboardDataset } from '../Dashboard'

export const loadDrivers = (filtersData: { filterStatus: iParameter[]; isReadyForExecution: boolean }, dashboardModel: IDashboard) => {
    const dataset = datasetWithDriversExists(dashboardModel)
    if (dataset && dataset.drivers) {
        updateDatasetDrivers(dataset, filtersData)
        return getFormattedDashboardDrivers(dataset.drivers)
    } else if (filtersData?.filterStatus) {
        return getFormattedDashboardDrivers(filtersData.filterStatus)
    } else {
        return []
    }
}

const datasetWithDriversExists = (dashboardModel: IDashboard) => {
    if (!dashboardModel || !dashboardModel.configuration.datasets) return null
    const dataset = dashboardModel.configuration.datasets.find((dataset: IDashboardDataset) => dataset.drivers && dataset.drivers.length > 0)
    return dataset
}

const updateDatasetDrivers = (dataset: IDashboardDataset, filtersData: { filterStatus: iParameter[]; isReadyForExecution: boolean }) => {
    dataset.drivers?.forEach((datasetDriver: IDashboardDatasetDriver) => {
        const index = filtersData.filterStatus.findIndex((driver: iParameter) => driver.urlName === datasetDriver.urlName)
        if (index !== -1) formatDatasetDriver(datasetDriver, filtersData.filterStatus[index])
    })
}

const formatDatasetDriver = (datasetDriver: IDashboardDatasetDriver, driver: iParameter) => {
    datasetDriver.parameterValue = driver.parameterValue as any
    if (driver.driverDefaultValue) updateDatasetDefaultValue(datasetDriver, driver)
    if (driver.data && datasetDriver.options) datasetDriver.options = driver.data
}

const updateDatasetDefaultValue = (datasetDriver: IDashboardDatasetDriver, driver: iParameter) => {
    datasetDriver.defaultValue = driver.driverDefaultValue.map((defaultValue: { value: string | number; desc: string }) => {
        return { value: '' + defaultValue.value, description: defaultValue.desc }
    })
}

export const getFormattedDashboardDrivers = (driversToFormat: (iParameter | IDashboardDatasetDriver)[]) => {
    const drivers = [] as IDashboardDriver[]
    driversToFormat?.forEach((driver: iParameter | IDashboardDatasetDriver) => {
        const formattedDriver = {
            name: driver.label,
            type: driver.type,
            multivalue: driver.multivalue,
            visible: driver.visible,
            value: getFormattedDriverValue(driver),
            urlName: driver.urlName,
            driverLabel: driver.driverLabel,
            description: getFormattedDriverDescription(driver),
            selectedValues: driver.parameterValue?.map((item) => ({ value: item.value, description: item.description }))
        } as IDashboardDriver
        drivers.push(formattedDriver)
    })
    return drivers
}

const getFormattedDriverValue = (filter: iParameter | IDashboardDatasetDriver) => {
    if (!filter || !filter.parameterValue) return ''
    let value = ''
    for (let i = 0; i < filter.parameterValue.length; i++) {
        // an empty date driver holds null, which would otherwise become the string 'null'
        const tempValue = filter.parameterValue[i].value ?? ''
        filter.parameterValue.length > 1 ? (value += `'${tempValue}'`) : (value += tempValue)
        value += i === filter.parameterValue.length ? '' : ','
    }
    return value.substring(0, value.length - 1)
}

const getFormattedDriverDescription = (filter: iParameter | IDashboardDatasetDriver) => {
    if (!filter || !filter.parameterValue) return ''
    let description = ''
    for (let i = 0; i < filter.parameterValue.length; i++) {
        const tempDescription = filter.parameterValue[i].description ?? ''
        filter.parameterValue.length > 1 ? (description += `'${tempDescription}'`) : (description += tempDescription)
        description += i === filter.parameterValue.length - 1 ? '' : ','
    }
    return description
}
