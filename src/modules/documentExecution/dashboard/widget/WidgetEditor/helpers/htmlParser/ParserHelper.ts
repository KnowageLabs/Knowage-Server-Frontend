import { IDashboardDriver, ISelection, IVariable, IWidget } from '@/modules/documentExecution/dashboard/Dashboard'
import { formatSelectionForDisplay } from '../../../ActiveSelectionsWidget/ActiveSelectionsWidgetHelpers'
import deepcopy from 'deepcopy'
import { formatNumberWithLocale, formatDateWithLocale as formatDateLocaleHelper, getJSDateFromDateString } from '@/helpers/commons/localeHelper'
import i18n from '@/App.i18n'
import sanitizeHtml from 'sanitize-html'
import { activeSelectionsRegex, advancedCalcRegex, calcRegex, columnRegex, columnDateFormatRegex, gt, i18nRegex, lt, paramsRegex, paramsDateFormatRegex, repeatIndexRegex, variablesRegex, widgetIdRegex } from '@/modules/documentExecution/dashboard/helpers/common/DashboardRegexHelper'
import { showDashboardWidgetError } from '@/modules/documentExecution/dashboard/helpers/DashboardToastHelper'

const { t } = i18n.global

let drivers = [] as IDashboardDriver[]
let variables = [] as IVariable[]
let activeSelections = [] as ISelection[]
let widgetModel = null as IWidget | null
let translatedValues = {} as any
let widgetData = {} as any

let aggregationDataset = null as any

const isValidDate = (value: any): boolean => {
    if (!value) return false
    try {
        const date = new Date(value)
        return !isNaN(date.getTime())
    } catch {
        return false
    }
}

const parseDateString = (dateString: string): Date | null => {
    const commonFormats = ['dd/MM/yyyy', 'dd-MM-yyyy', 'dd.MM.yyyy', 'yyyy/MM/dd', 'yyyy-MM-dd']

    for (const format of commonFormats) {
        try {
            const dt = getJSDateFromDateString(dateString, format)
            if (dt && !isNaN(dt.getTime())) {
                return dt
            }
        } catch {
            continue
        }
    }

    return null
}

const formatDateWithLocale = (value: any): string => {
    if (!value) return value

    let dateValue = value
    let dateObj: Date | null = null

    if (typeof dateValue === 'string') {
        const match = dateValue.match(/^([A-Za-z]{3}\s+[A-Za-z]{3}\s+\d{1,2}\s+\d{4}\s+\d{2}:\d{2}:\d{2})/)
        if (match) {
            dateValue = match[1]
        }

        dateObj = parseDateString(dateValue)
    }

    if (!dateObj && isValidDate(dateValue)) {
        dateObj = new Date(dateValue)
    }

    if (!dateObj) return value

    try {
        return formatDateLocaleHelper(dateObj)
    } catch (error) {
        console.error('Error formatting date:', error)
        return value
    }
}

export const parseText = (tempWidgetModel: IWidget, tempDrivers: any[], tempVariables: IVariable[], tempSelections: ISelection[], internationalization: any, tempWidgetData: any) => {
    drivers = tempDrivers
    variables = tempVariables
    activeSelections = tempSelections
    widgetModel = tempWidgetModel
    translatedValues = internationalization
    widgetData = tempWidgetData?.tempResponse
    aggregationDataset = tempWidgetData?.aggregationDataset

    let parsedText = ''

    try {
        const unparsedText = widgetModel.settings.editor.text
        if (!unparsedText) return ''

        parsedText = checkTextWidgetPlaceholders(unparsedText)
        parsedText = replaceTextFunctions(parsedText)
    } catch (error: any) {
        setError(tempWidgetModel, error, 'text')
    }

    return parsedText
}

const checkTextWidgetPlaceholders = (unparsedText: string) => {
    unparsedText = unparsedText.replace(columnDateFormatRegex, columnsDateFormatReplacer)
    unparsedText = unparsedText.replace(columnRegex, columnsReplacer)
    unparsedText = unparsedText.replace(paramsDateFormatRegex, paramsDateFormatReplacer)
    unparsedText = unparsedText.replace(paramsRegex, paramsReplacer)
    unparsedText = unparsedText.replace(variablesRegex, variablesReplacer)
    unparsedText = unparsedText.replace(i18nRegex, i18nReplacer)
    return unparsedText
}

const replaceTextFunctions = (parsedText: string) => {
    const parser = new DOMParser()
    const parsedHtml = parser.parseFromString(parsedText, 'text/html')
    let allElements = parsedHtml.getElementsByTagName('*')
    allElements = parseAttrs(allElements)
    return parsedHtml.firstChild ? (parsedHtml.firstChild as any).innerHTML : ''
}

export const parseHtml = (tempWidgetModel: IWidget, tempDrivers: any[], tempVariables: IVariable[], tempSelections: ISelection[], tempInternationalization: any, tempWidgetData: any) => {
    drivers = tempDrivers
    variables = tempVariables
    activeSelections = tempSelections
    widgetModel = tempWidgetModel
    translatedValues = tempInternationalization
    widgetData = tempWidgetData?.tempResponse
    aggregationDataset = tempWidgetData?.aggregationDataset

    let trustedCss = ''
    let trustedHtml = ''

    try {
        const css = widgetModel.settings.editor.css
        if (css) {
            let placeholderResultCss = checkPlaceholders(css)
            placeholderResultCss = parseCalc(placeholderResultCss)
            trustedCss = sanitizeHtml(placeholderResultCss)
        }

        const html = widgetModel.settings.editor.html
        if (html) {
            let wrappedHtmlToRender = '<div style="position: absolute;height: 100%;width: 100%;">' + html + ' </div>'

            wrappedHtmlToRender = wrappedHtmlToRender.replace(gt, '$1&gt;$3')
            wrappedHtmlToRender = wrappedHtmlToRender.replace(lt, '$1&lt;$3')

            const svgBlocks: string[] = []
            if (/<svg[\s\S]*?>[\s\S]*?<\/svg>/i.test(wrappedHtmlToRender)) {
                wrappedHtmlToRender = wrappedHtmlToRender.replace(/<svg[\s\S]*?>[\s\S]*?<\/svg>/gi, (match) => {
                    let svg = match
                    if (!/xmlns=/i.test(svg)) {
                        svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"')
                    }
                    const placeholder = `@@SVG_PLACEHOLDER_${svgBlocks.length}@@`
                    svgBlocks.push(svg)
                    return placeholder
                })
            }

            const parseHtmlFunctionsResult = parseHtmlFunctions(wrappedHtmlToRender)

            let sanitized = sanitizeHtml(parseHtmlFunctionsResult, {
                allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img']),
                allowedAttributes: {
                    '*': ['*'],
                    img: ['src', 'align']
                },
                allowedSchemes: ['data', 'http', 'https']
            })

            if (svgBlocks.length) {
                svgBlocks.forEach((svg, idx) => {
                    sanitized = sanitized.replace(`@@SVG_PLACEHOLDER_${idx}@@`, svg)
                })
            }

            trustedHtml = sanitized
        }
    } catch (error: any) {
        setError(tempWidgetModel, error, 'html')
    }

    return { html: trustedHtml, css: trustedCss }
}

const setError = (tempWidgetModel: IWidget, error: any, type: 'html' | 'text') => {
    const title = type === 'html' ? t('dashboard.widgetEditor.htmlParsingError') : t('dashboard.widgetEditor.textParsingError')
    showDashboardWidgetError(tempWidgetModel, `${title}: ${error.message}`)
}

const getColumnFromName = (columnName: string, datasetData: any, aggregation: any) => {
    if (datasetData) {
        for (var i in datasetData.metaData.fields) {
            if (typeof datasetData.metaData.fields[i].header != 'undefined' && datasetData.metaData.fields[i].header.toLowerCase() == (aggregation ? columnName + '_' + aggregation : columnName).toLowerCase()) {
                return { name: datasetData.metaData.fields[i].name, type: datasetData.metaData.fields[i].type }
            }
        }
    }
}

const parseHtmlFunctions = (rawHtml: string) => {
    const parser = new DOMParser()
    const parsedHtml = parser.parseFromString(rawHtml, 'text/html')
    let allElements = parsedHtml.getElementsByTagName('*')
    allElements = parseRepeat(allElements)
    allElements = parseIf(allElements)
    allElements = parseAttrs(allElements)
    const displayValues = protectParameterDisplayValues(parsedHtml)
    const placeholderResultHtml = checkPlaceholders(parsedHtml.firstChild ? (parsedHtml.firstChild as any).innerHTML : '')
    let parseCalcResultHtml = parseCalc(placeholderResultHtml)
    displayValues.forEach((value, placeholder) => {
        parseCalcResultHtml = parseCalcResultHtml.replaceAll(placeholder, value)
    })
    return parseCalcResultHtml
}

const protectParameterDisplayValues = (document: Document) => {
    const displayValues = new Map<string, string>()
    // Keep calculation expressions intact and defer display values until after placeholder parsing.
    const placeholders = new RegExp(`${advancedCalcRegex.source}|${calcRegex.source}|${paramsRegex.source}`, 'g')
    const parameter = new RegExp(paramsRegex.source)
    const textNodes = document.createTreeWalker(document, NodeFilter.SHOW_TEXT)
    let node: Node | null
    while ((node = textNodes.nextNode())) {
        const parent = node.parentElement
        if (parent?.closest('script, style, noscript, template')) continue
        node.nodeValue = (node.nodeValue ?? '').replace(placeholders, (match) => {
            if (!match.startsWith('[kn-parameter=')) return match
            const parsedParameter = parameter.exec(match)
            const driver = drivers.find((item) => item.urlName === parsedParameter?.[1])
            if (!driver?.selectedValues || driver.selectedValues.length < 2) return match
            const isDescription = !!parsedParameter?.[2]
            const value = driver.selectedValues.map((item) => (isDescription ? item.description : item.value) ?? '').join(', ')
            const placeholder = `KN_PARAMETER_DISPLAY_${crypto.randomUUID().replaceAll('-', '')}`
            displayValues.set(placeholder, addSlashes(value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')))
            return placeholder
        })
    }
    return displayValues
}

const parseRepeat = (allElements: any) => {
    let i = 0
    do {
        if (!allElements[i].innerHTML) allElements[i].innerHTML = ' '
        if (allElements[i] && allElements[i].hasAttribute('kn-repeat')) {
            if (eval(checkAttributePlaceholders(allElements[i].getAttribute('kn-repeat')))) {
                allElements[i].removeAttribute('kn-repeat')
                let limit = allElements[i].hasAttribute('limit') && allElements[i].hasAttribute('limit') <= widgetData?.rows.length ? allElements[i].getAttribute('limit') : widgetData?.rows.length
                if (allElements[i].hasAttribute('limit') && allElements[i].getAttribute('limit') == -1) limit = widgetData?.rows.length
                if (allElements[i].hasAttribute('limit')) allElements[i].removeAttribute('limit')
                const repeatedElement = deepcopy(allElements[i])
                allElements[i].outerHTML = formatRepeatedElement(limit, repeatedElement)
            } else {
                allElements[i].outerHTML = ''
            }
        }
        i++
    } while (i < allElements.length)
    return allElements
}

const formatRepeatedElement = (limit: number, repeatedElement: any) => {
    const repeatedElementInnerHtml = repeatedElement.innerHTML
    let tempElement = null
    for (let j = 0; j < limit; j++) {
        const tempRow = deepcopy(repeatedElement)
        tempRow.innerHTML = repeatedElementInnerHtml
        tempRow.innerHTML = tempRow.innerHTML.replace(columnDateFormatRegex, function (match: string, columnName: string, row: string, aggr: string, dateFormat: string, prefix: string, suffix: string) {
            let dateFormatPlaceholder = ''
            let prefixPlaceholder = ''
            let suffixPlaceholder = ''
            if (dateFormat) dateFormatPlaceholder = ' date-format'
            if (prefix) prefixPlaceholder = " prefix='" + prefix + "'"
            if (suffix) suffixPlaceholder = " suffix='" + suffix + "'"
            return "[kn-column='" + columnName + "' row='" + j + "'" + dateFormatPlaceholder + prefixPlaceholder + suffixPlaceholder + ']'
        })
        tempRow.innerHTML = tempRow.innerHTML.replace(columnRegex, function (match: string, columnName: string, row: string, c3: string, precision: string, format: string) {
            let precisionPlaceholder = ''
            let formatPlaceholder = ''
            if (format) formatPlaceholder = ' format'
            if (precision) precisionPlaceholder = " precision='" + precision + "'"
            return "[kn-column='" + columnName + "' row='" + j + "'" + precisionPlaceholder + formatPlaceholder + ']'
        })
        tempRow.innerHTML = tempRow.innerHTML.replace(repeatIndexRegex, j)
        j == 0 ? (tempElement = tempRow.outerHTML) : (tempElement += tempRow.outerHTML)
    }
    return tempElement
}

const parseIf = (allElements: any) => {
    var j = 0
    var nodesNumber = allElements.length
    do {
        if (allElements[j] && allElements[j].hasAttribute('kn-if')) {
            var condition = allElements[j].getAttribute('kn-if').replace(columnRegex, ifConditionReplacer)
            condition = condition.replace(activeSelectionsRegex, activeSelectionsReplacer)
            condition = condition.replace(paramsRegex, ifConditionParamsReplacer)
            condition = condition.replace(calcRegex, calcReplacer)
            condition = condition.replace(variablesRegex, variablesReplacer)
            condition = condition.replace(i18nRegex, i18nReplacer)
            if (eval(condition)) {
                allElements[j].removeAttribute('kn-if')
            } else {
                allElements[j].parentNode.removeChild(allElements[j])
                j--
            }
        }
        j++
    } while (j < nodesNumber)
    return allElements
}

const parseAttrs = (allElements: any) => {
    let j = 0
    const nodesNumber = allElements.length
    do {
        if (allElements[j] && allElements[j].hasAttribute('kn-preview')) {
            allElements[j].classList.add('preview-class-temp')
        }
        if (allElements[j] && allElements[j].hasAttribute('kn-cross')) {
            allElements[j].classList.add('cross-nav-class-temp')
        }
        if (allElements[j] && allElements[j].hasAttribute('kn-selection-column')) {
            allElements[j].classList.add('select-class-temp')
        }
        if (allElements[j] && allElements[j].hasAttribute('kn-message')) {
            allElements[j].classList.add('iframe-class-temp')
        }
        j++
    } while (j < nodesNumber)
    return allElements
}

const parseCalc = (rawHtml: string) => {
    rawHtml = rawHtml.replace(advancedCalcRegex, calcReplacer)
    rawHtml = rawHtml.replace(calcRegex, calcReplacer)
    return rawHtml
}

const checkPlaceholders = (document: string) => {
    let resultHtml = document ?? ''

    resultHtml = resultHtml.replace(columnDateFormatRegex, columnsDateFormatReplacer)
    resultHtml = resultHtml.replace(columnRegex, columnsReplacer)
    resultHtml = resultHtml.replace(activeSelectionsRegex, activeSelectionsReplacer)
    resultHtml = resultHtml.replace(widgetIdRegex, '')
    resultHtml = resultHtml.replace(paramsDateFormatRegex, paramsDateFormatReplacer)
    resultHtml = resultHtml.replace(paramsRegex, paramsReplacer)
    resultHtml = resultHtml.replace(variablesRegex, variablesReplacer)
    resultHtml = resultHtml.replace(i18nRegex, i18nReplacer)

    return resultHtml
}

const activeSelectionsReplacer = (match: string, columnName: string) => {
    const index = activeSelections.findIndex((selection: ISelection) => selection.datasetId === widgetModel?.dataset && selection.columnName === columnName)
    return index !== -1 ? formatSelectionForDisplay(activeSelections[index]) : 'null'
}

const addSlashes = (value: string | null) => {
    return (value + '')
        .replace(/\"/g, '&quot;')
        .replace(/\'/g, '&apos;')
        .replace(/\u0000/g, '\\0')
}

const calcReplacer = (match: string, p1: string, min: string, max: string, precision: any, format: string) => {
    var result = eval(p1)
    if (min && result < min) result = min
    if (max && result > max) result = max
    if (format) return precision ? formatNumberWithLocale(result, precision, null) : formatNumberWithLocale(result, undefined, null)
    return precision && !isNaN(result) ? parseFloat(result).toFixed(precision) : result
}

const ifConditionReplacer = (match: string, p1: any, row: string, aggr: string, precision: number) => {
    const columnInfo = getColumnFromName(p1, aggr ? aggregationDataset : widgetData, aggr)
    if (!columnInfo) return p1
    if (aggr) {
        p1 = aggregationDataset && aggregationDataset.rows[0] && aggregationDataset.rows[0][columnInfo.name] !== '' && typeof aggregationDataset.rows[0][columnInfo.name] != 'undefined' ? aggregationDataset.rows[0][columnInfo.name] : null
    } else if (widgetData && widgetData.rows[row || 0] && typeof widgetData.rows[row || 0][columnInfo.name] != 'undefined' && widgetData.rows[row || 0][columnInfo.name] !== '') {
        let columnValue = widgetData.rows[row || 0][columnInfo.name]
        if (typeof columnValue == 'string') columnValue = addSlashes(columnValue)
        p1 = columnInfo.type == 'string' ? "'" + columnValue + "'" : columnValue
    } else {
        p1 = null
    }
    return precision && !isNaN(p1) ? parseFloat(p1).toFixed(precision) : p1
}

const ifConditionParamsReplacer = (match: string, p1: string, p2: string) => {
    const index = drivers.findIndex((driver: any) => driver.urlName === p1)
    if (index === -1) return addSlashes(null)
    let result = p2 ? drivers[index].description : drivers[index].value
    if (typeof result == 'string') {
        result = "'" + addSlashes(result) + "'"
    }
    return result
}

const columnsReplacer = (match, column, row, aggr, precision, format, prefix, suffix) => {
    const columnInfo = getColumnFromName(column, aggr ? aggregationDataset : widgetData, aggr)

    if (!columnInfo) return (column = (prefix || '') + null + (suffix || ''))

    if (aggr) {
        column = aggregationDataset && aggregationDataset.rows[0] && aggregationDataset.rows[0][columnInfo.name] !== '' && typeof aggregationDataset.rows[0][columnInfo.name] != 'undefined' ? aggregationDataset.rows[0][columnInfo.name] : null
    } else if (widgetData && widgetData.rows[row || 0] && typeof widgetData.rows[row || 0][columnInfo.name] != 'undefined' && widgetData.rows[row || 0][columnInfo.name] !== '') {
        column = widgetData.rows[row || 0][columnInfo.name]
    } else {
        column = null
    }

    if (column != null && (columnInfo.type == 'int' || columnInfo.type == 'float')) {
        if (format) column = precision ? formatNumberWithLocale(column, precision, null) : formatNumberWithLocale(column, undefined, null)
        else column = precision ? parseFloat(column).toFixed(precision) : parseFloat(column)
    }
    column = (prefix || '') + column + (suffix || '')

    return column
}

const columnsDateFormatReplacer = (match, column, row, aggr, dateFormat, prefix, suffix) => {
    const columnInfo = getColumnFromName(column, aggr ? aggregationDataset : widgetData, aggr)

    if (!columnInfo) return (column = (prefix || '') + null + (suffix || ''))

    if (aggr) {
        column = aggregationDataset && aggregationDataset.rows[0] && aggregationDataset.rows[0][columnInfo.name] !== '' && typeof aggregationDataset.rows[0][columnInfo.name] != 'undefined' ? aggregationDataset.rows[0][columnInfo.name] : null
    } else if (widgetData && widgetData.rows[row || 0] && typeof widgetData.rows[row || 0][columnInfo.name] != 'undefined' && widgetData.rows[row || 0][columnInfo.name] !== '') {
        column = widgetData.rows[row || 0][columnInfo.name]
    } else {
        column = null
    }

    if (column != null) {
        column = formatDateWithLocale(column)
    }

    column = (prefix || '') + column + (suffix || '')

    return column
}

export const paramsReplacer = (match: string, p1: string, p2: string) => {
    const index = drivers.findIndex((driver: any) => driver.urlName === p1)
    if (index === -1) return addSlashes(null)
    const result = p2 ? drivers[index].description : drivers[index].value
    return addSlashes(result)
}

export const paramsDateFormatReplacer = (match: string, p1: string, dateFormat: string) => {
    const index = drivers.findIndex((driver: any) => driver.urlName === p1)
    if (index === -1) return addSlashes(null)
    let result = drivers[index].value

    if (result != null) {
        result = formatDateWithLocale(result)
    }

    return addSlashes(result)
}

export const variablesReplacer = (match: string, p1: string, p2: string) => {
    const index = variables.findIndex((variable: IVariable) => variable.name === p1)
    if (index === -1) return null
    const result = p2 && variables[index].pivotedValues ? variables[index].pivotedValues[p2] : variables[index].value
    return result || null
}

const i18nReplacer = (match: string, p1: string) => {
    const result = translatedValues[p1] ? translatedValues[p1] : p1
    return result || null
}

const checkAttributePlaceholders = (rawAttribute: string) => {
    let resultAttribute = rawAttribute.replace(columnRegex, columnsReplacer)
    resultAttribute = resultAttribute.replace(paramsRegex, paramsReplacer)
    return resultAttribute
}
