import { defineStore } from 'pinia'
import { indexedDB } from '@/idb'

const store = defineStore('store', {
    state() {
        return {
            configurations: {},
            user: {},
            userReady: false,
            error: {},
            info: {},
            warning: {},
            downloads: { count: { total: 0, alreadyDownloaded: 0 } },
            locale: 'en_US',
            news: { count: { total: 0, unRead: 0 } },
            loading: 0,
            homePage: { loading: true },
            internationalization: [],
            isEnterprise: false,
            isEnterpriseValid: false,
            licenses: {
                hosts: [],
                licenses: {},
                cpuNumber: -1
            },
            mainMenuVisibility: false,
            documentExecution: {
                parameterValuesMap: {}
            },
            theme: {},
            defaultTheme: {},
            menuOpened: false
        }
    },
    actions: {
        initializeUser(user) {
            this.setUser(user)
            this.setEnterprise(user.enterprise, user.enterpriseValid)
        },

        updateLicense(el) {
            const licenses = this.licenses

            const hostNameLicenses = licenses.licenses[el.hostName]

            const existingLicense = hostNameLicenses.filter((x) => x.product === el.license.product)

            if (existingLicense.length == 1) {
                hostNameLicenses.splice(existingLicense, 1)
            }

            hostNameLicenses.push(el.license)

            this.setLicenses(licenses)
        },
        getConfigurations(configName) {
            return this.configurations && this.configurations[configName]
        },
        setConfigurations(configs) {
            this.configurations = configs
        },
        getUser() {
            return this.user
        },
        setUser(user) {
            if (this.user?.userId !== user?.userId || this.user?.organization !== user?.organization || this.user?.sessionRole !== user?.sessionRole) {
                this.setHomePage({ loading: true })
            }
            if (user?.organization) localStorage.setItem('organization', user.organization)
            else localStorage.removeItem('organization')
            if (user?.userId && user.userId === `public-${user.organization}`) localStorage.setItem('public', true)
            else localStorage.removeItem('public')
            this.user = user || {}
            this.userReady = !!(user && Object.keys(user).length > 0)
        },
        setError(error) {
            this.error = error
        },
        setInfo(info) {
            this.info = info
        },
        setLoading(loading) {
            if (loading) this.loading++
            else this.loading--

            if (this.loading < 0) this.loading = 0
        },
        setWarning(warning) {
            this.warning = warning
        },
        setLocale(locale) {
            this.locale = locale
        },
        setDownloads(hasDownload) {
            this.downloads = hasDownload
        },
        updateAlreadyDownloadedFiles() {
            if (this.downloads.count.total > this.downloads.count.alreadyDownloaded) this.downloads.count.alreadyDownloaded++
        },
        setNews(hasNews) {
            this.news = hasNews
        },
        setHomePage(homePage) {
            this.homePage = { loading: false, ...(homePage || {}) }
        },
        setInternationalization(internationalization) {
            this.internationalization = internationalization
        },
        setLicenses(licenses) {
            this.licenses = licenses
        },
        setEnterprise(enterprise, enterpriseValid) {
            this.isEnterprise = enterprise
            this.isEnterpriseValid = enterpriseValid
        },
        setDocumentExecutionEmbed() {
            this.documentExecution.embed = true
        },
        setDocumentExecutionParametersMap(paramKey, paramValue) {
            this.documentExecution.parameterValuesMap[paramKey] = paramValue
        },
        setTheme(theme) {
            this.theme = theme
        },
        setDefaultTheme(defaultTheme) {
            this.defaultTheme = defaultTheme
        },
        hideMainMenu() {
            this.mainMenuVisibility = false
        },
        showMainMenu() {
            this.mainMenuVisibility = true
        },
        getLocale() {
            return this.locale
        },
        storeClearIndexedDBCache() {
            indexedDB.widgetData.clear()
        },
        toggleMenuOpened() {
            this.menuOpened = !this.menuOpened
        }
    }
})

export default store
