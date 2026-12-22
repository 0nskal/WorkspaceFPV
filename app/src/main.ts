import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import '@fontsource/ibm-plex-sans/latin-ext-400.css';
import '@fontsource/ibm-plex-sans/latin-ext-500.css';
import '@fontsource/ibm-plex-sans/latin-ext-600.css';
import '@fontsource/ibm-plex-sans/latin-ext-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-ext-400.css';
import '@fontsource/ibm-plex-mono/latin-ext-500.css';
import './ui/styles.css';
import { createApp } from './app';
import './ui/soft.css'; // after the screens' own stylesheets: rounded panels, pills, round slider thumbs
import './ui/v1.css'; // 1.0 layout layer: Betaflight-like panels and form rows
import './ui/theme.css'; // 2.0 design layer: light/dark tokens, shell, new screens
import './ui/legacy-theme.css'; // 2.0 look for the tabs not rebuilt yet (wins over the legacy layers)
import './ui/learn-art.css'; // visual learning diagrams across tabs
import './ui/assistant.css'; // 2.0 assistant panel and the "what does it do" hints (last)
import './ui/mobile.css'; // phone layout: bottom tab bar, sheet, one-line save bars (after everything it adjusts)
import { migrateLegacyStorage } from './migrate-storage';

migrateLegacyStorage(); // before anything reads settings / language

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app');
createApp(root);
