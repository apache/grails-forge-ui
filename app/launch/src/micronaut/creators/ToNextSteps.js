import { OS_WINDOWS } from '../../utility'
import { nameProblem, powerShellQuote } from './shellSafety'

// Shared by ToRunCommand and NextSteps so both follow the same quoting and
// launch rules: cd ./name on Unix avoids CDPATH sending cd elsewhere; on
// Windows PowerShell reads 1kb or 0x10 as a number unless quoted, and runs
// nothing from the current folder by a bare name.
export const cdCommand = (name, os) =>
  os === OS_WINDOWS ? `cd ${powerShellQuote(name)}` : `cd ./${name}`

export const runGradleCommand = (os) =>
  os === OS_WINDOWS ? '.\\gradlew.bat bootRun' : './gradlew bootRun'

// The per-OS steps shown after Download Zip, or null when the name cannot go
// safely into a shell command (or, on Windows, is a reserved device name).
export default class ToNextSteps {
  static make(name, os) {
    if (nameProblem(name, os)) {
      return null
    }
    const zip = `${name}.zip`
    return [
      {
        action: 'Unzip the archive',
        command:
          os === OS_WINDOWS
            ? `Expand-Archive ${powerShellQuote(zip)} .`
            : `unzip ${zip}`,
      },
      {
        action: 'cd into the project',
        command: cdCommand(name, os),
      },
      {
        action: 'Run Application!',
        command: runGradleCommand(os),
      },
    ]
  }
}
