import { create } from 'zustand';

interface UiState {
  sidebarCollapsed: boolean;
  minimalFocusMode: boolean;
  commandPaletteOpen: boolean;
  mobileNavOpen: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleMinimalFocusMode: () => void;
  setMinimalFocusMode: (enabled: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  minimalFocusMode: false,
  commandPaletteOpen: false,
  mobileNavOpen: false,
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  toggleMinimalFocusMode: () =>
    set((state) => ({ minimalFocusMode: !state.minimalFocusMode })),
  setMinimalFocusMode: (enabled) => set({ minimalFocusMode: enabled }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
}));
