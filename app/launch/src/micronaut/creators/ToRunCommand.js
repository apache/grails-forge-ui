import { OS_WINDOWS } from '../../utility'

// The form can be seeded from a shared link, so nothing reaches a command a
// visitor pastes into a shell unless it is a value Forge itself would accept:
// these match the application names, packages and options Forge generates.
// Forge takes letters, digits, _ and - in a name; one starting with - would be
// read as an option by unzip and cd, so it gets no command.
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_-]*$/
const PACKAGE = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/
const FEATURE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const OPTION = /^[A-Za-z0-9_]*$/

const isSafe = (createCommand) => {
  const { name, type, gorm, servlet, reloading, javaVersion, features } =
    createCommand
  return (
    NAME.test(name || '') &&
    PACKAGE.test(createCommand.package || '') &&
    [type, gorm, servlet, reloading, javaVersion].every((option) =>
      OPTION.test(option || '')
    ) &&
    Object.keys(features || {}).every((feature) => FEATURE.test(feature))
  )
}

// POSIX shells: nothing inside single quotes is special but the quote itself
const posixQuote = (value) => `'${value.replace(/'/g, `'\\''`)}'`

// PowerShell: single-quoted strings expand nothing, and '' is a literal quote
const powerShellQuote = (value) => `'${value.replace(/'/g, `''`)}'`

// One line that downloads the project, unzips it and starts it, or null when
// the configuration holds a value Forge would not generate a project for.
// curl -f stops the line on an error response instead of saving it as the
// archive. Once checked, the name needs no quoting in a POSIX shell, but
// PowerShell reads an argument such as 1kb or 0x10 as a number (cd 1kb goes to
// 1024), so there the archive and the folder are quoted.
export default class ToRunCommand {
  static make(createCommand, os) {
    if (!isSafe(createCommand)) {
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
