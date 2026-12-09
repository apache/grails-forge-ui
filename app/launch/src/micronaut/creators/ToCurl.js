import { OS_WINDOWS } from '../../utility'
import {
  isShellSafe,
  isWindowsReservedName,
  posixQuote,
  powerShellQuote,
} from './shellSafety'

// The cURL line for the Commands dialog, or null when there is no Forge to
// download from (no version selected yet) or the configuration holds a value
// that cannot go safely into a shell command. --fail stops on an error
// response (a 400 for a feature the version no longer has) instead of saving
// it as the archive. On Windows it is curl.exe: in Windows PowerShell 5.1,
// curl is an alias of Invoke-WebRequest, which takes none of these options.
export default class ToCurl {
  static make(createCommand, os) {
    if (!createCommand.baseUrl || !isShellSafe(createCommand)) {
      return null
    }
    const { name } = createCommand
    const url = createCommand.toUrl('create')
    if (os === OS_WINDOWS) {
      // curl.exe would write con.zip to the console device
      if (isWindowsReservedName(name)) {
        return null
      }
      return `curl.exe --fail --location --request GET ${powerShellQuote(url)} --output ${powerShellQuote(`${name}.zip`)}`
    }
    return `curl --fail --location --request GET ${posixQuote(url)} --output ${name}.zip`
  }
}
