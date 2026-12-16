import { describe, expect, it } from 'vitest'

import { CreateCommand } from '../CreateCommand'
import {
  commandWith,
  configuration,
  unsafeConfigurations,
} from './configurations'

describe('ToCurl', () => {
  it('downloads the archive Download Zip does', () => {
    const command = commandWith({})

    expect(command.toCurl()).toBe(
      `curl --fail --location --request GET '${command.toUrl('create')}' --output demo.zip`
    )
  })

  it('uses curl.exe and PowerShell quoting on Windows', () => {
    const command = commandWith({}, "https://forge.example/it's")

    expect(command.toCurl('win')).toBe(
      `curl.exe --fail --location --request GET '${command
        .toUrl('create')
        .replace("'", "''")}' --output 'demo.zip'`
    )
  })

  it('gets no Windows line for a name Windows keeps for a device', () => {
    // curl.exe would write con.zip to the console device
    expect(commandWith({ name: 'con' }).toCurl('win')).toBeNull()
    expect(commandWith({ name: 'con' }).toCurl()).toContain('--output con.zip')
  })

  it('stops on an error response instead of saving it as the archive', () => {
    expect(commandWith({}).toCurl()).toMatch(/^curl --fail /)
  })

  it('keeps a quote in the URL inside the quoted argument', () => {
    expect(commandWith({}, "https://forge.example/it's").toCurl()).toContain(
      `'https://forge.example/it'\\''s/create/`
    )
  })

  it('gets no command until a version gives it a Forge to download from', () => {
    expect(new CreateCommand(configuration).toCurl()).toBeNull()
    expect(new CreateCommand(configuration, '').toCurl()).toBeNull()
  })

  it('treats missing features as none', () => {
    ;[undefined, null].forEach((features) => {
      expect(commandWith({ features }).toCurl()).toBe(
        commandWith({ features: {} }).toCurl()
      )
    })
  })

  describe('a configuration seeded from a shared link', () => {
    Object.entries(unsafeConfigurations).forEach(([label, overrides]) => {
      it(`gets no command for ${label}`, () => {
        expect(commandWith(overrides).toCurl()).toBeNull()
        expect(commandWith(overrides).toCurl('win')).toBeNull()
      })
    })
  })
})
