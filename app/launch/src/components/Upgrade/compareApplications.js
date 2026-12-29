import {
  carryChoices,
  diffApplications,
  keepAvailableFeatures,
  settingDifferences,
} from '../../helpers/versionDiff'
import { responseErrorMessage } from '../ErrorView/ErrorViewData'

// A preview's files keyed by path. Without them the application would
// count as empty, and the patch would delete every file of the other side.
const isFileMap = (contents) =>
  contents !== null && typeof contents === 'object' && !Array.isArray(contents)

/**
 * Wrap a failed request so the message names the version it was sent to.
 *
 * @param {Object} version          a loaded version option
 * @param {Response|Error} failure  what the request rejected with
 * @return {Promise<Error>}
 */
export async function versionError(version, failure) {
  const message = await responseErrorMessage(failure)
  return new Error(`Grails ${version.version}: ${message}`)
}

/**
 * Generate an application on one version, resolving its choices against what
 * that version offers (see carryChoices) and leaving out selected features
 * it does not have.
 *
 * @param {Object} version  a loaded version option ({version, api, ...})
 * @param {Object} context  {form, formOptions, chosen, sdkFactory}
 * @return {Promise<Object>} {version, options, configuration, chosen,
 *   dropped, contents}, where `chosen` marks the visitor's choices this
 *   version kept
 */
export async function generateOn(
  version,
  { form, formOptions, chosen, sdkFactory }
) {
  const sdk = sdkFactory({ baseUrl: version.api })
  try {
    const options = await sdk.selectOptions()
    const carried = carryChoices(form, chosen, formOptions, options)
    const { configuration } = carried

    let features = {}
    let dropped = []
    if (Object.keys(form.features ?? {}).length) {
      const available = await sdk.features({
        type: configuration.type,
        form: configuration,
      })
      ;({ features, dropped } = keepAvailableFeatures(
        form.features,
        available.features
      ))
    }

    const resolved = { ...configuration, features }
    const { contents } = (await sdk.preview(resolved)) ?? {}
    if (!isFileMap(contents)) {
      throw new Error('Forge returned a preview without files.')
    }
    return {
      version,
      options,
      configuration: resolved,
      chosen: carried.chosen,
      dropped,
      contents,
    }
  } catch (error) {
    throw await versionError(version, error)
  }
}

// A side of the comparison without its generated files, which are only
// needed for diffing and would otherwise stay in memory with the result
const describe = ({ version, options, configuration, chosen, dropped }) => ({
  version,
  options,
  configuration,
  chosen,
  dropped,
})

/**
 * Generate an application on two versions and compare them. Each version
 * resolves the form's choices on its own, so one the From version does not
 * offer still reaches the To version when that offers it.
 *
 * @param {Object} args  {from, to, form, formOptions, chosen, sdkFactory}:
 *   `formOptions` holds the select options each of the form's choices was
 *   picked from, and `chosen` marks the ones the visitor made (see
 *   chosenFields)
 * @return {Promise<Object>} {from, to, files, uncompared, settings}
 */
export async function compareApplications({
  from,
  to,
  form,
  formOptions,
  chosen = {},
  sdkFactory,
}) {
  const context = { form, formOptions, chosen, sdkFactory }
  const [older, newer] = await Promise.all([
    generateOn(from, context),
    generateOn(to, context),
  ])
  return {
    from: describe(older),
    to: describe(newer),
    ...diffApplications(older.contents, newer.contents),
    settings: settingDifferences(older, newer),
  }
}
