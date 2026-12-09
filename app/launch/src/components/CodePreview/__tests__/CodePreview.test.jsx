import React, { createRef } from 'react'
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import CodePreview from '../CodePreview'

vi.mock('../../../state/store', () => ({
  useSharableLink: () => '?name=demo',
  useStarterForm: () => ({ gorm: 'HIBERNATE', servlet: 'TOMCAT' }),
}))

const preview = async (showing) => {
  const ref = createRef()
  render(<CodePreview ref={ref} theme="light" onLoad={vi.fn()} />)
  await act(() =>
    ref.current.show(
      { contents: { 'README.md': '# demo', 'empty.txt': '' } },
      showing
    )
  )
  return screen
    .getByRole('button', { name: 'Copy to clipboard', hidden: true })
    .closest('.code-preview.footer-wrapper > div')
}

describe('CodePreview', () => {
  it('offers the link to a file with content', async () => {
    const linkBlock = await preview('README.md')

    expect(linkBlock.className).toBe('')
    expect(linkBlock.hasAttribute('inert')).toBe(false)
  })

  it('takes the faded-out link out of reach while the file has no content', async () => {
    const linkBlock = await preview('empty.txt')

    expect(linkBlock.className).toBe('hidden')
    expect(linkBlock.hasAttribute('inert')).toBe(true)
  })
})
