/* The customer quote page (quote.html).
   For a real quote only the block marked "THIS CUSTOMER" changes.
   The page shows `total` exactly as typed here and NEVER adds anything to it. */
window.BC = window.BC || {};

BC.q = {
  /* ================= THIS CUSTOMER (sample values) ================= */
  sample: true,                       // shows the "sample" line and never opens a real text
  name: 'Mr Smith',
  ref: 'BC-1001',
  total: 33000,                       // the total on their written quote, inc. GST. Nothing else.
  issued: '23 December 2026',
  validUntil: '22 January 2027',
  validUntilISO: '2027-01-22',        // same date; after it the page stops offering this price
  pdf: '',                            // link to their written quote PDF. '' = sample placeholder
  bath: true,                         // false if their room has no bath (an ensuite)
  tileLabel: '60 × 60 cm tiles',      // shown on the example room. '' hides it
  doc: null,                          // their document: { kind: 'quote' or 'estimate', pages: ['doc/page-1.png', ...] }
  scope: {},                          // what their document does NOT cover, so the example room matches it:
                                      // toilet: false, electrical: false, tileWalls: 1.2 (metres outside the shower)
  /* ================================================================= */

  licensed: true,                     // owner confirmed 23 Dec: licensed plumber and electrician
  api: 'https://script.google.com/macros/s/AKfycbzn4YQqYh0vcUMgZmZRbSd_L-ElDRP3iB0NdzHvEY-ui9h-wjG73z92lqhTCv_74e68SQ/exec',                            // web app address from tracking/Code.gs. '' = tracking off
  phone: '0451 671 500',
  tel: '+61451671500',
  email: 'info@bellacasaco.com.au',
  web: 'bellacasaco.com.au',

  /* the example room in the pictures (not a list of what is in their quote) */
  room: { layout: 'a', tile: 'stone', tap: 'bronze', vanity: 'timber', mirror: 'round', toilet: 'btw', shower: 'walkin', bath: 'plain' },

  /* "have a play": ideas only, no prices. Each option: [id, button label, how it reads in a text message]
     Only list things we can actually supply. */
  styles: [
    /* 4th and 5th words are used instead when their room has no bath */
    { id: 'layout', tab: 'Layout', options: [
      ['a', 'Bath at the front', 'a layout with the bath at the front', 'Vanity on the side', 'a layout with the vanity on the side wall'],
      ['b', 'Bath on the side', 'a layout with the bath along the side wall', 'Toilet on the side', 'a layout with the toilet on the side wall'],
      ['c', 'Shower on the left', 'a layout with the shower on the left'] ] },
    { id: 'tile', tab: 'Tiles', options: [
      ['stone', 'Light stone', 'light stone tiles'], ['cream', 'Warm cream', 'warm cream tiles'],
      ['grey', 'Stone grey', 'stone grey tiles'], ['marble', 'Marble-look', 'marble-look tiles'] ] },
    { id: 'vanity', tab: 'Vanity', options: [
      ['timber', 'Floating timber', 'a floating timber vanity'], ['fluted', 'Fluted timber', 'a fluted timber vanity'],
      ['blk', 'Black fluted', 'a black fluted vanity'], ['shaker', 'White shaker', 'a white shaker vanity'] ] },
    { id: 'mirror', tab: 'Mirror', options: [
      ['round', 'Round', 'a round mirror'], ['arch', 'Arched', 'an arched mirror'], ['glow', 'Backlit', 'a backlit mirror'] ] },
    { id: 'tap', tab: 'Taps', options: [
      ['bronze', 'Brushed bronze', 'brushed bronze tapware'], ['black', 'Matte black', 'matte black tapware'],
      ['gold', 'Brushed gold', 'brushed gold tapware'], ['gun', 'Gun metal', 'gun metal tapware'] ] },
    { id: 'toilet', tab: 'Toilet', options: [
      ['btw', 'Back-to-wall', 'a back-to-wall toilet'], ['inwall', 'In-wall cistern', 'a toilet with an in-wall cistern'] ] },
    { id: 'shower', tab: 'Shower', options: [
      ['walkin', 'Walk-in', 'a walk-in shower'], ['boxed', 'Screen with door', 'a shower screen with a door'] ] },
    { id: 'bath', tab: 'Bath', options: [
      ['plain', 'Standard bath', 'a standard bath'], ['fluted', 'Fluted bath', 'a fluted bath'] ] },
    { id: 'light', tab: 'Lights', options: [
      ['none', 'None extra', ''], ['niche', 'Niche light', 'a light in the shower niche'],
      ['vanity', 'Under vanity', 'a light under the vanity'], ['both', 'Both', 'lights in the niche and under the vanity'] ] }
  ],

  /* the job from start to finish, in the order it happens. The first one is the "before" picture.
     name = on the picture, label + title + text = the card. tick = "inside your price". */
  steps: [
    { name: 'The old room', label: 'Before', title: 'Where it starts', text: 'An example of a tired old bathroom. Scroll and watch it become a new one.' },
    { name: 'Demolition', label: 'Strip out', title: 'The old room comes out', tick: true, text: 'Your home is protected on the way through. The shower wall is opened up and the niche is built in. If something unexpected turns up, we stop, show you and agree it with you before going on.' },
    { name: 'Pipes and electrical', label: 'Rough-in', title: 'Pipes and electrical', tick: true, rough: true },
    { name: 'Walls and floor', label: 'Preparation', title: 'Walls and floor, made right', tick: true, text: 'New wall linings where needed, and the shower floor shaped to fall to the drain.' },
    { name: 'Waterproofing', label: 'The part you never see', title: 'Waterproofing', tick: true, cert: true, text: 'Once the room is finished you never see it again, and it matters most. Applied to Australian Standards and left to cure before any tile goes on.' },
    { name: 'Tiles and grout', label: 'Tiling', title: 'Tiles and grout', tick: true, text: 'Tiles set and grouted, with flexible joints where they belong.' },
    { name: 'The finished room', label: 'Fit-off', title: 'The room you will use', tick: true, text: 'Every fitting in your written quote, fitted, sealed and checked.' }
  ],
  cert: '7-year waterproofing certificate, issued by Bella Casa Co.',

  faq: [
    ['Can the price change?', 'Your written quote is your price. It only changes if the job changes: you ask for something different, or something unexpected is uncovered once walls or floors are opened. Either way we show you and agree any cost with you before we continue.'],
    ['I tried some styles. Are they included?', 'Only what is in your written quote is included. The layouts and styles you can tap on this page are just ideas, and trying one does not add it.'],
    ['How long am I without the bathroom?', 'A bathroom renovation can take anywhere from 2 to 3 weeks, depending on how big the renovation is. Most families stay at home, so plan which bathroom everyone will use.'],
    ['When do I pay?', 'Nothing here. Your deposit and payment stages are written into your contract, which you read and sign first.']
  ],

  /* used instead of the wording above when their document is an ESTIMATE (not a fixed quote) */
  estimate: {
    finish: 'Every fitting in your written estimate, fitted, sealed and checked.',
    faq: [
      ['Can the price change?', 'It can. Your estimate is based on our conversation and your photos, so it may change once we have seen the room. If you are happy with it, we come out to confirm the final scope and price before you sign anything. Damage found behind walls or floors is not included: once we can see it, we give you a cost for the repair.'],
      ['I tried some styles. Are they included?', 'Only what is listed in your written estimate is in this price. The layouts and styles you can tap on this page are just ideas, and trying one does not add it.'],
      ['How long am I without the bathroom?', 'Your written estimate gives the expected time for your job. Plan which bathroom everyone will use.'],
      ['When do I pay?', 'Nothing here. The payment stages are listed in your written estimate, and you read and sign your contract before anything is paid.']
    ],
    /* the same, when their link holds several estimates (a number range in the sheet) */
    finishMany: 'Every fitting in the estimate you choose, fitted, sealed and checked.',
    faqMany: [
      ['Can the price change?', 'It can. Your estimates are based on our conversation and your photos, so they may change once we have seen the rooms. If you are happy to go ahead, we come out to confirm the final scope and price before you sign anything. Damage found behind walls or floors is not included: once we can see it, we give you a cost for the repair.'],
      ['I tried some styles. Are they included?', 'Only what is listed in your written estimates is in their prices. The layouts and styles you can tap on this page are just ideas, and trying one does not add it.'],
      ['How long will it take?', 'Each written estimate gives the expected time. Plan which toilet and shower everyone will use while the work is on.'],
      ['When do I pay?', 'Nothing here. The payment stages are listed in each written estimate, and you read and sign your contract before anything is paid.']
    ]
  },

  /* Customers' own words, copied letter for letter from our Google page on 23 Dec 2026 (owner asked).
     Never edit the wording without his OK (their typos included). No stars, count or Google label while he
     has 7 reviews or fewer. Never use the Amaere review (his rule about that name). */
  reviews: [
    { name: 'Heyam Kareem', text: 'I would give TEN STARS to this business if I could! Exceptional communication, outcome and price. Omar does the job with passion, precision and care.\nOmar has great suggestions that helped me making better choices.\nLoving every detail in my bathroom.\nThank you Omar!' },
    { name: 'Janine White', text: 'We couldn’t be happier with the renovation of our 3 bathrooms, the main bathroom, ensuite and powder room, all completed by Bella Casa Co. The father and son team were extremely professional, friendly and easy to work with throughout the entire process. They work well and offered great advice and helpful suggestions to achieve the best possible layouts.\nBella Case Co completely gutted all 3 bathrooms and transformed them into beautiful, modern spaces with stunning floor to ceiling tiling. All works was completed on time and of high-quality standards and we highly recommend Bella Casa Co for your next reno…. Keep up the great work!' },
    { name: 'Tasneem Ubair', text: 'Bella Casa Co completed our bathroom renovation. And we couldn\'t be happier with the result. The quality of they\'re workmanship is outstanding, and they\'re attention to detail shows in every part of the finished bathroom.\nAbdul and Omar are genuinely honest, reliable and a pleasure to deal with from start to finish. It\'s very rare to find a team who combines such high-quality work with that level of professionalism and care.\nWe highly recommend Bella Casa Co to anyone looking to renovate their bathroom.' }
  ],

  projects: [
    { id: 'black-timber-family-bathroom-renovation',  name: 'Black & Timber',  line: 'From beige laminate to hotel-style drama.' },
    { id: 'garden-bath-main-bathroom-renovation',     name: 'The Garden Bath', line: 'From heavy and dated to bright and open.' },
    { id: 'wet-room-ensuite-renovation',              name: 'The Wet Room',    line: 'One calm surface, floor to ceiling.' },
    { id: 'gold-marble-ensuite-renovation',           name: 'Gold Marble',     line: 'Gold-veined marble-look, brass and a glowing mirror.' }
  ]
};
