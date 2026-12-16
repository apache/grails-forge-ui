import { describe, expect, it } from 'vitest'

import { OS_NIX, OS_WINDOWS } from '../../utility'
import { commandWith, unsafeConfigurations } from './configurations'

describe('ToCli', () => {
  it('creates the application with its options and features', () => {
    expect(commandWith({}).toCli()).toBe(
      'grails-forge-cli create-app --servlet=tomcat --jdk=25 --gorm=mongodb --reloading=devtools --features=grails-compile-static,grails-startup-progress com.example.demo'
    )
  })

  it('keeps the case of the application name and package while lowercasing options', () => {
    expect(
      commandWith({ name: 'My_App-2', package: 'com.Example' }).toCli()
    ).toBe(
      'grails-forge-cli create-app --servlet=tomcat --jdk=25 --gorm=mongodb --reloading=devtools --features=grails-compile-static,grails-startup-progress com.Example.My_App-2'
    )
  })

  it('treats missing features as none', () => {
    ;[undefined, null].forEach((features) => {
      expect(commandWith({ features }).toCli()).toBe(
        commandWith({ features: {} }).toCli()
      )
    })
  })

  it('gets no Windows command for a name Windows keeps for a device', () => {
    expect(commandWith({ name: 'con' }).toCli(OS_WINDOWS)).toBeNull()
    expect(commandWith({ name: 'con' }).toCli(OS_NIX)).toContain(
      'com.example.con'
    )
  })

  describe('a configuration seeded from a shared link', () => {
    Object.entries(unsafeConfigurations).forEach(([label, overrides]) => {
      it(`gets no command for ${label}`, () => {
        expect(commandWith(overrides).toCli()).toBeNull()
      })
    })
  })
})
