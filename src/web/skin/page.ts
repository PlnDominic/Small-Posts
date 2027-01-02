// The skin and face test page: the panel in skin.html around the picture.
import './viewer.css';
import { start } from './viewer';

start().catch((e: unknown) => { console.error(e); document.getElementById('state')!.textContent = 'The test scene could not start on this phone.'; });
