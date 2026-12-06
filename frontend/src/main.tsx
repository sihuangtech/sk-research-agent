import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './i18n';
import { identifyPlatform } from './desktop/platform';
import BootError from './components/workspace/BootError';
import './index.css';
import { initializeApi } from './api';

const root = createRoot(document.getElementById('root')!);
Promise.all([initializeApi(), identifyPlatform()])
  .then(() =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((error) => root.render(<BootError error={error} />));
