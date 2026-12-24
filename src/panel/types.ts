import type { WeraApi } from '../shared/api';
import type { Settings } from '../shared/settings';
import type { HideChoice } from './Launcher';
import type { AddRequest } from './JobViews';
import type { PanelPageState } from './usePanelPage';

export interface PanelProps {
  api: WeraApi | null;
  page: PanelPageState;
  settings: Settings;
  setSettings: (p: Partial<Settings>) => void;
  tabId: number | null;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Asked to fill (toolbar shortcut, right-click menu) before the panel was ready. */
  fillRequest: number;
  /** Goes up each time "Tailor resume" is pressed on the page. */
  tailorRequest?: number;
  /** The right-click menu's "Add a job to Wera": open the form to add one by hand (#316). */
  addRequest?: AddRequest;
  onSignedIn: () => void;
  onSignedOut: () => void;
  /** Wera goes from this page; how says which way the user chose (the tab's x is 'visit'). */
  onHideSite: (how?: HideChoice) => void;
  /** A wide window: the panel is a sidebar the page makes room for, flush with the edge. */
  docked?: boolean;
}
