import { OS_WINDOWS } from '../../utility'
import {
  isShellSafe,
  isWindowsReservedName,
  posixQuote,
  powerShellQuote,
} from './shellSafety'

// One line that downloads the project, unzips it and starts it, or null when
// there is no Forge to download it from (no version selected yet) or the
// configuration holds a value Forge would not generate a project for, or, on
// Windows, a name Windows keeps for a device.
//
// It first creates the project's folder, which stops the line when one is
// already there: unzip would ask before replacing its files and exit 0 when
// told no, and extracting beside unrelated files would merge them into the
// project, so either way an old or mixed project would start. The archive is
// downloaded into that new folder and removed once unzipped, so nothing
// outside it is written, not even a demo.zip from an earlier download.
// curl -f stops the line on an error response instead of saving it as the
// archive. Once checked, the name needs no quoting in a POSIX shell, but
// PowerShell reads an argument such as 1kb or 0x10 as a number (cd 1kb goes to
// 1024), so there every path is quoted.
export default class ToRunCommand {
  static make(createCommand, os) {
    if (!createCommand.baseUrl || !isShellSafe(createCommand)) {
      return null
    }
    const { name } = createCommand
    const url = createCommand.toUrl('create')

    if (os === OS_WINDOWS) {
      if (isWindowsReservedName(name)) {
        return null
      }
      const [folder, zip] = [name, `${name}\\${name}.zip`].map(powerShellQuote)
      // PowerShell, the default Windows shell. Windows PowerShell 5.1 has no &&,
      // so each step runs only if ($?) says the one before it succeeded: a ;
      // alone would start gradlew.bat in the current folder after a failed cd.
      // -ErrorAction Stop makes mkdir and Expand-Archive stop the line on any
      // error: Expand-Archive reports some with Write-Error, which leaves $?
      // true. curl.exe ships with Windows 10 and later, Expand-Archive with
      // PowerShell 5, and unlike tar it is not shadowed by another one in PATH.
      return [
        `mkdir ${folder} -ErrorAction Stop | Out-Null`,
        `curl.exe -fsSLo ${zip} ${powerShellQuote(url)}`,
        `Expand-Archive -ErrorAction Stop ${zip} .`,
        `Remove-Item ${zip}`,
        `cd ${folder}`,
        `.\\gradlew.bat bootRun`,
      ].reduceRight((rest, step) => `${step}; if ($?) { ${rest} }`)
    }
    // rm -f, because an rm aliased to rm -i (as for root on some Linux
    // distributions) would stop to ask; the later -f wins. cd ./name, because
    // a bare name is looked up in CDPATH before the current folder and could
    // enter another project.
    const zip = `${name}/${name}.zip`
    return `mkdir ${name} && curl -fsSLo ${zip} ${posixQuote(url)} && unzip -q ${zip} && rm -f ${zip} && cd ./${name} && ./gradlew bootRun`
  }
}
