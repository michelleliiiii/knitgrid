import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DesignIcon, KnitIcon, LibraryIcon, SettingsIcon } from '../components/icons';
import { TABS, type Tab } from './routes';

const ICONS: Record<Tab, () => ReactNode> = {
  library: LibraryIcon,
  design: DesignIcon,
  knit: KnitIcon,
  settings: SettingsIcon,
};

interface Props {
  current: Tab;
  onSelect: (tab: Tab) => void;
}

/** Bottom tab bar on phones, left sidebar on wide screens (plan 7.1). Same markup; CSS decides. */
export function NavBar({ current, onSelect }: Props) {
  const { t } = useTranslation();
  return (
    <nav className="kg-nav" aria-label={t('nav.mainLabel')}>
      <div className="kg-nav__brand">{t('app.name')}</div>
      <ul className="kg-nav__list">
        {TABS.map((tab) => {
          const TabIcon = ICONS[tab];
          const active = tab === current;
          return (
            <li key={tab}>
              <button
                type="button"
                className="kg-nav__item"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelect(tab)}
              >
                <TabIcon />
                <span className="kg-nav__label">{t(`nav.${tab}`)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
