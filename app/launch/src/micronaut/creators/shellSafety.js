import { OS_WINDOWS } from '../../utility'

// The form can be seeded from a shared link, so nothing reaches a command a
// visitor pastes into a shell unless it is a value Forge itself would accept:
// these match the application names, packages and options Forge generates.
// Forge takes letters, digits, _ and - in a name; one starting with - would be
// read as an option by unzip and cd, so it gets no command.
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_-]*$/
const PACKAGE = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/
const FEATURE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const TYPE = /^[A-Za-z0-9_]+$/
const OPTION = /^[A-Za-z0-9_]*$/

// A regex test coerces what it is given, and ["WEB"] reads as WEB, so a value
// must be a string before it can pass one; the commands then use it as one
const matches = (pattern, value) =>
  typeof value === 'string' && pattern.test(value)

// Whether a project name can go into a shell command on its own, as the next
// steps after a download put it
export const isShellSafeName = (name) => matches(NAME, name)

// Whether every value of the configuration can go into a shell command
export const isShellSafe = (createCommand) => {
  const { name, type, gorm, servlet, reloading, javaVersion, features } =
    createCommand
  return (
    matches(NAME, name) &&
    matches(PACKAGE, createCommand.package) &&
    // The type is part of the URL's path; an option left empty is left out
    matches(TYPE, type) &&
    [gorm, servlet, reloading, javaVersion].every(
      (option) => option == null || matches(OPTION, option)
    ) &&
    (features == null ||
      (typeof features === 'object' &&
        !Array.isArray(features) &&
        Object.keys(features).every((feature) => FEATURE.test(feature))))
  )
}

// Names Windows keeps for devices, in any case and with any extension: no
// file or folder there can have one, so con.zip or a folder named nul can't
// be written
const WINDOWS_RESERVED = /^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])$/i

export const isWindowsReservedName = (name) =>
  typeof name === 'string' && WINDOWS_RESERVED.test(name)

// Why a project name alone cannot be put into a shell command (a key of
// messages.commands), or null when it can
export const nameProblem = (name, os) => {
  if (!isShellSafeName(name)) {
    return 'unsafe'
  }
  if (os === OS_WINDOWS && isWindowsReservedName(name)) {
    return 'windowsReserved'
  }
  return null
}

// Why a configuration cannot be turned into a shell command (a key of
// messages.commands), or null when it can. Shared by the creators and the
// dialogs so they agree on the guard order and never guess a reason.
export const commandProblem = (
  createCommand,
  os,
  { requireHost = true } = {}
) => {
  if (requireHost && !createCommand.baseUrl) {
    return 'noVersion'
  }
  if (!isShellSafe(createCommand)) {
    return 'unsafe'
  }
  if (os === OS_WINDOWS && isWindowsReservedName(createCommand.name)) {
    return 'windowsReserved'
  }
  return null
}

// POSIX shells: nothing inside single quotes is special but the quote itself
export const posixQuote = (value) => `'${value.replace(/'/g, `'\\''`)}'`

// PowerShell: single-quoted strings expand nothing, and '' is a literal quote
export const powerShellQuote = (value) => `'${value.replace(/'/g, `''`)}'`
