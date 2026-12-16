import { ACTIVITY_KEY, isDeepLinkReferral } from '../../helpers/Routing'
import { getStorageValue } from '../../hooks/useLocalStorage'
import { formResets } from './formResets'
import { initialValueGenerator, providedDefaults } from './providedDefaults'
import { StarterSDK } from './StarterSDK'

export const INITIAL_FORM_DATA_STORAGE_KEY = 'INITIAL_FORM_DATA'

// Features as the store keeps them, a map by name. A shared link gives a name
// or a list of names; a stored form gives the map, or, written by another
// version of the app, anything at all.
const featuresMap = (features) => {
  if (typeof features === 'string' || Array.isArray(features)) {
    return StarterSDK.reconstructFeatures(features)
  }
  return features && typeof features === 'object' ? features : {}
}

// The form with every value of the type the app expects
const initialForm = (initialData) => {
  const data =
    initialData && typeof initialData === 'object' && !Array.isArray(initialData)
      ? initialData
      : {}
  const { javaVersion, gorm, servlet, reloading, features } = data
  const parsed = {
    javaVersion: typeof javaVersion === 'string' ? javaVersion : '', // This is specifically "" to work with the SelectOption component
    servlet: typeof servlet === 'string' ? servlet : '',
    gorm: typeof gorm === 'string' ? gorm : '',
    reloading: typeof reloading === 'string' ? reloading : '',
    features: featuresMap(features),
    [ACTIVITY_KEY]: data[ACTIVITY_KEY],
  }
  return {
    ...parsed,
    ...formResets(data),
  }
}

function initialVersionResolver(query = {}) {
  const { version } = query
  return {
    // Non Form
    version: version ?? getStorageValue('SELECTED_MN_VERSION', null)?.version,
  }
}

function extractAccessoryData(query = {}) {
  const { debug, showing } = query
  return {
    // Code Preview Related Keys
    showing,

    // Dev Keys
    debug,
  }
}

export const initializeStateFactory =
  (initialData) =>
  (store) => {
    const query = providedDefaults()
    const isReferral = isDeepLinkReferral(query)
    // The stored form goes through the same checks as a shared link's: it
    // may be from another version of the app, and features of null there
    // broke the share link before any dialog could open
    const initialValueData = initialForm(
      initialValueGenerator(INITIAL_FORM_DATA_STORAGE_KEY, query, isReferral)
    )
    const accessory = extractAccessoryData(query)
    const versionData = initialVersionResolver(query)
    const init = Object.assign(
      {},
      initialValueData,
      accessory,
      versionData,
      initialData
    )

    store.getState().setInitialValues(init)

    // Also set form fields from initial values
    const state = store.getState()
    if (init.name !== undefined) state.setName(init.name)
    if (init.package !== undefined) state.setPackage(init.package)
    if (init.type !== undefined) state.setAppType(init.type)
    if (init.javaVersion !== undefined) state.setJavaVersion(init.javaVersion)
    if (init.gorm !== undefined) state.setGorm(init.gorm)
    if (init.servlet !== undefined) state.setServlet(init.servlet)
    if (init.reloading !== undefined) state.setReloading(init.reloading)
    if (init.features !== undefined) state.setFeatures(init.features)
  }
