import { useLocale } from '@/app/providers';
import { localized as l } from '@/i18n/shared';

const gallery='https://www.hilton.com/en/hotels/ammdshi-hilton-dead-sea-resort-and-spa/gallery/';
const unsplash=[
 ['dead-sea-sunset.webp','Ana Task','HqtIHpAPsNc'],
 ['breakfast.webp','Blair Roberts Castagnetta','GVRx818XpEA'],
 ['chocolate.webp','Mila','NOhJmWEuTKw'],
 ['coffee.webp','Olga Pukhalskaya','t3fml85WJv4'],
 ['dining.webp','Franco Debartolo','8yVzy_DL_eY'],
 ['gift-box.webp','Jess Bailey','IsOQu4nML-Y'],
 ['mezze.webp','Gurpreet Singh','8GL78h6Y6RU'],
 ['rose-bouquet.webp','Amelia Cui','P2qynBU8j4Y'],
 ['soft-bouquet.webp','Volodymyr Lymariev','xgMgYVWFm0k'],
 ['towels.webp','Maria Sime','UXiShDk0-u0'],
 ['birthday-cake.webp','Asal Lotfi','RvhOW5o-U2g'],
] as const;
const pexels=[
 ['merchant/ivory-roses.jpg','Amelia Cui','8305330'],
 ['merchant/floral-box.jpg','Samuel Rodriguez','31870268'],
 ['merchant/truffle-box.jpg · merchant/truffle-box-context.jpg','Revathi Seraman','9159719'],
 ['merchant/macaron-box.jpg','Diana Light','4721991'],
 ['merchant/keepsake-gift.jpg','Kaboompics','5485990'],
 ['merchant/birthday-cake.jpg','Polina Tankilevitch','4110012'],
 ['merchant/celebration-set.jpg','Muhamad Izzul Isyraf Mohd Radzi','35871153'],
 ['restaurant/mezze.jpg','Ali Dashti','29253299'],
 ['restaurant/candlelight.jpg','Daniil Kondrashin','30420679'],
 ['restaurant/grill.jpg','iam hogir','14969612'],
 ['restaurant/courtyard.jpg','Faruk Tokluoğlu','20336659'],
] as const;
const propertyPhotos=[{"slot":"hero","url":"https://www.hilton.com/im/en/AMMDSHI/17142226/14.jpg"},{"slot":"arrival","url":"https://www.hilton.com/im/en/AMMDSHI/3160745/2017-06-hilton-dead-sea24277.jpg?impolicy=gallery"},{"slot":"pool","url":"https://www.hilton.com/im/en/AMMDSHI/3165072/2017-06-hilton-dead-sea24433.jpg?impolicy=gallery"},{"slot":"room","url":"https://www.hilton.com/im/en/AMMDSHI/3141386/2017-06-hilton-dead-sea23977.jpg?impolicy=gallery"},{"slot":"double-room","url":"https://www.hilton.com/im/en/AMMDSHI/3141930/2017-06-hilton-dead-sea23940.jpg?impolicy=gallery"},{"slot":"suite","url":"https://www.hilton.com/im/en/AMMDSHI/3166605/2017-06-hilton-dead-sea24155.jpg?impolicy=gallery"},{"slot":"bacchus","url":"https://www.hilton.com/im/en/AMMDSHI/3148797/2017-06-hilton-dead-sea24495.jpg?impolicy=gallery"},{"slot":"spectrum","url":"https://www.hilton.com/im/en/AMMDSHI/3166690/2017-06-hilton-dead-sea24812.jpg?impolicy=gallery"},{"slot":"beach-bar","url":"https://www.hilton.com/im/en/AMMDSHI/3166425/2017-06-hilton-dead-sea24875.jpg?impolicy=gallery"},{"slot":"family","url":"https://www.hilton.com/im/en/AMMDSHI/11201467/2017-06-hilton-dead-sea24624.jpg?impolicy=gallery"},{"slot":"terrace","url":"https://www.hilton.com/im/en/AMMDSHI/11201531/hilton-khbtcc-terrace-2-.jpg?impolicy=gallery"},{"slot":"events","url":"https://www.hilton.com/im/en/AMMDSHI/1167792/madaba1.jpg?impolicy=gallery"},{"slot":"lobby","url":"https://www.hilton.com/im/en/AMMDSHI/3142260/2017-06-hilton-dead-sea24561.jpg?impolicy=gallery"},{"slot":"sunset","url":"https://www.hilton.com/im/en/AMMDSHI/17142221/15.jpg?impolicy=gallery"},{"slot":"pool-bar","url":"https://www.hilton.com/im/en/AMMDSHI/3158339/2017-06-hilton-dead-sea24445.jpg?impolicy=gallery"},{"slot":"aerial","url":"https://www.luxuryhotelawards.com/hotel/hilton-dead-sea-resort-spa/DCIM100MEDIADJI_0005.JPG"}] as const;
function Source({href,children}:{href:string;children:React.ReactNode}){
 return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
}
export function AssetCreditsContent(){
 const {t}=useLocale();
 return <>
  <section className="ji-legal-section">
   <h2>{t(l('Property photography','صور الفندق'))}</h2>
   <p>{t(l('The property photographs are sourced from the official Hilton gallery, except the aerial reference listed separately. These are used as identified property references in the private presentation. No public republication licence or endorsement has been established. Rights remain with the respective holders; local copies were resized and encoded to WebP, including responsive derivatives.','مصدر صور الفندق هو معرض هيلتون الرسمي باستثناء الصورة الجوية المذكورة بصورة مستقلة. تُستخدم كمراجع معرّفة للفندق في العرض الخاص. لم يثبت ترخيص إعادة النشر العام أو الاعتماد. الحقوق لأصحابها؛ غُيّرت أحجام النسخ المحلية وحُوّلت إلى WebP، بما يشمل نسخ العرض المتجاوب.'))}</p>
   <p><Source href={gallery}>{t(l('Hilton official gallery','معرض هيلتون الرسمي'))}</Source> · <Source href="https://www.luxuryhotelawards.com/hotel/hilton-dead-sea-resort-spa/">{t(l('World Luxury Hotel Awards property listing','صفحة الفندق لدى جوائز الفنادق الفاخرة العالمية'))}</Source></p>
   <ul>{propertyPhotos.map(({slot,url})=><li key={slot}><bdi>{slot}.webp</bdi> — <Source href={url}>{slot==='aerial'?'World Luxury Hotel Awards':'Hilton'}</Source></li>)}</ul>
  </section>
  <section className="ji-legal-section">
   <h2>{t(l('Dead Sea regional imagery','صور منطقة البحر الميت'))}</h2>
   <p><Source href="https://commons.wikimedia.org/wiki/File:Deadsea.Jordan.jpg">Deadsea.Jordan.jpg</Source> — MousaJO · <Source href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Source>.</p>
   <p>{t(l('Local derivatives: guest/dead-sea-landscape.webp and showcase/dead-sea-coast.webp. Cropped, resized, converted to WebP and colour-adjusted where applicable. Regional context, not an image identified as the Hilton property.','النسخ المحلية: guest/dead-sea-landscape.webp و showcase/dead-sea-coast.webp. قُصّت الصور وغُيّرت أحجامها وحُوّلت إلى WebP وضُبطت ألوانها عند الاقتضاء. تعرض المنطقة ولا تُنسب إلى فندق هيلتون.'))}</p>
  </section>
  <section className="ji-legal-section">
   <h2>Unsplash</h2>
   <p>{t(l('Stock photographs and their documented creators; see the source and the applicable licence. These are contextual illustrations, not verified products or partner premises. Local copies may be resized or cropped for display.','صور مرجعية وأسماء أصحابها وفق سجلات المصادر؛ راجع المصدر والترخيص. الصور للتوضيح ولا تثبت مطابقة المنتجات أو مقار الشركاء. قد تُقصّ النسخ المحلية أو تُغيّر أحجامها للعرض.'))} <Source href="https://unsplash.com/license">{t(l('Unsplash licence','ترخيص Unsplash'))}</Source>.</p>
   <ul>{unsplash.map(([file,creator,id])=><li key={file}><bdi>guest/{file}</bdi> — <Source href={'https://unsplash.com/photos/'+id}>{creator}</Source></li>)}</ul>
  </section>
  <section className="ji-legal-section">
   <h2>Pexels</h2>
   <p><Source href="https://www.pexels.com/license/">{t(l('Pexels licence','ترخيص Pexels'))}</Source> · {t(l('Documented stock references; no implication of endorsement, actual stock or verified premises. The truffle context derivative has been cropped to omit unrelated branding.','صور مرجعية موثقة؛ لا تعني اعتماداً أو توافراً فعلياً للمخزون أو توثيقاً للمقار. قُصّت صورة الشوكولاتة المرجعية لإزالة علامات غير ذات صلة.'))}</p>
   <ul>{pexels.map(([file,creator,id])=><li key={file}><bdi>{file}</bdi> — <Source href={'https://www.pexels.com/photo/'+id+'/'}>{creator}</Source></li>)}</ul>
  </section>
  <section className="ji-legal-section">
   <h2>{t(l('Illustrative promotional artwork','تصاميم العروض التوضيحية'))}</h2>
   <p>{t(l('The bundled Happy Hour and breakfast posters are original JIWAR demonstration compositions using the credited coffee and breakfast photographs above. They illustrate fictional hotel campaigns, not published Hilton offers. Artwork uploaded through the demonstration stays in the local browser; the uploader is responsible for having permission to use it.','ملصقات ساعة العروض والإفطار المضمّنة تصاميم توضيحية أصلية لجِوار تستخدم صور القهوة والإفطار الموثّقة أعلاه. تمثل حملات فندقية افتراضية وليست عروضاً منشورة من هيلتون. تبقى الصور المرفوعة عبر العرض في المتصفح المحلي، ويتحمل رافعها مسؤولية امتلاك إذن استخدامها.'))}</p>
  </section>
 </>;
}
