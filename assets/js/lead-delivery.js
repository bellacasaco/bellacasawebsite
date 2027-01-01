/* Shared enquiry delivery. Set to the deployed, tested backend URL before release. */
(function () {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbyHlMyOZ-VYqrKfTLJPQ3oFMXJoQ8mN402wNOaZAb2W0Db3QDgyAaoUoFFiYDx6hqfc/exec'; // Bella Casa Co enquiry delivery.
  var active = false, lastFingerprint = '', lastReceipt = '';
  var readyAt = Date.now();
  var MAX_PHOTOS = 8 * 1024 * 1024;
  var FIELDS = ['renovating','owns_home','suburb','start_when','name','phone','email','best_time_to_call','lead_grade','source_page','campaign','ad','utm_source','utm_medium','meta_click','referrer','_honey','gclid','gbraid','wbraid'];
  function normalisePhone(raw) {
    if (typeof raw !== 'string' || !/^\+?[0-9\s().-]+$/.test(raw.trim())) return '';
    var d = raw.replace(/\D/g, '');
    if (d.indexOf('61') === 0 && d.length === 11) d = '0' + d.slice(2);
    else if (d.indexOf('610') === 0 && d.length === 12) d = d.slice(2);
    else if (d.length === 9 && raw.trim().charAt(0) !== '+') d = '0' + d;
    if (raw.trim().charAt(0) === '+' && !/^\+61/.test(raw.trim())) return '';
    return /^0[23478]\d{8}$/.test(d) ? d : '';
  }
  function qualityFlags(name, phone) {
    var flags = [], key = String(name || '').trim().toLowerCase();
    if (/^(abc|abcd|asdf|asdfgh|qwerty|xyz|test|testing|fake|spam|n\/a|na|none|unknown|anonymous|no name)$/.test(key) || !/\p{L}/u.test(key)) flags.push('Placeholder or unclear name');
    if (/^0[23478](\d)\1{7}$/.test(phone) || /^(0412345678|0401234567|0498765432|0312345678)$/.test(phone)) flags.push('Example or repeated phone digits');
    return flags;
  }
  function id() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) { return b.toString(16).padStart(2,'0'); }).join('');
  }
  function photoData(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onerror = function () { reject(new Error('Could not read an attachment.')); };
      r.onload = function () { resolve({ name: file.name.slice(0,100), type: file.type, data: String(r.result).split(',')[1] }); };
      r.readAsDataURL(file);
    });
  }
  function errorBox(status, message) {
    status.textContent = message;
    status.classList.remove('hidden');
    status.focus();
  }
  function trackAttempt(grade) {
    try { if (typeof gtag === 'function') gtag('event','quiz_submit_attempt',{lead_grade:grade}); } catch (e) {}
  }
  function trackLead(grade) {
    try {
      if (typeof gtag === 'function') {
        gtag('event','quiz_submit',{lead_grade:grade});
        gtag('event','generate_lead',{event_category:'contact_form',event_label:'consultation_request',lead_grade:grade,transport_type:'beacon'});
      }
    } catch (e) {}
    try { if (typeof fbq === 'function') { if (grade === 'LATER') fbq('trackCustom','LaterLead'); else fbq('track','Lead'); } } catch (e) {}
  }
  async function send(form, btn, grade) {
    if (active) return;
    var box = document.getElementById('quiz-delivery-error');
    var oldText = btn.textContent, completed = false;
    box.classList.add('hidden');
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(ENDPOINT)) {
      errorBox(box,'Online enquiries are temporarily unavailable. Please call or text us on 0451 671 500 — your details have not been submitted.');
      return;
    }
    active = true; btn.disabled = true; btn.textContent = 'Sending…'; form.setAttribute('aria-busy','true');
    try {
      var values = new FormData(form), data = {};
      FIELDS.forEach(function (k) { var v=values.get(k); if (typeof v==='string') data[k]=v.trim(); });
      var phone = normalisePhone(data.phone || '');
      if (!phone) { errorBox(box,'Please check your Australian phone number, including the area code for a landline.'); return; }
      data.phone = phone;
      // Keep the public form low-friction. Flag unusually fast submissions; never fail solely on timing.
      var elapsed = Math.max(0, Date.now() - readyAt);
      var files = Array.from(form.querySelector('#q-photos').files || []);
      if (files.length > 4 || files.reduce(function(n,f){return n+f.size;},0) > MAX_PHOTOS ||
          files.some(function(f){return !/^image\/(jpeg|png|webp|heic|heif|gif)$/.test(f.type);})) {
        errorBox(box,'Please attach up to four supported photos (8 MB total), or remove the photos and submit your details. You can text photos afterwards.'); return;
      }
      var fingerprint = JSON.stringify([data,files.map(function(f){return [f.name,f.size,f.lastModified,f.type];})]);
      if (fingerprint !== lastFingerprint) { lastFingerprint = fingerprint; lastReceipt = id(); }
      data.receipt = lastReceipt;
      data.elapsed_ms = elapsed;
      data.photos = await Promise.all(files.map(photoData));
      trackAttempt(grade);
      var controller = new AbortController(), timer = setTimeout(function(){controller.abort();}, 30000);
      var response;
      try {
        response = await fetch(ENDPOINT,{
          method:'POST', mode:'cors', credentials:'omit',
          headers:{'Content-Type':'text/plain;charset=UTF-8'},
          body:JSON.stringify(data), signal:controller.signal, redirect:'follow'
        });
        if (!response.ok) throw new Error('HTTP error');
        var result = await response.json();
        if (!result || result.ok !== true || result.receipt !== lastReceipt || result.stored !== true) throw new Error('A stored lead was not confirmed');
      } finally { clearTimeout(timer); }
      // Only acknowledge a successful backend write. No contact information enters analytics.
      var testLead = /^TEST - Bella Casa Co tracking check$/i.test(data.name || '');
      // Legacy endpoint fallback during rollout keeps the same cautious name/phone screening.
      var hold = result.conversionEligible === false || qualityFlags(data.name, data.phone).length > 0;
      var confirmedGrade = /^(HOT|WARM|LATER)$/.test(result.leadGrade || '') ? result.leadGrade : grade;
      var confirmation = {receipt:lastReceipt,grade:confirmedGrade,t:Date.now(),qa:testLead || hold,review:hold && !testLead};
      var stored = false;
      try { sessionStorage.setItem('bc_lead_confirmed',JSON.stringify(confirmation)); stored = true; } catch (e) {}
      try { sessionStorage.removeItem('bc_lead'); localStorage.removeItem('bc_lead'); } catch (e) {}
      completed = true;
      if (stored) {
        window.location.assign('/thank-you.html?receipt='+encodeURIComponent(lastReceipt));
      } else {
        // Storage blocked: record once here and confirm in-page rather than claim a second lead.
        if (!testLead && !hold) trackLead(confirmedGrade);
        var success = document.getElementById('quiz-delivery-success');
        success.textContent = "Thanks, we've saved your enquiry. We will be in touch. You can text your bathroom photos to 0451 671 500.";
        success.classList.remove('hidden'); success.focus();
      }
    } catch (e) {
      try { if (typeof gtag === 'function') gtag('event','quiz_submit_error',{}); } catch (_) {}
      errorBox(box,'We could not confirm your enquiry was received. Your answers are still here — please try again, or call/text 0451 671 500.');
    } finally {
      active = completed; btn.disabled = completed; btn.textContent = completed ? 'Enquiry received' : oldText; form.removeAttribute('aria-busy');
    }
  }
  window.BellaCasaLead = {send:send, normalisePhone:normalisePhone};
})();

