import { createRoot } from 'react-dom/client';
import { createOfficeApi } from './office-api.ts';
import { HotelOffice } from './office.tsx';

createRoot(document.getElementById('root')!).render(<HotelOffice {...createOfficeApi()} />);
