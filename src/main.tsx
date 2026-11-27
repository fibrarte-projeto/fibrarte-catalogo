import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { DevelopmentPreview } from './components/DevelopmentPreview';
import '@fontsource/crimson-pro/latin-700.css';
import '@fontsource/courier-prime/latin-400.css';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DevelopmentPreview><App /></DevelopmentPreview>
  </React.StrictMode>
);

