import { isShellSafe, posixQuote } from './shellSafety'

// The cURL line for the Commands dialog, or null when there is no Forge to
// download from (no version selected yet) or the configuration holds a value
// that cannot go safely into a shell command
export default class ToCurl {
  static make(createCommand) {
    if (!createCommand.baseUrl || !isShellSafe(createCommand)) {
      return null
    }
    const { name } = createCommand
    const url = createCommand.toUrl('create')
    return `curl --location --request GET ${posixQuote(url)} --output ${name}.zip`
  }
}
