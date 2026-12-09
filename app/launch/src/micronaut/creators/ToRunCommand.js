import { OS_WINDOWS } from '../../utility'
import { isShellSafe, posixQuote, powerShellQuote } from './shellSafety'

// One line that downloads the project, unzips it and starts it, or null when
// there is no Forge to download it from (no version selected yet) or the
// configuration holds a value Forge would not generate a project for.
// curl -f stops the line on an error response instead of saving it as the
// archive. Once checked, the name needs no quoting in a POSIX shell, but
// PowerShell reads an argument such as 1kb or 0x10 as a number (cd 1kb goes to
// 1024), so there the archive and the folder are quoted.
export default class ToRunCommand {
  static make(createCommand, os) {
    if (!createCommand.baseUrl || !isShellSafe(createCommand)) {
      return null
    }
    const { name } = createCommand
    const url = createCommand.toUrl('create')
    const zip = `${name}.zip`

    if (os === OS_WINDOWS) {
      const [psZip, psName] = [zip, name].map(powerShellQuote)
      // PowerShell, the default Windows shell. Windows PowerShell 5.1 has no &&,
      // so each step runs only if ($?) says the one before it succeeded: a ;
      // alone would start gradlew.bat in the current folder after a failed cd.
      // curl.exe ships with Windows 10 and later, Expand-Archive with
      // PowerShell 5, and unlike tar it is not shadowed by another one in PATH.
      // Expand-Archive reports a file it will not overwrite (a folder left by an
      // earlier run) with Write-Error, which leaves $? true; -ErrorAction Stop
      // makes that stop the line instead of starting the old project.
      return `curl.exe -fsSLo ${psZip} ${powerShellQuote(url)}; if ($?) { Expand-Archive -ErrorAction Stop ${psZip} .; if ($?) { cd ${psName}; if ($?) { .\\gradlew.bat bootRun } } }`
    }
    // mkdir stops the line on a folder left by an earlier run: unzip would ask
    // before replacing its files and exit 0 when told no, starting the old
    // project. cd ./name, because a bare name is looked up in CDPATH before
    // the current folder and could enter another project.
    return `curl -fsSLo ${zip} ${posixQuote(url)} && mkdir ${name} && unzip -q ${zip} && cd ./${name} && ./gradlew bootRun`
  }
}
