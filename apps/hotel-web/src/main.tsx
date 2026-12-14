import { createRoot } from 'react-dom/client';
import { createOfficeApi } from './office-api.ts';
import { HotelOffice } from './office.tsx';
import { createNoticeWatch } from '../../../packages/api-client/src/notice-watch.ts';

const updates = document.querySelector('meta[name="jiwar-service-updates"][content="v1"]')
  ? createNoticeWatch('staff') : undefined;
createRoot(document.getElementById('root')!).render(<HotelOffice {...createOfficeApi(fetch, updates)} />);
