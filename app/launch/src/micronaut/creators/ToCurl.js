import { isShellSafe, posixQuote } from './shellSafety'

// The cURL line for the Commands dialog, or null when there is no Forge to
// download from (no version selected yet) or the configuration holds a value
// that cannot go safely into a shell command. --fail stops on an error
// response (a 400 for a feature the version no longer has) instead of saving
// it as the archive.
export default class ToCurl {
  static make(createCommand) {
    if (!createCommand.baseUrl || !isShellSafe(createCommand)) {
      return null
    }
    const { name } = createCommand
    const url = createCommand.toUrl('create')
    return `curl --fail --location --request GET ${posixQuote(url)} --output ${name}.zip`
  }
}
