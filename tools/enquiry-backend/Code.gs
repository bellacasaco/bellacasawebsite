/** Bella Casa Co. Lead endpoint. Deploy to a dedicated private spreadsheet.
 * Script property LEADS_SHEET_ID: spreadsheet ID, never stored in GitHub.
 * Script property LEADS_EMAIL: fixed business recipient (info@bellacasaco.com.au).
 * The single spreadsheet ID is set privately in Script Properties.
 */
const HEADERS = ['Receipt','Received (Melbourne)','Notification','Name','Mobile','Email','Renovating','Owns home','Suburb','Start','Best time','Grade','Source page','Campaign','Ad','UTM source','UTM medium','Meta click','Referrer','Photo count'];
const LEAD_TAB = 'Enquiries';
const MAX_TOTAL = 8 * 1024 * 1024;
const MAX_JSON = 12 * 1024 * 1024;

function json_(object) {
  return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return json_({service:'Bella Casa Co enquiry delivery',ok:true});
}
function safeText_(value) {
  // Prefix all outside input to keep phone numbers and any formula-like cell content as text.
  return value === '' ? '' : "'" + value;
}
function bounded_(value, max) {
  return typeof value === 'string' ? value.trim().slice(0,max) : '';
}
function validImage_(bytes, mime) {
  const n = i => (bytes[i] & 255);
  const ascii = (start,length) => Array.from(bytes.slice(start,start+length),b=>String.fromCharCode(b&255)).join('');
  if (mime==='image/jpeg') return bytes.length>=4 && n(0)===255 && n(1)===216 && n(2)===255;
  if (mime==='image/png') return bytes.length>=8 && [137,80,78,71,13,10,26,10].every((v,i)=>n(i)===v);
  if (mime==='image/gif') return ['GIF87a','GIF89a'].includes(ascii(0,6));
  if (mime==='image/webp') return bytes.length>=12 && ascii(0,4)==='RIFF' && ascii(8,4)==='WEBP';
  if (mime==='image/heic'||mime==='image/heif') return bytes.length>=12 && ascii(4,4)==='ftyp' && ['heic','heix','hevc','hevx','mif1','msf1','heif'].includes(ascii(8,4));
  return false;
}
function getLead_(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('invalid_request');
  const receipt = bounded_(data.receipt,64);
  if (!/^[a-z0-9-]{32,64}$/i.test(receipt)) throw Error('invalid_receipt');
  if (bounded_(data._honey,100)) throw Error('invalid_submission');
  const name = bounded_(data.name,120);
  let phone = bounded_(data.phone,40).replace(/\D/g,'');
  if (phone.indexOf('61') === 0 && phone.length === 11) phone = '0'+phone.slice(2);
  if (phone.length === 9) phone = '0'+phone;
  const email = bounded_(data.email,254);
  const suburb = bounded_(data.suburb,100);
  if (!name || !suburb || !/^0[2-478]\d{8}$/.test(phone) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw Error('invalid_contact');
  const renovating = bounded_(data.renovating,80), owns = bounded_(data.owns_home,80), start = bounded_(data.start_when,80), best = bounded_(data.best_time_to_call,80);
  if (!['Main bathroom','Ensuite','More than one bathroom','Something else (laundry, kitchen...)'].includes(renovating) ||
      !['Yes, I live in it',"Yes, it's an investment property","I'm buying it (settlement coming up)"].includes(owns) ||
      !['As soon as possible','Within 1 to 3 months','In 3 to 6 months','Just researching for now'].includes(start) ||
      !['As soon as possible','Morning','Afternoon','Evening'].includes(best)) throw Error('invalid_project');
  const fields = Array.isArray(data.photos) ? data.photos : [];
  if (fields.length > 4) throw Error('too_many_photos');
  let total = 0;
  const attachments = fields.map((file,i) => {
    const mime = bounded_(file && file.type,40);
    if (!/^image\/(jpeg|png|webp|heic|heif|gif)$/.test(mime) || typeof file.data !== 'string') throw Error('invalid_photo');
    const bytes = Utilities.base64Decode(file.data);
    total += bytes.length;
    if (!bytes.length || total > MAX_TOTAL) throw Error('photos_too_large');
    if (!validImage_(bytes,mime)) throw Error('invalid_photo_content');
    const extension = {jpeg:'jpg',png:'png',webp:'webp',heic:'heic',heif:'heif',gif:'gif'}[mime.split('/')[1]];
    return Utilities.newBlob(bytes,mime,'Bathroom-photo-'+(i+1)+'.'+extension);
  });
  const grade = (start === 'Just researching for now' || renovating.indexOf('Something else') === 0) ? 'LATER' :
    (start === 'As soon as possible' || start === 'Within 1 to 3 months' || attachments.length) ? 'HOT' : 'WARM';
  const source = bounded_(data.source_page,100);
  if (!['/contact.html','/free-consultation.html'].includes(source)) throw Error('invalid_source');
  return {receipt,name,phone,email,renovating,owns,start,best,suburb,grade,source,attachments,
    campaign:bounded_(data.campaign,150),ad:bounded_(data.ad,150),utmSource:bounded_(data.utm_source,100),utmMedium:bounded_(data.utm_medium,100),metaClick:bounded_(data.meta_click,20),referrer:bounded_(data.referrer,150)};
}
function getSheet_() {
  const props=PropertiesService.getScriptProperties();
  const sheetId=props.getProperty('LEADS_SHEET_ID');
  if (!sheetId || !props.getProperty('LEADS_EMAIL')) throw Error('not_configured');
  const book=SpreadsheetApp.openById(sheetId);
  const sheet=book.getSheetByName(LEAD_TAB);
  if (!sheet || sheet.getLastRow() < 1 || sheet.getRange(1,1,1,HEADERS.length).getValues()[0].join('|') !== HEADERS.join('|')) throw Error('sheet_not_initialised');
  return sheet;
}
// Run manually once to create the exact table; never publishes or shares the spreadsheet.
function initialiseLeadSheet() {
  const sheetId=PropertiesService.getScriptProperties().getProperty('LEADS_SHEET_ID');
  if (!sheetId) throw Error('Set LEADS_SHEET_ID in Script Properties first');
  const book=SpreadsheetApp.openById(sheetId);
  book.setSpreadsheetTimeZone('Australia/Melbourne');
  const sheet=book.getSheetByName(LEAD_TAB) || book.insertSheet(LEAD_TAB);
  if (sheet.getLastRow()===0) sheet.appendRow(HEADERS);
  if (sheet.getRange(1,1,1,HEADERS.length).getValues()[0].join('|')!==HEADERS.join('|')) throw Error('Existing sheet has different headers');
  sheet.setFrozenRows(1);
  sheet.getRange(1,1,1,HEADERS.length).setFontWeight('bold');
}
function doPost(e) {
  let lead;
  try {
    if (!e || !e.postData || e.contentLength > MAX_JSON || e.postData.contents.length > MAX_JSON) return json_({ok:false,error:'invalid_request'});
    lead=getLead_(JSON.parse(e.postData.contents));
  } catch (_) { return json_({ok:false,error:'invalid_submission'}); }
  let row, sheet;
  const lock=LockService.getScriptLock();
  try {
    if (!lock.tryLock(10000)) return json_({ok:false,error:'try_again'});
    sheet=getSheet_();
    const last=sheet.getLastRow();
    if (last>1 && sheet.getRange(2,1,last-1,1).createTextFinder(lead.receipt).matchEntireCell(true).findNext()) {
      return json_({ok:true,stored:true,receipt:lead.receipt,duplicate:true});
    }
    // Coarse abuse guard; never silently claim to save an unrecorded enquiry.
    const cache=CacheService.getScriptCache();
    const minute='received_'+Math.floor(Date.now()/60000);
    const count=Number(cache.get(minute)||0);
    if (count>=20) return json_({ok:false,error:'try_again'});
    cache.put(minute,String(count+1),120);
    const test= /^TEST - Bella Casa Co tracking check$/i.test(lead.name);
    sheet.appendRow([lead.receipt,new Date(),test?'TEST pending':'Pending',
      ...[lead.name,lead.phone,lead.email,lead.renovating,lead.owns,lead.suburb,lead.start,lead.best,lead.grade,lead.source,lead.campaign,lead.ad,lead.utmSource,lead.utmMedium,lead.metaClick,lead.referrer].map(safeText_),
      lead.attachments.length]);
    SpreadsheetApp.flush();
    row=sheet.getLastRow();
  } catch (_) { return json_({ok:false,error:'storage_unavailable'}); }
  finally { if (lock.hasLock()) lock.releaseLock(); }
  // The lead survives if email delivery fails. Don't send to an address supplied by a visitor.
  let status='Alert submitted';
  try {
    const recipient=PropertiesService.getScriptProperties().getProperty('LEADS_EMAIL');
    const body=[
      'New Bella Casa Co website enquiry','Receipt: '+lead.receipt,
      'Name: '+lead.name,'Phone: '+lead.phone,'Email: '+lead.email,'Suburb: '+lead.suburb,
      'Project: '+lead.renovating,'Ownership: '+lead.owns,'Timing: '+lead.start,'Call: '+lead.best,
      'Grade: '+lead.grade,'Page: '+lead.source,'Campaign: '+lead.campaign,'Source: '+lead.utmSource,
      'The details were saved to the private lead spreadsheet.','Photos: '+lead.attachments.length
    ].join('\n');
    // Keep the old subject pattern broadly compatible with the existing business follow-up workflow.
    const clean = value => value.replace(/[\r\n]/g,' ').trim();
    const parts=clean(lead.name).split(/\s+/), first=parts[0], initial=parts.length>1?parts[parts.length-1][0]:'';
    const ren={'Main bathroom':'Main bathroom','Ensuite':'Ensuite','More than one bathroom':'2+ bathrooms','Something else (laundry, kitchen...)':'Other room'}[lead.renovating];
    const when={'As soon as possible':'ASAP','Within 1 to 3 months':'1 to 3 months','In 3 to 6 months':'3 to 6 months','Just researching for now':'Researching'}[lead.start];
    const subject=(/^TEST - Bella Casa Co tracking check$/i.test(lead.name)?'TEST - ':'')+lead.grade+' lead - '+first+(initial?' '+initial:'')+' - '+clean(lead.suburb)+' - '+ren+' - '+when;
    const entries={name:lead.name,phone:lead.phone,email:lead.email,renovating:lead.renovating,owns_home:lead.owns,suburb:lead.suburb,start_when:lead.start,best_time_to_call:lead.best,lead_grade:lead.grade,source_page:lead.source,campaign:lead.campaign,ad:lead.ad,utm_source:lead.utmSource,utm_medium:lead.utmMedium,meta_click:lead.metaClick,referrer:lead.referrer,receipt:lead.receipt};
    const escape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const htmlBody='<p>New Bella Casa Co website enquiry. A backup record has been saved.</p><table>'+Object.keys(entries).map(key=>'<tr><th scope="row">'+escape(key)+'</th><td>'+escape(entries[key])+'</td></tr>').join('')+'</table>';
    MailApp.sendEmail({to:recipient,subject:subject.slice(0,150),body,htmlBody,attachments:lead.attachments});
  } catch (_) { status='Alert failed — check sheet'; }
  try { sheet.getRange(row,3).setValue(status); SpreadsheetApp.flush(); } catch (_) {}
  return json_({ok:true,stored:true,receipt:lead.receipt});
}
