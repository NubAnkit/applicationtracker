import { createContext, useContext } from 'react'
import type { Settings } from './types'

// Settings for components that need them (e.g. new-application defaults).
export const SettingsContext = createContext<Settings | null>(null)
export const useSettings = () => useContext(SettingsContext)
