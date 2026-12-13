import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ImagePlus, Plus, Pencil, Flower2 } from 'lucide-react';
import { Button, Card, Dialog, FormField, ImageFallback, SearchField } from '@/components';
import { categories, productById, products } from '@/fixtures/merchant';
import type { Category, Product } from '@/fixtures/merchant';
import { Availability, BackLink, NavButton, NoResults, NotFound, Page, PreviewInfo, ProductImage, SectionTitle, ViewToggle, useMerchant } from './common';

export function Catalog() {
  const {tr,t,money}=useMerchant();
  const [query,setQuery]=useState(''),[category,setCategory]=useState('all'),[availability,setAvailability]=useState('all'),[mode,setMode]=useState<'grid'|'list'>('grid');
  const visible=products.filter(p=>(category==='all'||p.category===category)&&(availability==='all'||p.available===(availability==='available'))&&[p.title.en,p.title.ar,p.description.en,p.description.ar].some(s=>s.toLowerCase().includes(query.trim().toLowerCase())));
  const reset=()=>{setQuery('');setCategory('all');setAvailability('all')};
  return <Page title={tr('Product catalog','كتالوج المنتجات')} subtitle={tr('Rose Atelier','روز أتيليه')} actions={<NavButton primary to="/merchant/catalog/new"><Plus size={18}/>{tr('New product draft','مسودة منتج جديد')}</NavButton>}>
    <div className="m-catalog-strip"><div><Flower2 size={21}/><span>{tr('Collection','المجموعة')}</span></div><span>{products.length} {tr('products','منتجات')} <span className="m-separator"/> {products.filter(p=>p.available).length} {tr('available','متوفرة')}</span></div>
    <p className="m-media-caption">{tr('Illustrative stock photography; not verified merchant products or inventory.','صور توضيحية مرجعية؛ لا تؤكد مطابقة منتجات المتجر أو توفر مخزون فعلي.')}</p>
    <div className="m-filter">
      <SearchField label={tr('Search products','بحث المنتجات')} value={query} onChange={e=>setQuery(e.target.value)}/>
      <select className="ji-input" aria-label={tr('Category','الفئة')} value={category} onChange={e=>setCategory(e.target.value)}><option value="all">{tr('All categories','جميع الفئات')}</option>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{t(v)}</option>)}</select>
      <select className="ji-input" aria-label={tr('Availability','التوفر')} value={availability} onChange={e=>setAvailability(e.target.value)}><option value="all">{tr('Any availability','كل حالات التوفر')}</option><option value="available">{tr('Available','متوفر')}</option><option value="unavailable">{tr('Unavailable','غير متوفر')}</option></select>
      <ViewToggle value={mode} onChange={setMode}/>
    </div>
    <div className="m-result-line"><span aria-live="polite">{visible.length} {tr('products shown','منتجات معروضة')}</span>{(query||category!=='all'||availability!=='all')&&<Button variant="ghost" onClick={reset}>{tr('Clear filters','مسح التصفية')}</Button>}</div>
    {!visible.length?<NoResults onReset={reset}/>:<div className={'m-catalog-'+mode}>{visible.map(p=><Link key={p.id} className="m-product-card" to={'/merchant/catalog/'+p.id}><div className="m-product-visual"><ProductImage product={p}/><Availability available={p.available}/></div><div className="m-product-copy"><span className="m-category">{t(categories[p.category])}</span><h2>{t(p.title)}</h2><p>{t(p.description)}</p><div className="m-product-bottom"><strong><bdi>{money(p.price)}</bdi></strong><span>{t(p.size)}</span><ArrowRight size={17} className="ji-directional"/></div></div></Link>)}</div>}
  </Page>;
}
export function ProductDetail() {
  const {id}=useParams();
  const {tr,t,money}=useMerchant();
  const p=productById(id);
  if(!p) return <NotFound to="/merchant/catalog"/>;
  return <Page title={t(p.title)} subtitle={t(categories[p.category])} back={<BackLink to="/merchant/catalog">{tr('Back to catalog','العودة إلى الكتالوج')}</BackLink>} actions={<NavButton primary to={'/merchant/catalog/'+p.id+'/edit'}><Pencil size={17}/>{tr('Edit product draft','مسودة تعديل المنتج')}</NavButton>}>
    <div className="m-detail-grid"><Card className="m-detail-photo"><ProductImage product={p}/><p className="m-media-caption">{t(p.imageAlt)}. {tr('Reference photo; not a verified product photograph.','صورة مرجعية؛ ليست صورة مؤكدة للمنتج.')}</p></Card><div className="ji-stack"><Card className="m-panel"><Availability available={p.available}/><h2 className="m-detail-price"><bdi>{money(p.price)}</bdi></h2><p>{t(p.description)}</p><dl className="m-definition"><dt>{tr('English name','الاسم بالإنجليزية')}</dt><dd lang="en" dir="ltr">{p.title.en}</dd><dt>{tr('Arabic name','الاسم بالعربية')}</dt><dd lang="ar" dir="rtl">{p.title.ar}</dd><dt>{tr('Category','الفئة')}</dt><dd>{t(categories[p.category])}</dd></dl></Card><Card className="m-panel"><SectionTitle title={tr('Product options','خيارات المنتج')}/><dl className="m-definition"><dt>{tr('Size','الحجم')}</dt><dd>{t(p.size)}</dd><dt>{tr('Color or flavor','اللون أو النكهة')}</dt><dd>{t(p.color)}</dd><dt>{tr('Gift message','رسالة إهداء')}</dt><dd>{p.custom?tr('Optional','اختيارية'):tr('Not offered','غير متاحة')}</dd></dl></Card><PreviewInfo>{tr('Draft changes do not affect the guest catalog or existing order prices and names.','لا تؤثر المسودات على كتالوج النزيل أو أسعار وأسماء الطلبات القائمة.')}</PreviewInfo></div></div>
  </Page>;
}
type Draft = { en:string; ar:string; enDescription:string; arDescription:string; price:string; category:Category; sizeEn:string; sizeAr:string; colorEn:string; colorAr:string; available:boolean; custom:boolean; image:string };
const makeDraft=(p?:Product):Draft=>({en:p?.title.en??'',ar:p?.title.ar??'',enDescription:p?.description.en??'',arDescription:p?.description.ar??'',price:p?String(p.price/1000):'',category:p?.category??'flowers',sizeEn:p?.size.en??'',sizeAr:p?.size.ar??'',colorEn:p?.color.en??'',colorAr:p?.color.ar??'',available:p?.available??true,custom:p?.custom??true,image:p?.image??products[0].image});
function Editor({product}: {product?:Product}) {
  const {tr,t,money}=useMerchant();
  const [draft,setDraft]=useState(()=>makeDraft(product));
  const [fileUrl,setFileUrl]=useState(''),[imageError,setImageError]=useState(''),[attempted,setAttempted]=useState(false),[review,setReview]=useState(false);
  useEffect(()=>()=>{if(fileUrl)URL.revokeObjectURL(fileUrl)},[fileUrl]);
  const set=<K extends keyof Draft>(k:K,v:Draft[K])=>setDraft(d=>({...d,[k]:v}));
  const validPrice=/^\d+(\.\d{1,3})?$/.test(draft.price)&&Number(draft.price)>0&&Number(draft.price)<=10000;
  const missing=(key:'en'|'ar'|'enDescription'|'arDescription')=>attempted&&!draft[key].trim();
  const requiredError=tr('Enter a value.','أدخل قيمة.');
  const onSubmit=(e:FormEvent)=>{e.preventDefault();setAttempted(true);if(draft.en.trim()&&draft.ar.trim()&&draft.enDescription.trim()&&draft.arDescription.trim()&&validPrice&&!imageError)setReview(true)};
  const field=(key:'en'|'ar'|'enDescription'|'arDescription',label:string,dir:'ltr'|'rtl',multi=false)=><FormField label={label} htmlFor={'m-'+key} required error={missing(key)?requiredError:undefined}>{multi?<textarea rows={3} id={'m-'+key} dir={dir} aria-required="true" aria-invalid={missing(key)} value={draft[key]} onChange={e=>set(key,e.target.value)}/>:<input id={'m-'+key} dir={dir} aria-required="true" aria-invalid={missing(key)} value={draft[key]} onChange={e=>set(key,e.target.value)}/>}</FormField>;
  const optionField=(key:'sizeEn'|'sizeAr'|'colorEn'|'colorAr',label:string,dir:'ltr'|'rtl')=><FormField label={label} htmlFor={'m-'+key}><input id={'m-'+key} dir={dir} value={draft[key]} onChange={e=>set(key,e.target.value)}/></FormField>;
  const close=()=>setReview(false);
  const mediaAlt=fileUrl?tr('Locally selected image, not verified','صورة مختارة محليًا، غير مؤكدة'):t(products.find(p=>p.image===draft.image)?.imageAlt??{en:'Illustrative reference image',ar:'صورة مرجعية توضيحية'});
  return <Page title={product?tr('Edit product draft','مسودة تعديل المنتج'):tr('New product draft','مسودة منتج جديد')} subtitle={tr('Review a local draft. Nothing is saved or published.','راجع مسودة محلية. لن تُحفظ أو تُنشر.')} back={<BackLink to={product?'/merchant/catalog/'+product.id:'/merchant/catalog'}>{tr('Back to catalog','العودة إلى الكتالوج')}</BackLink>}>
    <form className="m-editor-grid" onSubmit={onSubmit} noValidate>
      <div className="ji-stack">
        <Card className="m-panel"><SectionTitle title={tr('Product information','معلومات المنتج')}/><div className="m-form-grid">{field('en',tr('Product name · English','اسم المنتج · الإنجليزية'),'ltr')}{field('ar',tr('Product name · Arabic','اسم المنتج · العربية'),'rtl')}{field('enDescription',tr('Description · English','الوصف · الإنجليزية'),'ltr',true)}{field('arDescription',tr('Description · Arabic','الوصف · العربية'),'rtl',true)}<FormField label={tr('Price (JOD)','السعر (دينار أردني)')} htmlFor="m-price" required error={attempted&&!validPrice?tr('Enter a positive price up to 10,000 JOD (up to 3 decimals).','أدخل سعرًا موجبًا حتى 10,000 دينار (حتى 3 خانات عشرية).'):undefined}><input id="m-price" inputMode="decimal" dir="ltr" aria-required="true" aria-invalid={attempted&&!validPrice} value={draft.price} onChange={e=>set('price',e.target.value)} placeholder="24.000"/></FormField><FormField label={tr('Category','الفئة')} htmlFor="m-category"><select id="m-category" value={draft.category} onChange={e=>set('category',e.target.value as Category)}>{Object.entries(categories).map(([k,v])=><option value={k} key={k}>{t(v)}</option>)}</select></FormField></div></Card>
        <Card className="m-panel"><SectionTitle title={tr('Options and availability','الخيارات والتوفر')}/><div className="m-form-grid">{optionField('sizeEn',tr('Size options · English','خيارات الحجم · الإنجليزية'),'ltr')}{optionField('sizeAr',tr('Size options · Arabic','خيارات الحجم · العربية'),'rtl')}{optionField('colorEn',tr('Color / flavor · English','اللون / النكهة · الإنجليزية'),'ltr')}{optionField('colorAr',tr('Color / flavor · Arabic','اللون / النكهة · العربية'),'rtl')}</div><label className="m-check"><input type="checkbox" checked={draft.custom} onChange={e=>set('custom',e.target.checked)}/>{tr('Allow an optional gift message','السماح برسالة إهداء اختيارية')}</label><label className="m-check"><input type="checkbox" checked={draft.available} onChange={e=>set('available',e.target.checked)}/>{tr('Available in draft preview','متوفر في معاينة المسودة')}</label></Card>
      </div>
      <div className="ji-stack"><Card className="m-panel"><SectionTitle title={tr('Product media','صور المنتج')}/><ImageFallback className="m-editor-photo" src={fileUrl||draft.image} alt={mediaAlt}/><p className="m-media-caption">{tr('Reference imagery only; product identity and availability are not verified.','صور مرجعية فقط؛ لم تُؤكّد مطابقة المنتج أو توفره.')}</p><FormField label={tr('Choose an example image','اختر صورة من الأمثلة')} htmlFor="m-image"><select id="m-image" value={draft.image} onChange={e=>{set('image',e.target.value);setFileUrl('');setImageError('')}}>{products.map(p=><option key={p.id} value={p.image}>{t(p.title)}</option>)}</select></FormField><FormField label={<span className="ji-row"><ImagePlus size={16}/>{tr('Preview a local image','معاينة صورة محلية')}</span>} htmlFor="m-file" error={imageError||undefined} hint={tr('JPG, PNG or WebP · up to 5 MB. No upload.','JPG أو PNG أو WebP · حتى 5 ميغابايت. دون رفع.')}>
        <input id="m-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){setImageError(tr('Choose a supported image up to 5 MB.','اختر صورة مدعومة حتى 5 ميغابايت.'));setFileUrl('');return}setImageError('');setFileUrl(URL.createObjectURL(file))}}/>
        </FormField>{fileUrl&&<Button variant="secondary" onClick={()=>{setFileUrl('');setImageError('')}}>{tr('Remove local preview','إزالة المعاينة المحلية')}</Button>}</Card>
        <Card className="m-panel"><SectionTitle title={tr('Draft summary','ملخص المسودة')}/><Availability available={draft.available}/><strong className="m-draft-title">{(t({en:draft.en,ar:draft.ar})||tr('Product name','اسم المنتج'))}</strong><strong><bdi>{validPrice?money(Math.round(Number(draft.price)*1000)):'—'}</bdi></strong><span className="ji-muted">{t(categories[draft.category])}</span><Button type="submit">{tr('Review draft preview','مراجعة معاينة المسودة')}</Button><NavButton to={product?'/merchant/catalog/'+product.id:'/merchant/catalog'}>{tr('Discard draft','تجاهل المسودة')}</NavButton></Card></div>
    </form>
    <Dialog open={review} onClose={close} title={tr('Draft preview','معاينة المسودة')} description={tr('This is how the proposed product would be presented.','هذه طريقة عرض المنتج المقترح.')} footer={<Button onClick={close}>{tr('Close preview','إغلاق المعاينة')}</Button>}>
      <div className="ji-stack"><ImageFallback className="m-editor-photo" src={fileUrl||draft.image} alt={mediaAlt}/><p className="m-media-caption">{tr('Reference image only.','صورة مرجعية فقط.')}</p><h3>{t({en:draft.en,ar:draft.ar})}</h3><p>{t({en:draft.enDescription,ar:draft.arDescription})}</p><strong><bdi>{money(Math.round(Number(draft.price)*1000))}</bdi></strong><Availability available={draft.available}/><PreviewInfo>{tr('No product was created, changed or published.','لم يتم إنشاء أي منتج أو تعديله أو نشره.')}</PreviewInfo></div>
    </Dialog>
  </Page>;
}
export function ProductEditor({edit=false}:{edit?:boolean}) {
  const {id}=useParams();
  const product=edit?productById(id):undefined;
  return edit&&!product?<NotFound to="/merchant/catalog"/>:<Editor key={product?.id??'new'} product={product}/>;
}
