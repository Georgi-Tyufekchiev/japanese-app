import { create } from 'zustand';

interface NavigationPanel {
  /** iPad: the side panel beside the tabs (kept per device in user.db `device_state`). */
  sidebarOpen: boolean;
  /** Whether the stored choice has been read; until then the panel is open, as it is by default. */
  sidebarLoaded: boolean;
  /** Sets the panel, e.g. the stored choice at launch (`loaded`). */
  setSidebarOpen: (open: boolean) => void;
  /** iPhone: the slide-over drawer above the tab bar; always starts closed. */
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
}

/** Whether the navigation panel is showing; the menu button in the tabs' headers toggles it. */
export const useNavStore = create<NavigationPanel>()((set) => ({
  sidebarOpen: true,
  sidebarLoaded: false,
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen, sidebarLoaded: true }),
  drawerOpen: false,
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
}));
