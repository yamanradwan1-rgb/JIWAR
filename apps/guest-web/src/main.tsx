import { createRoot } from 'react-dom/client';
import { createGuestApi } from './guest-api.ts';
import { GuestApp } from './guest.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('Missing guest mount');
createRoot(root).render(<GuestApp api={createGuestApi()}/>);
