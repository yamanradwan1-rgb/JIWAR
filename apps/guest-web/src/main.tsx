import { createRoot } from 'react-dom/client';
import { createGuestApi } from './guest-api.ts';
import { GuestApp } from './guest.tsx';
import { createNoticeWatch } from '../../../packages/api-client/src/notice-watch.ts';

const updates = document.querySelector('meta[name="jiwar-service-updates"][content="v1"]')
  ? createNoticeWatch('guest') : undefined;
const dining = !!document.querySelector('meta[name="jiwar-hotel-dining"][content="lab-v1"]');
const root = document.getElementById('root');
if (!root) throw new Error('Missing guest mount');
createRoot(root).render(<GuestApp api={createGuestApi(fetch, updates, dining)}/>);
