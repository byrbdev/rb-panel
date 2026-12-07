import { RouterProvider } from 'react-router';
import router from './routes/Router';
import { ThemeProvider } from './components/provider/theme-provider';
import { FeedbackProvider } from './components/shared/Feedback';
import { TooltipProvider } from './components/ui/tooltip';

function App() {
  return (
    <ThemeProvider defaultTheme="light" storageKey="rb-panel-theme">
      <TooltipProvider>
        <FeedbackProvider>
          <RouterProvider router={router} />
        </FeedbackProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}

export default App;
