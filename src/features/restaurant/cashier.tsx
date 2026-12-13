import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, CircleAlert, Clipboard, Clock3, ScanLine, Ticket, XCircle, RotateCcw, ShieldCheck, LoaderCircle, Store } from 'lucide-react';
import { Badge, Button, Card, Dialog, FormField, InspectionControls } from '@/components';
import { sampleRefs } from '@/fixtures/shared';
import { cashierStates, cashierStateLabels, cashierFailure, offers, exampleReceipt } from '@/fixtures/restaurant';
import type { CashierState } from '@/fixtures/restaurant';
import { PanelTitle, Receipt, ScreenHeader, SeeAll, Select, useRestaurant } from './common';

export default function Cashier() {
  const { tr, t, profile } = useRestaurant();
  const [params, setParams] = useSearchParams();
  const query = params.get('state') as CashierState | null;
  const state = query && cashierStates.includes(query) ? query : 'idle';
  const [reference, setReference] = useState('');
  const [branch, setBranch] = useState(profile.branches[0].id);
  const [outcome, setOutcome] = useState<CashierState>('valid');
  const [scan, setScan] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pasteHint, setPasteHint] = useState('');
  const [inputError, setInputError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Independent illustrative outcomes: never infer validity from a branch or reference.
  const resultBranch = profile.branches[state === 'ineligible-branch' ? 2 : 0];
  const failure = cashierFailure[state];
  const activeStep = state === 'idle' || state === 'validating' ? 1 : state === 'receipt' ? 3 : 2;

  function change(next: CashierState) {
    setParams(next === 'idle' ? {} : { state: next });
    setConfirm(false);
    setScan(false);
    if (next === 'idle') setInputError(false);
  }
  function reset() {
    setReference('');
    setPasteHint('');
    change('idle');
  }
  async function paste() {
    try {
      setReference(await navigator.clipboard.readText());
      setPasteHint('');
      setInputError(false);
    } catch {
      setPasteHint(tr('Clipboard unavailable. Paste into the field instead.', 'الحافظة غير متاحة. الصق المرجع في الحقل مباشرةً.'));
      inputRef.current?.focus();
    }
  }
  function fillSample() {
    setReference(sampleRefs.voucher);
    setInputError(false);
    setPasteHint('');
  }
  function validate() {
    if (!reference.trim()) {
      setInputError(true);
      inputRef.current?.focus();
      return;
    }
    change(outcome);
  }

  return <div className="rh-cashier rh-stack">
    <ScreenHeader title={tr('Cashier station', 'الكاشير')} subtitle={tr('Check a dining voucher before confirming its use.', 'تحقق من قسيمة المطعم قبل تأكيد استخدامها.')}/>
    <div className="rh-cashier-context">
      <span className="rh-cashier-context-icon"><Store size={22}/></span>
      <div><strong>{t(profile.restaurant)}</strong><span>{t(profile.name)}</span></div>
      <Badge tone="neutral">{tr('Counter workspace', 'واجهة الصندوق')}</Badge>
    </div>
    <div className="rh-cashier-grid">
      <Card className="rh-cashier-main">
        <ol className="rh-steps" aria-label={tr('Cashier stages', 'مراحل التحقق من القسيمة')}>
          {[[1,tr('Reference','المرجع')],[2,tr('Validation','التحقق')],[3,tr('Receipt','الإيصال')]].map(([i,label])=>
            <li key={i} className={Number(i) === activeStep ? 'current' : Number(i) < activeStep ? 'done' : ''} aria-current={i === activeStep ? 'step' : undefined}>
              <span>{Number(i) < activeStep ? <Check size={16}/> : i}</span>{label}
            </li>)}
        </ol>
        <div className="rh-cashier-view" key={state} data-testid="cashier-state" data-state={state}>
          {state === 'idle' && <>
            <div className="rh-cashier-heading rh-entry-heading">
              <h2>{tr('Enter voucher reference', 'أدخل مرجع القسيمة')}</h2>
              <p>{tr('Select the branch and enter the reference on the guest’s voucher.', 'اختر الفرع وأدخل المرجع الظاهر على قسيمة النزيل.')}</p>
            </div>
            <form className="rh-cashier-form" onSubmit={e => { e.preventDefault(); validate(); }}>
              <Select label={tr('Current branch', 'الفرع الحالي')} value={branch} onChange={e => setBranch(e.target.value)}>
                {profile.branches.map(b => <option value={b.id} key={b.id}>{t(b.name)}</option>)}
              </Select>
              <FormField label={tr('Voucher reference', 'مرجع القسيمة')} htmlFor="rh-voucher-input" error={inputError ? tr('Enter a sample reference first.', 'أدخل مرجعاً تجريبياً أولاً.') : undefined}>
                <div className="rh-voucher-input">
                  <input ref={inputRef} id="rh-voucher-input" data-testid="cashier-reference" autoCapitalize="characters" spellCheck={false} dir="ltr" placeholder={sampleRefs.voucher} value={reference} aria-invalid={inputError} onChange={e => { setReference(e.target.value); setInputError(false); }}/>
                  <Button variant="secondary" icon={Clipboard} onClick={paste}>{tr('Paste','لصق')}</Button>
                </div>
              </FormField>
              {pasteHint && <p role="status" className="rh-muted">{pasteHint}</p>}
              <div className="rh-reference-tools">
                <Button variant="ghost" icon={Ticket} onClick={fillSample}>{tr('Use sample reference', 'استخدم المرجع التجريبي')}</Button>
                <Button variant="ghost" icon={ScanLine} onClick={() => setScan(true)}>{tr('Scan preview', 'معاينة المسح')}</Button>
              </div>
              <p id="rh-validation-notice" className="rh-validation-notice"><CircleAlert size={16} aria-hidden="true"/><span>{tr('Sample outcome only. Reference and branch are not verified.', 'نتيجة توضيحية فقط؛ لا يُتحقق من المرجع أو الفرع.')}</span></p>
              <Button size="lg" type="submit" className="rh-full-button" aria-describedby="rh-validation-notice">{tr('Validate voucher', 'تحقق من القسيمة')}</Button>
            </form>
          </>}
          {state === 'validating' && <div className="rh-cashier-heading rh-state-neutral" role="status">
            <span className="rh-large-icon"><LoaderCircle size={30} className="rh-spin"/></span>
            <h2>{tr('Checking voucher…', 'جارٍ التحقق من القسيمة…')}</h2>
            <p>{tr('Example loading state; no validation request is sent.', 'معاينة لحالة التحميل؛ لا يُرسل طلب تحقق.')}</p>
            <Button variant="secondary" onClick={() => change('valid')}>{tr('Open valid example', 'عرض مثال القسيمة الصالحة')}</Button>
            <Button variant="ghost" onClick={reset}>{tr('Back to input', 'العودة إلى الإدخال')}</Button>
          </div>}
          {state === 'valid' && <>
            <div className="rh-cashier-heading rh-state-success">
              <span className="rh-large-icon"><CheckCircle2 size={31}/></span>
              <div className="rh-result-copy">
                <Badge tone="success" dot>{tr('Sample result', 'نتيجة تجريبية')}</Badge>
                <h2>{tr('Voucher valid', 'القسيمة صالحة')}</h2>
                <p>{tr('Ready for review. No voucher has been redeemed.', 'النتيجة جاهزة للمراجعة؛ لم تُستخدم أي قسيمة فعلياً.')}</p>
              </div>
            </div>
            <div className="rh-voucher-ticket">
              <div><span>{tr('Dining discount', 'خصم المطعم')}</span><strong><bdi>{sampleRefs.discountPercent}%</bdi></strong><span>{t(offers[0].title)}</span></div>
              <Ticket size={34} aria-hidden="true"/>
            </div>
            <dl className="rh-details">
              <div><dt>{tr('Voucher reference', 'مرجع القسيمة')}</dt><dd><bdi className="rh-ref">{sampleRefs.voucher}</bdi></dd></div>
              <div><dt>{tr('Issuing hotel', 'الفندق المُصدر')}</dt><dd>{t(profile.name)}</dd></div>
              <div><dt>{tr('Example branch', 'الفرع في المثال')}</dt><dd>{t(resultBranch.name)}</dd></div>
              <div><dt>{tr('Expiry date', 'تاريخ انتهاء الصلاحية')}</dt><dd>{tr('31 Dec 2026', '٣١ ديسمبر ٢٠٢٦')}</dd></div>
            </dl>
            <p className="rh-readable">{t(offers[0].terms)}</p>
            <Button size="lg" className="rh-full-button" icon={Check} onClick={() => setConfirm(true)}>{tr('Review confirmation', 'مراجعة التأكيد')}</Button>
            <Button variant="ghost" onClick={reset}>{tr('Back to input', 'العودة إلى الإدخال')}</Button>
          </>}
          {failure && <>
            <div className={'rh-cashier-heading rh-state-' + failure.tone} role="status">
              <span className="rh-large-icon">{state === 'expired' ? <Clock3 size={31}/> : failure.tone === 'warning' ? <CircleAlert size={31}/> : <XCircle size={31}/>}</span>
              <div className="rh-result-copy">
                <Badge tone={failure.tone}>{tr('Sample result', 'نتيجة تجريبية')}</Badge>
                <h2>{t(cashierStateLabels[state])}</h2>
                <p>{t(failure.detail)}</p>
              </div>
            </div>
            <dl className="rh-details">
              <div><dt>{tr('Example reference', 'المرجع في المثال')}</dt><dd><bdi className="rh-ref">{state === 'not-found' ? 'JW-00000' : sampleRefs.voucher}</bdi></dd></div>
              {state !== 'not-found' && <div><dt>{tr('Example branch', 'الفرع في المثال')}</dt><dd>{t(resultBranch.name)}</dd></div>}
            </dl>
            <div className="rh-guidance">
              <strong>{tr('Next step', 'الخطوة التالية')}</strong><p>{t(failure.guidance)}</p>
              {state === 'ineligible-branch' && <ul>{profile.branches.slice(0,2).map(b => <li key={b.id}>{t(b.name)}</li>)}</ul>}
            </div>
            {state === 'already-redeemed' && <Button variant="secondary" onClick={() => change('receipt')}>{tr('View sample receipt', 'عرض الإيصال التجريبي')}</Button>}
            <Button size="lg" className="rh-full-button" icon={RotateCcw} onClick={reset}>{tr('Check another voucher', 'التحقق من قسيمة أخرى')}</Button>
          </>}
          {state === 'receipt' && <>
            <div className="rh-cashier-heading rh-state-success">
              <span className="rh-large-icon"><CheckCircle2 size={31}/></span>
              <div className="rh-result-copy">
                <Badge tone="success">{tr('Sample confirmation', 'تأكيد تجريبي')}</Badge>
                <h2>{tr('Confirmation reviewed', 'تمت مراجعة التأكيد')}</h2>
                <p>{tr('No redemption was recorded.', 'لم يُسجل استخدام أي قسيمة فعلياً.')}</p>
              </div>
            </div>
            <Receipt receipt={exampleReceipt} sample/>
            <Button size="lg" className="rh-full-button" icon={RotateCcw} onClick={reset}>{tr('Check another voucher', 'التحقق من قسيمة أخرى')}</Button>
          </>}
        </div>
      </Card>
      <aside className="rh-stack rh-cashier-side">
        <Card className="rh-stack rh-cashier-reference">
          <PanelTitle title={tr('Sample dining voucher', 'قسيمة مطعم توضيحية')}/>
          <div className="rh-demo-ref">
            <span>{tr('Reference', 'المرجع')}</span>
            <bdi>{sampleRefs.voucher}</bdi>
            <span><bdi>{sampleRefs.discountPercent}%</bdi> {tr('discount', 'خصم')}</span>
          </div>
          <div className="rh-safety">
            <ShieldCheck size={23}/><div><h3>{tr('Guest privacy', 'خصوصية النزيل')}</h3>
              <p>{tr('Only voucher, issuing hotel and branch details are shown.', 'تظهر فقط بيانات القسيمة والفندق المُصدر والفرع.')}</p>
            </div>
          </div>
          <SeeAll to="/restaurant/redemptions" label={tr('Redemption history', 'سجل استخدام القسائم')}/>
        </Card>
        <InspectionControls>
          <Card className="rh-stack rh-cashier-inspection">
            <PanelTitle title={tr('Example outcomes', 'النتائج التجريبية')} note={tr('Inspect independent screens without changing any records.', 'استعرض الحالات المستقلة دون تغيير أي سجل.')}/>
            <Select label={tr('Displayed state', 'الحالة المعروضة')} data-testid="cashier-state-select" value={state} onChange={e => change(e.target.value as CashierState)}>
              {cashierStates.map(s => <option value={s} key={s}>{t(cashierStateLabels[s])}</option>)}
            </Select>
            {state === 'idle' && <Select label={tr('Validation outcome', 'نتيجة التحقق التجريبية')} value={outcome} onChange={e => setOutcome(e.target.value as CashierState)}>
              {cashierStates.filter(s => s !== 'idle' && s !== 'receipt').map(s => <option key={s} value={s}>{t(cashierStateLabels[s])}</option>)}
            </Select>}
            <p className="rh-muted">{tr('Results are independent of the entered branch and reference.', 'النتائج مستقلة عن الفرع والمرجع المدخلين.')}</p>
          </Card>
        </InspectionControls>
      </aside>
    </div>
    <Dialog open={scan} onClose={() => setScan(false)} title={tr('Scan illustration', 'معاينة مسح الرمز')} description={tr('Illustration only. The camera and QR reader are not used.', 'رسم توضيحي فقط؛ لا تُستخدم الكاميرا أو قارئ رمز QR.')} footer={<Button onClick={() => { fillSample(); setScan(false); }}>{tr('Insert sample reference', 'إدراج المرجع التجريبي')}</Button>}>
      <div className="rh-scan-illustration"><ScanLine size={88} strokeWidth={1.3}/><strong>{tr('Non-scannable illustration', 'رسم غير قابل للمسح')}</strong><bdi>{sampleRefs.voucher}</bdi></div>
    </Dialog>
    <Dialog open={confirm && state === 'valid'} onClose={() => setConfirm(false)} title={tr('Confirm voucher use', 'تأكيد استخدام القسيمة')} description={tr('Review the example below. No voucher will be redeemed.', 'راجع المثال أدناه؛ لن تُستخدم أي قسيمة فعلياً.')} footer={<>
      <Button variant="secondary" onClick={() => setConfirm(false)}>{tr('Cancel', 'إلغاء')}</Button>
      <Button icon={Check} onClick={() => change('receipt')}>{tr('Open sample receipt', 'عرض الإيصال التجريبي')}</Button>
    </>}>
      <dl className="rh-details">
        <div><dt>{tr('Reference', 'المرجع')}</dt><dd><bdi>{sampleRefs.voucher}</bdi></dd></div>
        <div><dt>{tr('Discount', 'الخصم')}</dt><dd><bdi>{sampleRefs.discountPercent}%</bdi></dd></div>
        <div><dt>{tr('Branch', 'الفرع')}</dt><dd>{t(profile.branches[0].name)}</dd></div>
      </dl>
    </Dialog>
  </div>;
}
