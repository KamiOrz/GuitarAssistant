import '@fontsource-variable/geist';
import { createRoot } from 'react-dom/client';
import { App, isToolPage } from './App';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Guitar Assistant needs a root element.');
}

const { page, siteRoot } = root.dataset;

createRoot(root).render(
  <App page={page === 'fretboard' || page === 'capo' || isToolPage(page) ? page : 'home'} siteRoot={siteRoot ?? './'} />,
);
