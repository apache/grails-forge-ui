import { describe, expect, it } from 'vitest'

import { OS_NIX, OS_WINDOWS } from '../../utility'
import { CreateCommand } from '../CreateCommand'
import {
  baseUrl,
  commandWith,
  configuration,
  unsafeConfigurations,
} from './configurations'

const command = new CreateCommand(configuration, baseUrl)

const url =
  'https://next-snapshot.grails.org/create/web/com.example.demo?gorm=MONGODB&servlet=TOMCAT&reloading=DEVTOOLS&javaVersion=JDK_25&features=grails-compile-static&features=grails-startup-progress'

describe('ToRunCommand', () => {
  it('downloads, unzips and starts the project in one line on Unix, Linux and macOS', () => {
    expect(command.toRunCommand(OS_NIX)).toBe(
      `command mkdir demo && { curl -fsSLo demo/demo.zip '${url}' && unzip -q demo/demo.zip && rm -f demo/demo.zip || { rm -rf ./demo; false; }; } && cd ./demo && ./gradlew bootRun`
    )
  })

  it('creates the project folder before anything else, bypassing any mkdir alias', () => {
    // unzip asks before replacing a file and exits 0 when told no, unrelated
    // files already in the folder would merge into the project, and a
    // mkdir='mkdir -p' alias would silently accept an existing folder
    expect(command.toRunCommand(OS_NIX)).toMatch(/^command mkdir demo && /)
    expect(command.toRunCommand(OS_WINDOWS)).toMatch(
      /^mkdir 'demo' -ErrorAction Stop \| Out-Null; if \(\$\?\) \{ /
    )
  })

  it('removes the newly created folder if downloading or unzipping fails', () => {
    expect(command.toRunCommand(OS_NIX)).toContain(
      '|| { rm -rf ./demo; false; }; } && cd ./demo'
    )
    expect(command.toRunCommand(OS_WINDOWS)).toContain(
      "finally { if (-not $ok) { Remove-Item -Recurse -Force 'demo' } }; if ($ok) {"
    )
  })

  it('downloads the archive into the new folder, never over a file outside it', () => {
    const nix = command.toRunCommand(OS_NIX)
    const windows = command.toRunCommand(OS_WINDOWS)

    expect(nix).toContain(' -fsSLo demo/demo.zip ')
    // -f outlasts an rm -i alias, which would stop to ask
    expect(nix).toContain(' && rm -f demo/demo.zip ')
    expect(nix).not.toMatch(/[ ']demo\.zip/)
    expect(windows).toContain(" -fsSLo 'demo\\demo.zip' ")
    expect(windows).toContain("Remove-Item 'demo\\demo.zip';")
    expect(windows).not.toMatch(/[ ']demo\.zip/)
  })

  it('enters the project by its path, so CDPATH cannot send cd elsewhere', () => {
    expect(command.toRunCommand(OS_NIX)).toContain(' && cd ./demo && ')
  })

  it('downloads the same archive the Download Zip button does', () => {
    expect(command.toRunCommand(OS_NIX)).toContain(
      `'${command.toUrl('create')}'`
    )
  })

  it('uses PowerShell syntax on Windows, which Windows PowerShell 5.1 can run without &&', () => {
    const windows = command.toRunCommand(OS_WINDOWS)

    expect(windows).toBe(
      `mkdir 'demo' -ErrorAction Stop | Out-Null; if ($?) { $ok = $false; try { curl.exe -fsSLo 'demo\\demo.zip' '${url}'; if ($?) { Expand-Archive -ErrorAction Stop 'demo\\demo.zip' .; $ok = $? } } finally { if (-not $ok) { Remove-Item -Recurse -Force 'demo' } }; if ($ok) { Remove-Item 'demo\\demo.zip'; if ($?) { cd 'demo'; if ($?) { .\\gradlew.bat bootRun } } } }`
    )
    expect(windows).not.toContain('&&')
  })

  it('stops the PowerShell line on any error Expand-Archive reports', () => {
    // Expand-Archive reports some with Write-Error, which leaves $? true
    expect(command.toRunCommand(OS_WINDOWS)).toContain(
      "Expand-Archive -ErrorAction Stop 'demo\\demo.zip' ."
    )
  })

  it('runs each PowerShell step only if the one before it succeeded', () => {
    // A ; alone runs the next statement whatever happened, so after a failed
    // unzip or cd, gradlew.bat would start in the visitor's current folder.
    const windows = command.toRunCommand(OS_WINDOWS)

    expect(windows).toContain("if ($?) { Expand-Archive -ErrorAction Stop 'demo\\demo.zip' .; $ok = $? }")
    expect(windows).toContain("if ($ok) { Remove-Item 'demo\\demo.zip'; if ($?) { cd 'demo'; if ($?) { .\\gradlew.bat bootRun } } }")
  })

  it('gets no Windows command for a name Windows keeps for a device', () => {
    ;['CON', 'nul', 'Aux', 'prn', 'COM1', 'lpt9'].forEach((name) => {
      expect(commandWith({ name }).toRunCommand(OS_WINDOWS)).toBeNull()
      expect(commandWith({ name }).toRunCommand(OS_NIX)).toMatch(
        new RegExp(`^command mkdir ${name} `)
      )
    })
    ;['CONSOLE', 'com10', 'nul_app'].forEach((name) => {
      expect(commandWith({ name }).toRunCommand(OS_WINDOWS)).not.toBeNull()
    })
  })

  it('gets no command until a version gives it a Forge to download from', () => {
    ;['', undefined].forEach((base) => {
      const noHost = new CreateCommand(configuration, base)

      expect(noHost.toRunCommand(OS_NIX)).toBeNull()
      expect(noHost.toRunCommand(OS_WINDOWS)).toBeNull()
    })
  })

  describe('a configuration seeded from a shared link', () => {
    Object.entries(unsafeConfigurations).forEach(([label, overrides]) => {
      it(`gets no command for ${label}`, () => {
        expect(commandWith(overrides).toRunCommand(OS_NIX)).toBeNull()
        expect(commandWith(overrides).toRunCommand(OS_WINDOWS)).toBeNull()
      })
    })

    it('treats missing features as none', () => {
      ;[undefined, null].forEach((features) => {
        expect(commandWith({ features }).toRunCommand(OS_NIX)).toBe(
          commandWith({ features: {} }).toRunCommand(OS_NIX)
        )
      })
    })

    it('still gets a command for every value Forge accepts', () => {
      const accepted = commandWith({
        name: 'My_App-2',
        package: 'org.example_1.app',
        features: { 'spring-boot-starter-security': {}, 'views-json': {} },
      })

      expect(accepted.toRunCommand(OS_NIX)).toContain('cd ./My_App-2 &&')
    })

    it('gets a command for a name starting with a digit or _, as Forge allows', () => {
      ;['1app', '_app'].forEach((name) => {
        expect(commandWith({ name }).toRunCommand(OS_NIX)).toMatch(
          new RegExp(`^command mkdir ${name} && .* && cd ./${name} && `)
        )
        expect(commandWith({ name }).toRunCommand(OS_WINDOWS)).toContain(
          `if ($?) { cd '${name}';`
        )
      })
    })

    it('quotes every path for PowerShell, which reads 0x10 or 1kb as a number', () => {
      ;['0x10', '1kb', '1e3'].forEach((name) => {
        const windows = commandWith({ name }).toRunCommand(OS_WINDOWS)

        expect(windows).toMatch(new RegExp(`^mkdir '${name}' `))
        expect(windows).toContain(`curl.exe -fsSLo '${name}\\${name}.zip' `)
        expect(windows).toContain(
          `Expand-Archive -ErrorAction Stop '${name}\\${name}.zip' .;`
        )
        expect(windows).toContain(`Remove-Item '${name}\\${name}.zip';`)
        expect(windows).toContain(`cd '${name}';`)
      })
    })
  })

  it('keeps a quote in the URL inside the quoted argument on each shell', () => {
    const quoted = commandWith({}, "https://forge.example/it's")

    expect(quoted.toRunCommand(OS_NIX)).toContain(
      `'https://forge.example/it'\\''s/create/`
    )
    expect(quoted.toRunCommand(OS_WINDOWS)).toContain(
      `'https://forge.example/it''s/create/`
    )
  })
})
