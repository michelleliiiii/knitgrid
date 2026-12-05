import type { ReactNode } from 'react';
import { UpdatePrompt } from '../../pwa/UpdatePrompt';
import { DesignPage } from '../design/DesignPage';
import { KnitPage } from '../knit/KnitPage';
import { LibraryPage } from '../library/LibraryPage';
import { SettingsPage } from '../settings/SettingsPage';
import { NavBar } from './NavBar';
import type { Tab } from './routes';
import { useTab } from './useTab';

const PAGES: Record<Tab, () => ReactNode> = {
  library: LibraryPage,
  design: DesignPage,
  knit: KnitPage,
  settings: SettingsPage,
};

export function App() {
  const [tab, setTab] = useTab();
  const CurrentPage = PAGES[tab];
  return (
    <div className="kg-shell">
      <main className="kg-main">
        <CurrentPage />
      </main>
      <NavBar current={tab} onSelect={setTab} />
      <UpdatePrompt />
    </div>
  );
}
