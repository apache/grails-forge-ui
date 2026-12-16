import { describe, expect, it } from 'vitest'

import { OS_NIX, OS_WINDOWS } from '../../utility'
import ToNextSteps from '../creators/ToNextSteps'

describe('ToNextSteps', () => {
  it('returns unzip, cd and run steps for Unix, Linux and macOS', () => {
    expect(ToNextSteps.make('demo', OS_NIX)).toEqual([
      { action: 'Unzip the archive', command: 'unzip demo.zip' },
      { action: 'cd into the project', command: 'cd ./demo' },
      { action: 'Run Application!', command: './gradlew bootRun' },
    ])
  })

  it('returns PowerShell unzip, cd and run steps for Windows', () => {
    expect(ToNextSteps.make('demo', OS_WINDOWS)).toEqual([
      { action: 'Unzip the archive', command: "Expand-Archive 'demo.zip' ." },
      { action: 'cd into the project', command: "cd 'demo'" },
      { action: 'Run Application!', command: '.\\gradlew.bat bootRun' },
    ])
  })

  it('quotes numeric-looking names on Windows so PowerShell does not parse them as numbers', () => {
    expect(ToNextSteps.make('1kb', OS_WINDOWS)).toEqual([
      { action: 'Unzip the archive', command: "Expand-Archive '1kb.zip' ." },
      { action: 'cd into the project', command: "cd '1kb'" },
      { action: 'Run Application!', command: '.\\gradlew.bat bootRun' },
    ])
  })

  it('returns null for an unsafe name', () => {
    expect(ToNextSteps.make("demo';touch pwned;'", OS_NIX)).toBeNull()
    expect(ToNextSteps.make("demo';touch pwned;'", OS_WINDOWS)).toBeNull()
  })

  it('returns null on Windows for a device name, while still returning Unix steps', () => {
    expect(ToNextSteps.make('con', OS_WINDOWS)).toBeNull()
    expect(ToNextSteps.make('con', OS_NIX)).toEqual([
      { action: 'Unzip the archive', command: 'unzip con.zip' },
      { action: 'cd into the project', command: 'cd ./con' },
      { action: 'Run Application!', command: './gradlew bootRun' },
    ])
  })
})
