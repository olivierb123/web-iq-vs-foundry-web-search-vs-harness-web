import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { FluentProvider } from '@fluentui/react-components';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import { App } from './App';
import { WorkbenchProvider } from './WorkbenchProvider';
import { theme } from './theme';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('The application root is missing.');

createRoot(root).render(
  <StrictMode>
    <FluentProvider theme={theme} className="app-provider">
      <BrowserRouter>
        <WorkbenchProvider><App /></WorkbenchProvider>
      </BrowserRouter>
    </FluentProvider>
  </StrictMode>,
);