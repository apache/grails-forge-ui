import _ from 'lodash'

export const OS_NIX = '*nix'
export const OS_WINDOWS = 'win'

export const osOpts = [
  { value: '*nix', label: 'Unix/Linux/macOS' },
  { value: 'win', label: 'Windows' },
]

export const guessOs = () => {
  const { appVersion } = window.navigator
  if (appVersion.indexOf('Linux') !== -1) return OS_NIX
  if (appVersion.indexOf('Mac') !== -1) return OS_NIX
  if (appVersion.indexOf('X11') !== -1) return OS_NIX
  if (appVersion.indexOf('Win') !== -1) return OS_WINDOWS
  return ''
}

export const smartSetState =
  (newData, comparator = _.isEqual) =>
  (oldData) => {
    if (comparator(oldData, newData)) {
      return oldData
    }
    return newData
  }

export const capitalize = (s) => {
  if (typeof s !== 'string') return ''
  const results = s.toLowerCase().split(/[_-]/gi)
  return results.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')
}

export const downloadBlob = (blob, name = 'file.txt') => {
  var url = window.URL.createObjectURL(blob)
  var a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a) // we need to append the element to the dom -> otherwise it will not work in firefox
  a.click()
}

export const debounceResponse =
  (start, atLeast = 700) =>
  (response) => {
    const end = Date.now()
    const diff = end - start
    return new Promise((r) => {
      setTimeout(() => {
        r(response)
      }, Math.max(atLeast - diff, 0))
    })
  }

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export const takeAtLeast = async (fn, atLeast = 1000) => {
  const start = Date.now()
  let results, error

  try {
    results = await fn()
  } catch (err) {
    error = err
  }
  const end = Date.now()
  const minWait = atLeast - (end - start)
  if (minWait > 0) {
    await wait(minWait)
  }
  if (error) throw error
  return results
}

export const makeNodeTree = (data) => {
  let nodes = {}
  let obj = data
  let node = nodes
  let keys = Object.keys(obj)
  for (let k = 0; k < keys.length; k++) {
    let key = keys[k]
    let folders = key.split('/')
    let rootNode = node
    for (let i = 0; i < folders.length; i++) {
      if (i === folders.length - 1) {
        node[folders[i]] = obj[key]
      } else {
        node[folders[i]] = node[folders[i]] || {}
        node = node[folders[i]]
      }
    }
    node = rootNode
  }
  return nodes
}

export const responseHandler =
  (type = 'json') =>
  (response) => {
    if (!response.ok) {
      throw response
    }
    return response[type]()
  }

// Resolves once the text is on the clipboard and rejects when it isn't: the
// browser can deny the Clipboard API, and execCommand returns false (or, where
// it is missing, throws) when it copies nothing
export const copyToClipboard = async (str) => {
  if (window.navigator.clipboard) {
    return window.navigator.clipboard.writeText(str)
  }

  const previousFocus = document.activeElement
  // Append inside an open dialog when there is one: MUI's focus trap pulls
  // focus back from elements outside the dialog before execCommand runs
  const container =
    previousFocus?.closest?.('[role="dialog"]') ||
    previousFocus?.querySelector?.('[role="dialog"]') ||
    document.body
  const el = document.createElement('textarea')
  el.value = str
  el.setAttribute('readonly', '')
  el.style.position = 'absolute'
  el.style.left = '-9999px'
  container.appendChild(el)
  let copied = false
  try {
    el.focus()
    el.select()
    copied = document.execCommand('Copy')
  } catch (error) {
    copied = false
  } finally {
    container.removeChild(el)
    if (previousFocus && typeof previousFocus.focus === 'function') {
      previousFocus.focus()
    }
  }
  if (!copied) {
    throw new Error('The browser copied nothing to the clipboard')
  }
}
