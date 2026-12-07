import { Link } from 'react-router';
import { IconLogout, IconSettings } from '@tabler/icons-react';
import profileimg from 'src/assets/images/profile/user-1.jpg';
import { Button } from 'src/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from 'src/components/ui/dropdown-menu';
import { post } from 'src/lib/api';
import { useAuth } from 'src/components/provider/auth-provider';

const Profile = () => {
  const { username } = useAuth();

  const logout = async () => {
    try {
      await post('/api/auth/logout');
    } finally {
      window.location.href = '/signin';
    }
  };

  return (
    <div className="relative ps-1 shrink-0 sm:ps-4">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Menu akun" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full hover:bg-lightprimary">
            <img src={profileimg} alt="" height="32" width="32" className="rounded-full" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[min(240px,calc(100vw-1.5rem))] rounded-sm pb-4 pt-3">
          <div className="px-4 pb-2">
            <p className="text-xs text-muted-foreground">Masuk sebagai</p>
            <p className="font-medium text-foreground" data-testid="profile-username">
              {username}
            </p>
          </div>
          <DropdownMenuSeparator className="my-1" />
          <DropdownMenuItem asChild className="px-4 py-2 cursor-pointer">
            <Link to="/settings" className="flex items-center gap-3 text-muted-foreground">
              <IconSettings size={18} /> Setting
            </Link>
          </DropdownMenuItem>
          <div className="px-4 pt-2">
            <Button variant="outline" className="w-full rounded-md" onClick={logout}>
              <IconLogout size={16} /> Keluar
            </Button>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

export default Profile;
