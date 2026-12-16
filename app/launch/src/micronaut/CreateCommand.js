import { isShellSafe } from './creators/shellSafety'
import ToCli from './creators/ToCli'
import ToCurl from './creators/ToCurl'
import ToRunCommand from './creators/ToRunCommand'
import ToUrl from './creators/ToUrl'

export class CreateCommand {
  constructor(
    { type, javaVersion, servlet, gorm, reloading, name, package: _package, features },
    baseUrl = ''
  ) {
    this.type = type
    this.javaVersion = javaVersion
    this.name = name
    this.gorm = gorm
    this.servlet = servlet
    this.reloading = reloading
    this.package = _package
    this.features = features
    this.baseUrl = baseUrl
  }

  applicationName() {
    return `${this.package}.${this.name}`
  }

  // Whether every value can go into a shell command: toCli, toCurl and
  // toRunCommand give null when it cannot
  isShellSafe() {
    return isShellSafe(this)
  }

  toUrl(prefix) {
    return ToUrl.make(this, prefix)
  }

  toCli(os) {
    return ToCli.make(this, os)
  }

  toCurl(os) {
    return ToCurl.make(this, os)
  }

  toRunCommand(os) {
    return ToRunCommand.make(this, os)
  }
}
