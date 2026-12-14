import { createRoot } from 'react-dom/client';
import { createOfficeApi } from './office-api.ts';
import { HotelOffice } from './office.tsx';
import { createNoticeWatch } from '../../../packages/api-client/src/notice-watch.ts';

const updates = document.querySelector('meta[name="jiwar-service-updates"][content="v1"]')
  ? createNoticeWatch('staff') : undefined;
const followUp = !!document.querySelector('meta[name="jiwar-service-follow-up"][content="lab-v1"]');
const dining = !!document.querySelector('meta[name="jiwar-hotel-dining"][content="lab-v1"]');
createRoot(document.getElementById('root')!).render(<HotelOffice {...createOfficeApi(fetch, updates, followUp, dining)} />);
