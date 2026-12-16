import { lazy } from 'react'

export { default as UpgradeButton } from './UpgradeButton'

// Loaded when first opened, with jsdiff, so the main bundle does not carry
// them for every visitor
export const UpgradeDialog = lazy(() => import('./UpgradeDialog'))
