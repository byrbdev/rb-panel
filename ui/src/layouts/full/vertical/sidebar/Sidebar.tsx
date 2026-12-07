import SimpleBar from 'simplebar-react';
import { Link, useLocation } from 'react-router';
import { AMLogo, AMMenu, AMMenuItem, AMSidebar } from 'tailwind-sidebar';
import 'tailwind-sidebar/styles.css';
import FullLogo from '../../shared/logo/FullLogo';
import { useTheme } from 'src/components/provider/theme-provider';
import { NAV } from './sidebaritems';

const SidebarLayout = ({ onClose }: { onClose?: () => void }) => {
  const { pathname } = useLocation();
  const { theme } = useTheme();
  const mode = theme === 'light' || theme === 'dark' ? theme : undefined;

  return (
    <AMSidebar
      collapsible="none"
      animation={true}
      showProfile={false}
      width={'270px'}
      showTrigger={false}
      mode={mode}
      className="fixed left-0 top-0 border border-border dark:border-border bg-sidebar dark:bg-sidebar z-10 h-screen"
    >
      <div className="px-6 flex items-center brand-logo overflow-hidden">
        <AMLogo component={Link} href="/" img="">
          <FullLogo />
        </AMLogo>
      </div>

      <SimpleBar className="h-[calc(100vh-100px)]">
        <div className="px-6">
          {NAV.map((section) => (
            <div key={section.heading} className="mb-3">
              <div className="mb-1">
                <AMMenu
                  subHeading={section.heading}
                  ClassName="hide-menu leading-21 text-sidebar-foreground font-bold uppercase text-xs dark:text-sidebar-foreground"
                />
              </div>
              {section.items.map((item) => {
                const selected = item.url === '/' ? pathname === '/' : pathname.startsWith(item.url);
                const Ico = item.icon;
                return (
                  <div key={item.url} onClick={onClose}>
                    <AMMenuItem
                      icon={<Ico size={21} />}
                      isSelected={selected}
                      link={item.url}
                      component={Link}
                      className="mt-0.5 text-sidebar-foreground dark:text-sidebar-foreground"
                    >
                      <span className="truncate flex-1">{item.name}</span>
                    </AMMenuItem>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </SimpleBar>
    </AMSidebar>
  );
};

export default SidebarLayout;
