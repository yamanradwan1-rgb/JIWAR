import { useLayoutEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BrandMark, LanguageSwitcher, LegalFooterLinks, ThemeSwitcher } from '@/components';
import { useLocale } from '@/app/providers';
import { localized as l } from '@/i18n/shared';
import { AssetCreditsContent } from './asset-credits';

const sections = [
  {
    title: l('Purpose and independence', 'الغرض والاستقلالية'),
    body: l('JIWAR is an independent hospitality concept prepared for a private presentation to Hilton Dead Sea Resort & Spa as a prospective client. It is not affiliated with, endorsed by, or operated by Hilton. Serein Dead Sea Resort, Maison Noura, their partners and the example operational records are fictional. Identified photographs and facility references depict the actual property where noted; they do not establish a commercial relationship.', 'جِوار تصوّر مستقل للضيافة أُعدّ لعرض خاص أمام إدارة منتجع وسبا هيلتون البحر الميت بوصفه عميلاً محتملاً. لا يرتبط جِوار بهيلتون ولا يحظى باعتمادها ولا تديره. منتجع سيرين البحر الميت وميزون نورا وشركاؤهما والسجلات التشغيلية المعروضة افتراضية. الصور والإشارات المحددة للمرافق الحقيقية تعرّف بالفندق ولا تثبت وجود علاقة تجارية.'),
  },
  {
    title: l('Operational limits', 'حدود التشغيل'),
    body: l('The current version is an interactive presentation, not a connected hotel operating system. Room access and QR examples do not verify identity. Service requests, reservations, orders, payments, voucher validation and redemption, approvals, invitations and communication actions demonstrate interface behavior only; none sends a real transaction or message to a hotel, restaurant, merchant, or payment provider. Do not rely on these examples as actual availability, confirmation or authorization.', 'النسخة الحالية عرض تفاعلي وليست نظام تشغيل فندقي متصلاً. أمثلة الدخول للغرفة ورموز الاستجابة السريعة لا تتحقق من الهوية. تعرض طلبات الخدمة والحجوزات والطلبات والمدفوعات والتحقق من القسائم واستخدامها والموافقات والدعوات وإجراءات التواصل سلوك الواجهات فقط؛ ولا ترسل معاملات أو رسائل حقيقية إلى فندق أو مطعم أو متجر أو مزود دفع. لا تعتمد على هذه الأمثلة بوصفها تأكيداً فعلياً للتوافر أو الحجز أو التفويض.'),
  },
  {
    title: l('Data and privacy in this version', 'البيانات والخصوصية في هذه النسخة'),
    body: l('The presentation uses fictional example records. Theme preferences, simulated dining orders, campaign interactions, restaurant configuration, uploaded artwork and cart drafts may be stored locally in this browser. The demo controller can reset the commerce simulation; clearing browser site data also removes stored local data. No operational records or uploaded artwork are sent to an external service. Access to the hosted presentation is password-protected. Do not enter real guest details, payment information or other confidential data. The hosting infrastructure and browser may process ordinary access information; this notice does not make promises about hosting-provider retention.', 'يستخدم العرض سجلات افتراضية. قد تُحفظ تفضيلات المظهر وطلبات الطعام المحاكاة وتفاعلات العروض وإعدادات المطاعم والصور المرفوعة ومسودات السلال محلياً في هذا المتصفح. يمكن إعادة ضبط محاكاة التجارة من وحدة التحكم بالعرض، كما يؤدي مسح بيانات الموقع من المتصفح إلى إزالة البيانات المحلية المحفوظة. لا تُرسل السجلات التشغيلية أو الصور المرفوعة إلى خدمة خارجية. الوصول إلى النسخة المستضافة محمي بكلمة مرور. لا تدخل بيانات نزلاء حقيقية أو معلومات دفع أو بيانات سرية. قد تعالج البنية المستضيفة والمتصفح معلومات الوصول المعتادة؛ ولا يتضمن هذا البيان تعهدات بشأن مدة احتفاظ مزود الاستضافة بها.'),
  },
  {
    title: l('Images and permitted use', 'الصور ونطاق الاستخدام'),
    body: l('This version is intended for a private presentation. Property photographs and third-party materials retain their respective rights. Public availability does not establish permission for unrestricted republication. The asset credits identify the available source and licensing information.', 'هذه النسخة مخصصة للعرض الخاص. تحتفظ صور الفندق ومواد الأطراف الأخرى بحقوق أصحابها. إتاحة المواد للعامة لا تعني الإذن بإعادة نشرها دون قيود. تتضمن صفحة حقوق الأصول معلومات المصادر والتراخيص المتاحة.'),
  },
];

export default function LegalPage() {
  const { t, locale } = useLocale();
  const { pathname } = useLocation();
  useLayoutEffect(() => { window.scrollTo({ top:0, behavior:'instant' }); }, [pathname]);
  const credits = pathname === '/asset-credits';
  const title = credits ? l('Asset credits', 'حقوق الأصول') : l('Presentation information', 'معلومات العرض');
  return <div className="ji-legal-page">
    <header className="ji-legal-header">
      <Link to="/" aria-label={locale === 'ar' ? 'الرئيسية' : 'Home'}><BrandMark lockup="horizontal" responsive /></Link>
      <div className="ji-row"><ThemeSwitcher /><LanguageSwitcher /></div>
    </header>
    <main className="ji-legal-main">
      <Link to="/" className="ji-legal-back"><ArrowLeft size={16} className="ji-directional" aria-hidden="true" />{t(l('Back to JIWAR','العودة إلى جِوار'))}</Link>
      <h1 className="ji-display">{t(title)}</h1>
      {credits ? <AssetCreditsContent /> : <>
        {sections.map(section => <section key={section.title.en} className="ji-legal-section">
          <h2>{t(section.title)}</h2><p>{t(section.body)}</p>
        </section>)}
        <Link className="ji-legal-inline-link" to="/asset-credits">{t(l('View asset credits', 'عرض حقوق الأصول'))}</Link>
      </>}
    </main>
    <footer className="ji-shell-footer"><LegalFooterLinks /></footer>
  </div>;
}
