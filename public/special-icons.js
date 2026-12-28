'use strict';
/* Hexa Clash 2.0 special-card icons.
   Reference style: one detailed game icon per card, each with its own
   colour and glow inside a hex tile. These are cropped designer badge assets (public/img/special/*.webp, no emoji).
   In-game tiles keep the faction (blue/red) border; only the icon and
   its glow carry the card's own colour. */
(function(root){
  const META={
    lock:   {color:'#7dd3fc',deep:'#0369a1',label:'Lock'},
    bomb:   {color:'#ff4d4d',deep:'#991b1b',label:'Bomb'},
    reverse:{color:'#a855f7',deep:'#581c87',label:'Reverse'},
    seal:   {color:'#94a3b8',deep:'#475569',label:'Seal'},
    boost:  {color:'#4ade80',deep:'#166534',label:'Boost'},
    weaken: {color:'#c084fc',deep:'#6b21a8',label:'Weaken'},
    wild:   {color:'#facc15',deep:'#854d0e',label:'Wild'},
    extra:  {color:'#f59e0b',deep:'#92400e',label:'Combo'},
    swap:   {color:'#f472b6',deep:'#155e75',label:'Steal'},
    copy:   {color:'#22d3ee',deep:'#155e75',label:'Copy'},
    repair: {color:'#2dd4bf',deep:'#0f766e',label:'Repair'}
  };
  let uid=0;
  // Icon artwork in a 64x64 box. `g` = gradient id, `c` = main colour.
  const ART={
    lock:(g,c)=>`<path d="M22 30v-6a10 10 0 0 1 20 0v6" fill="none" stroke="url(#${g})" stroke-width="6" stroke-linecap="round"/>
      <rect x="16" y="29" width="32" height="25" rx="5" fill="url(#${g})"/>
      <rect x="16" y="29" width="32" height="8" rx="4" fill="#fff" opacity=".28"/>
      <circle cx="32" cy="40" r="4.4" fill="#082f49"/><rect x="30.2" y="42" width="3.6" height="7" rx="1.8" fill="#082f49"/>`,
    bomb:(g,c)=>`<circle cx="29" cy="39" r="17" fill="url(#${g})"/>
      <ellipse cx="22" cy="31" rx="6" ry="4" fill="#fff" opacity=".45" transform="rotate(-30 22 31)"/>
      <rect x="38" y="17" width="9" height="7" rx="2" fill="#7f1d1d" transform="rotate(35 42 20)"/>
      <path d="M45 15q6-7 11-5" fill="none" stroke="#fbbf24" stroke-width="3" stroke-linecap="round"/>
      <path d="M56 4v7M51 7l5 4M60 9l-5 3" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/>`,
    reverse:(g,c)=>`<path d="M14 24h26l-7-8M50 40H24l7 8" fill="none" stroke="url(#${g})" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M14 24h26l-7-8M50 40H24l7 8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>`,
    seal:(g,c)=>`<path d="M18 14h28l6 6v24l-6 6H18l-6-6V20z" fill="url(#${g})"/>
      <path d="M18 14h28l6 6H12z" fill="#fff" opacity=".25"/>
      <path d="M24 24l16 16M40 24L24 40" stroke="#1e293b" stroke-width="6" stroke-linecap="round"/>
      <circle cx="18" cy="20" r="2.4" fill="#334155"/><circle cx="46" cy="20" r="2.4" fill="#334155"/>
      <circle cx="18" cy="44" r="2.4" fill="#334155"/><circle cx="46" cy="44" r="2.4" fill="#334155"/>`,
    boost:(g,c)=>`<path d="M32 8l16 18H39v16H25V26H16z" fill="url(#${g})"/>
      <path d="M32 8l16 18H39v16h-7z" fill="#fff" opacity=".22"/>
      <rect x="24" y="47" width="16" height="4" rx="2" fill="${c}"/><rect x="27" y="54" width="10" height="4" rx="2" fill="${c}" opacity=".7"/>`,
    weaken:(g,c)=>`<rect x="24" y="8" width="16" height="4" rx="2" fill="${c}"/><rect x="27" y="15" width="10" height="4" rx="2" fill="${c}" opacity=".7"/>
      <path d="M32 56L16 38h9V22h14v16h9z" fill="url(#${g})"/>
      <path d="M32 56L16 38h9V22h7z" fill="#fff" opacity=".22"/>`,
    wild:(g,c)=>`<path d="M32 6l5 14 12-9-6 14 15 2-13 8 10 11-15-4-2 15-8-13-12 9 5-15-15-3 13-7-9-12 14 5z" fill="url(#${g})"/>
      <circle cx="32" cy="32" r="7" fill="#fff" opacity=".9"/><circle cx="32" cy="32" r="3.6" fill="#f0abfc"/>
      <path d="M12 12l2 5M52 10l-1 6M54 50l-5 2" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/>`,
    extra:(g,c)=>`<path d="M36 5L16 37h13l-5 22L46 27H32z" fill="url(#${g})"/>
      <path d="M36 5L16 37h13l-2 9L40 24h-8z" fill="#fff" opacity=".3"/>
      <path d="M12 20a24 24 0 0 0-2 18M52 44a24 24 0 0 0 2-18" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
    swap:(g,c)=>`<circle cx="21" cy="21" r="8" fill="url(#${g})"/><circle cx="43" cy="43" r="8" fill="url(#${g})"/>
      <circle cx="18" cy="18" r="2.6" fill="#fff" opacity=".8"/><circle cx="40" cy="40" r="2.6" fill="#fff" opacity=".8"/>
      <path d="M34 14a15 15 0 0 1 13 11l-5-1 4 8 7-7-6-1a20 20 0 0 0-13-10zM30 50a15 15 0 0 1-13-11l5 1-4-8-7 7 6 1a20 20 0 0 0 13 10z" fill="${c}"/>`,
    copy:(g,c)=>`<path d="M24 10l14 8v16l-14 8-14-8V18z" fill="none" stroke="${c}" stroke-width="4.5" stroke-linejoin="round" opacity=".65"/>
      <path d="M40 22l14 8v16l-14 8-14-8V30z" fill="url(#${g})" fill-opacity=".28" stroke="url(#${g})" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M40 30l7 4v8l-7 4-7-4v-8z" fill="#fff" opacity=".35"/>`,
    repair:(g,c)=>`<path d="M42 8a11 11 0 0 0-10 15L14 41a6 6 0 1 0 9 9l18-18A11 11 0 0 0 56 22l-8 8-8-3-3-8z" fill="url(#${g})"/>
      <path d="M20 14l24 24M14 20l24 24" stroke="${c}" stroke-width="5" stroke-linecap="round" opacity=".0"/>
      <path d="M46 42l8 8M50 38l8 8" stroke="${c}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="18" cy="46" r="3" fill="#042f2e"/>`
  };
  function svg(id,opts){
    opts=opts||{};
    const m=META[id]||META.wild;
    const attrs=[
      opts.x!=null?`x="${opts.x}"`:'',
      opts.y!=null?`y="${opts.y}"`:'',
      opts.width!=null?`width="${opts.width}"`:'',
      opts.height!=null?`height="${opts.height}"`:'',
      opts.className?`class="${opts.className}"`:'',
      `style="filter:drop-shadow(0 0 5px ${opts.faction?(opts.faction==='red'?'#fb7185':'#38bdf8'):m.color}) drop-shadow(0 0 12px ${opts.faction?(opts.faction==='red'?'#fb718566':'#38bdf866'):m.color+'66'})"`
    ].filter(Boolean).join(' ');
    // Cropped designer badge. Collection keeps its own frame colour;
    // in battle use the variant whose ORIGINAL bevelled frame itself is
    // recoloured to the faction colour matching number tiles
    // (blue #38bdf8 / red #fb7185) — no extra outline drawn over it.
    const file=opts.faction?`${id}-${opts.faction}`:id;
    // Crop the badge's transparent margin (content bbox 16,14-248,276 of
    // 264x289) so the badge fills the whole pointy-top cell, exactly the
    // same size as a score tile (viewBox ratio sqrt(3):2).
    return `<svg ${attrs} viewBox="0 0 55.4 64" role="img" aria-label="${m.label}" data-special-icon="${id}">`+
      `<image href="/img/special/${file}.webp?v=20261228v47" x="-3.82" y="-3.42" width="63.04" height="70.59" preserveAspectRatio="none"/></svg>`;
  }
  const api={META,svg,ids:Object.keys(META)};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.SpecialIcons=api;
})(typeof window!=='undefined'?window:globalThis);
