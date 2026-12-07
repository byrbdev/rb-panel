import { lazy } from 'react';
import { Navigate, createBrowserRouter, type RouteObject } from 'react-router';
import Loadable from '../layouts/full/shared/loadable/Loadable';
import RouteError from '../views/error/RouteError';

const FullLayout = Loadable(lazy(() => import('../layouts/full/FullLayout')));
const BlankLayout = Loadable(lazy(() => import('../layouts/blank/BlankLayout')));

const Dashboard = Loadable(lazy(() => import('../pages/Dashboard')));
const Sales = Loadable(lazy(() => import('../pages/Sales')));
const Tools = Loadable(lazy(() => import('../pages/Tools')));
const Users = Loadable(lazy(() => import('../pages/Users')));
const Reports = Loadable(lazy(() => import('../pages/Reports')));
const Settings = Loadable(lazy(() => import('../pages/Settings')));
const NotFound = Loadable(lazy(() => import('../pages/NotFound')));

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <FullLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'sales', element: <Sales /> },
      { path: 'tools', element: <Tools /> },
      { path: 'users', element: <Users /> },
      { path: 'reports', element: <Reports /> },
      { path: 'settings', element: <Settings /> },
    ],
  },
  {
    path: '/',
    element: <BlankLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '404', element: <NotFound /> },
      { path: '*', element: <Navigate to="/404" replace /> },
    ],
  },
];

// Aplikasi dilayani di bawah /app (lihat next.config.ts & ui/vite.config.ts).
const router = createBrowserRouter(routes, { basename: '/app' });
export default router;
