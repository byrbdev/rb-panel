import { FC } from 'react';
import { Outlet } from 'react-router';
import Sidebar from './vertical/sidebar/Sidebar';
import Header from './vertical/header/Header';
import { AuthProvider } from 'src/components/provider/auth-provider';
import { LiveBridge } from 'src/components/provider/live-bridge';

const FullLayout: FC = () => (
  <AuthProvider>
    <LiveBridge />
    <div className="flex w-full min-h-screen">
      <div className="page-wrapper flex w-full">
        <div className="xl:block hidden">
          <Sidebar />
        </div>
        <div className="body-wrapper w-full min-w-0 bg-white dark:bg-dark">
          <Header />
          <div className="container mx-auto px-4 pt-5 pb-[max(4rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-8 sm:pb-16">
            <main className="grow">
              <Outlet />
            </main>
          </div>
        </div>
      </div>
    </div>
  </AuthProvider>
);

export default FullLayout;
