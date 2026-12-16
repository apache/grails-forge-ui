import { vi } from 'vitest'

// Importing the store starts a version-feed request. Keep its response from
// overwriting test fixtures later; tests seed their own available versions.
// SDK tests exercise the real loader separately with a mocked fetch.
vi.mock('./state/factories/versionLoader', () => ({
  loadVersions: async () => [],
}))
