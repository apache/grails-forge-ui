import {
  diffApplications,
  keepAvailableFeatures,
  resolveConfiguration,
  settingDifferences,
} from '../../helpers/versionDiff'
import { responseErrorMessage } from '../ErrorView/ErrorViewData'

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
 * that version offers (see resolveConfiguration) and leaving out selected
 * features it does not have.
 *
 * @param {Object} version  a loaded version option ({version, api, ...})
 * @param {Object} context  {form, formOptions, chosen, sdkFactory}
 * @return {Promise<Object>} {version, options, configuration, dropped, contents}
 */
export async function generateOn(
  version,
  { form, formOptions, chosen, sdkFactory }
) {
  const sdk = sdkFactory({ baseUrl: version.api })
  try {
    const options = await sdk.selectOptions()
    const configuration = resolveConfiguration(
      form,
      formOptions,
      options,
      chosen
    )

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
    const { contents } = await sdk.preview(resolved)
    return { version, options, configuration: resolved, dropped, contents }
  } catch (error) {
    throw await versionError(version, error)
  }
}

// A side of the comparison without its generated files, which are only
// needed for diffing and would otherwise stay in memory with the result
const describe = ({ version, options, configuration, dropped }) => ({
  version,
  options,
  configuration,
  dropped,
})

/**
 * Generate an application on two versions and compare them.
 *
 * @param {Object} args  {from, to, form, formOptions, chosen, sdkFactory}:
 *   the form's choices are ones `formOptions` offers, and `chosen` marks the
 *   ones the visitor made (see chosenFields)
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
