import { create } from 'zustand';
import { configureHttpAuth } from '../api/http.js';
import * as authApi from '../api/authApi.js';
import * as userApi from '../api/userApi.js';
import { useChatStore } from './useChatStore.js';

const FALLBACK_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
];

export const useAuthStore = create((set, get) => ({
  user: null,
  accessToken: null,
  isAuthChecking: true,
  languages: FALLBACK_LANGUAGES,

  setSession: (user, accessToken) => set({ user, accessToken }),

  clearSession: () => {
    useChatStore.getState().resetChatState();
    set({ user: null, accessToken: null });
  },

  loadLanguages: async () => {
    try {
      const languages = await authApi.fetchSupportedLanguages();
      if (Array.isArray(languages) && languages.length > 0) {
        set({ languages });
      }
    } catch {
      // Keep fallback list if backend is offline during initial render
    }
  },

  initializeAuth: async () => {
    set({ isAuthChecking: true });
    try {
      const data = await authApi.refreshSession();
      set({ user: data.user, accessToken: data.accessToken, isAuthChecking: false });
    } catch {
      set({ user: null, accessToken: null, isAuthChecking: false });
    }
  },

  register: async (payload) => {
    const data = await authApi.registerUser(payload);
    set({ user: data.user, accessToken: data.accessToken });
    return data.user;
  },

  login: async (payload) => {
    const data = await authApi.loginUser(payload);
    set({ user: data.user, accessToken: data.accessToken });
    return data.user;
  },

  logout: async () => {
    try {
      await authApi.logoutUser();
    } finally {
      get().clearSession();
    }
  },

  updateProfile: async (payload) => {
    const updatedUser = await userApi.updateMyProfile(payload);
    set({ user: updatedUser });
    return updatedUser;
  },
}));

configureHttpAuth({
  getAccessToken: () => useAuthStore.getState().accessToken,
  onSessionRefreshed: (user, accessToken) => useAuthStore.getState().setSession(user, accessToken),
  onSessionExpired: () => useAuthStore.getState().clearSession(),
});
