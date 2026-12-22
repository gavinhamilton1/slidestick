import './ui/style.css';
import { startApp } from './ui/app';
import { listenForInstall, saveForOffline } from './ui/pwa';

listenForInstall();
saveForOffline('../');
startApp(document.querySelector<HTMLElement>('#app')!);
