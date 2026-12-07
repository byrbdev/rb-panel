import type { Icon } from '@tabler/icons-react';
import { IconFileAnalytics, IconLayoutDashboard, IconReceipt2, IconSettings, IconTool, IconUsers } from '@tabler/icons-react';

export interface NavItem {
  name: string;
  url: string;
  icon: Icon;
}
export interface NavSection {
  heading: string;
  items: NavItem[];
}

// Url relatif terhadap basename "/app".
export const NAV: NavSection[] = [
  {
    heading: 'Menu',
    items: [
      { name: 'Dashboard', url: '/', icon: IconLayoutDashboard },
      { name: 'Sales', url: '/sales', icon: IconReceipt2 },
      { name: 'Tools', url: '/tools', icon: IconTool },
      { name: 'User', url: '/users', icon: IconUsers },
      { name: 'Laporan', url: '/reports', icon: IconFileAnalytics },
    ],
  },
  { heading: 'Admin', items: [{ name: 'Setting', url: '/settings', icon: IconSettings }] },
];
