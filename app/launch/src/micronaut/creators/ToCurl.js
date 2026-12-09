import { isShellSafe, posixQuote } from './shellSafety'

// The cURL line for the Commands dialog, or null when the configuration holds
// a value that cannot go safely into a shell command
export default class ToCurl {
  static make(createCommand) {
    if (!isShellSafe(createCommand)) {
      return null
    }
    const { name } = createCommand
    const url = createCommand.toUrl('create')
    return `curl --location --request GET ${posixQuote(url)} --output ${name}.zip`
  }
}
