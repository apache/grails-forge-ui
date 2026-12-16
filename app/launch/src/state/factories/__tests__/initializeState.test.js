import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  INITIAL_FORM_DATA_STORAGE_KEY,
  initializeStateFactory,
} from '../initializeState'

// The setters initializeStateFactory calls, and what each was given
const fakeStore = () => {
  const state = {}
  ;[
    'setInitialValues',
    'setName',
    'setPackage',
    'setAppType',
    'setJavaVersion',
    'setGorm',
    'setServlet',
    'setReloading',
    'setFeatures',
  ].forEach((setter) => {
    state[setter] = vi.fn()
  })
  return { getState: () => state, state }
}

const restore = (stored, search = '') => {
  window.sessionStorage.setItem(
    INITIAL_FORM_DATA_STORAGE_KEY,
    JSON.stringify(stored)
  )
  window.history.replaceState({}, '', `/${search}`)
  const store = fakeStore()
  initializeStateFactory({})(store)
  return store.state
}

afterEach(() => {
  window.sessionStorage.clear()
})

describe('initializeStateFactory', () => {
  it('gives the store values of the right type from a malformed stored form', () => {
    const state = restore({
      type: ['WEB'],
      name: 'demo',
      package: 'com.example',
      javaVersion: 25,
      gorm: null,
      features: null,
    })

    expect(state.setFeatures).toHaveBeenCalledWith({})
    expect(state.setAppType).toHaveBeenCalledWith('WEB')
    expect(state.setJavaVersion).toHaveBeenCalledWith('')
    expect(state.setGorm).toHaveBeenCalledWith('')
    expect(state.setName).toHaveBeenCalledWith('demo')
  })

  it('keeps a stored form the app wrote as it was', () => {
    const features = { 'views-json': { name: 'views-json' } }
    const state = restore({
      type: 'REST_API',
      name: 'shop',
      package: 'org.example',
      javaVersion: 'JDK_21',
      gorm: 'MONGODB',
      servlet: 'TOMCAT',
      reloading: 'DEVTOOLS',
      features,
    })

    expect(state.setFeatures).toHaveBeenCalledWith(features)
    expect(state.setAppType).toHaveBeenCalledWith('REST_API')
    expect(state.setJavaVersion).toHaveBeenCalledWith('JDK_21')
    expect(state.setName).toHaveBeenCalledWith('shop')
  })

  it('ignores a stored form of null or another non-object value', () => {
    ;[null, 42, 'unexpected', ['WEB']].forEach((stored) => {
      const state = restore(stored)

      expect(state.setName).toHaveBeenCalledWith('demo')
      expect(state.setPackage).toHaveBeenCalledWith('com.example')
      expect(state.setAppType).toHaveBeenCalledWith('WEB')
      expect(state.setJavaVersion).toHaveBeenCalledWith('')
      expect(state.setFeatures).toHaveBeenCalledWith({})
    })
  })

  it('still takes a shared link over the stored form', () => {
    const state = restore(
      { type: 'WEB', name: 'stored', features: {} },
      '?type=REST_API&name=linked&features=views-json&features=spring-boot-starter-security'
    )

    expect(state.setName).toHaveBeenCalledWith('linked')
    expect(state.setFeatures).toHaveBeenCalledWith({
      'views-json': { name: 'views-json' },
      'spring-boot-starter-security': { name: 'spring-boot-starter-security' },
    })
  })
})
