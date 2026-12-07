import { useEffect, useState } from 'react';
import { IconMenu2, IconMoon, IconSun } from '@tabler/icons-react';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import FullLogo from '../../shared/logo/FullLogo';
import Profile from './Profile';
import { LiveDot } from 'src/components/shared/LiveDot';
import SidebarLayout from '../sidebar/Sidebar';
import { useTheme } from 'src/components/provider/theme-provider';
import { Sheet, SheetContent, SheetTitle } from 'src/components/ui/sheet';

const Header = () => {
  const { theme, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const onResize = () => window.innerWidth > 1279 && setIsOpen(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const dark = theme === 'dark';

  return (
    <>
      <header className="sticky top-0 z-[2] border-b border-border bg-white dark:bg-dark">
        <nav className="flex h-[52px] !max-w-full items-center justify-between rounded-none bg-transparent px-6 py-0">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Buka menu"
            className="flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-lightprimary hover:text-primary xl:hidden"
          >
            <IconMenu2 size={20} />
          </button>

          <div className="hidden xl:block" />

          <div className="block xl:hidden">
            <FullLogo />
          </div>

          <div className="flex items-center gap-1">
            <LiveDot />
            <button
              type="button"
              onClick={() => setTheme(dark ? 'light' : 'dark')}
              aria-label={dark ? 'Mode terang' : 'Mode gelap'}
              className="flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-lightprimary hover:text-primary dark:text-muted-foreground"
            >
              {dark ? <IconSun size={20} /> : <IconMoon size={20} />}
            </button>
            <Profile />
          </div>
        </nav>
      </header>

      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent side="left" className="w-64 p-0">
          <VisuallyHidden>
            <SheetTitle>Menu</SheetTitle>
          </VisuallyHidden>
          <SidebarLayout onClose={() => setIsOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
};

export default Header;
