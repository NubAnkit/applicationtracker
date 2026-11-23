import { createContext, useContext } from 'react'
import type { Profile } from './types'

// The picked profile, for components that need personal settings (e.g. new-application defaults).
export const ProfileContext = createContext<Profile | null>(null)
export const useProfile = () => useContext(ProfileContext)
