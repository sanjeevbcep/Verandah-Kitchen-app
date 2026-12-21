const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '..', 'public', 'images', 'dishes');
fs.mkdirSync(outDir, { recursive: true });

const dishes = [
  { file: 'paneer-tikka.svg', title: 'Paneer Tikka', bg1: '#F7E7D5', bg2: '#E4B88E', accent: '#B84A39', ring: '#1B4332', motif: 'skewer' },
  { file: 'lotus-stem.svg', title: 'Crispy Lotus Stem', bg1: '#F4EAE0', bg2: '#DFC3A8', accent: '#A65D2E', ring: '#2D6A4F', motif: 'rings' },
  { file: 'pepper-chicken.svg', title: 'Pepper Chicken', bg1: '#EFE5DA', bg2: '#D2A689', accent: '#6E2C1E', ring: '#1B4332', motif: 'bowl' },
  { file: 'dahi-puri.svg', title: 'Dahi Puri Chaat', bg1: '#F8F0DF', bg2: '#E6D0A7', accent: '#4E7A5B', ring: '#8E622A', motif: 'puri' },
  { file: 'dal-verandah.svg', title: 'Dal Verandah', bg1: '#F0E3D6', bg2: '#C79F7D', accent: '#4A2B1D', ring: '#B07D3B', motif: 'bowl' },
  { file: 'butter-chicken.svg', title: 'Butter Chicken', bg1: '#FBE8DA', bg2: '#E8B18B', accent: '#C85A2A', ring: '#1B4332', motif: 'bowl' },
  { file: 'palak-paneer.svg', title: 'Palak Paneer', bg1: '#E7F0E9', bg2: '#B6D0BE', accent: '#2D6A4F', ring: '#1B4332', motif: 'palak' },
  { file: 'biryani.svg', title: 'Subz Biryani', bg1: '#F7ECD9', bg2: '#E2C391', accent: '#B07D3B', ring: '#1B4332', motif: 'biryani' },
  { file: 'rogan-josh.svg', title: 'Lamb Rogan Josh', bg1: '#F5E2DC', bg2: '#D19A8C', accent: '#8A2C22', ring: '#1B4332', motif: 'bowl' },
  { file: 'garlic-naan.svg', title: 'Garlic Naan', bg1: '#F6EEE0', bg2: '#DEC7A0', accent: '#9B6B36', ring: '#2D6A4F', motif: 'naan' },
  { file: 'tandoori-roti.svg', title: 'Tandoori Roti', bg1: '#F4EAE0', bg2: '#D6B896', accent: '#8B5A2B', ring: '#1B4332', motif: 'roti' },
  { file: 'cheese-kulcha.svg', title: 'Cheese Kulcha', bg1: '#F9F0DD', bg2: '#E6CFA0', accent: '#B07D3B', ring: '#1B4332', motif: 'naan' },
  { file: 'jeera-rice.svg', title: 'Jeera Rice', bg1: '#F7F5EE', bg2: '#E2DAC6', accent: '#6E5A3E', ring: '#2D6A4F', motif: 'rice' },
  { file: 'mango-lassi.svg', title: 'Mango Lassi', bg1: '#FDF1D6', bg2: '#F2CC7B', accent: '#D68910', ring: '#1B4332', motif: 'glass' },
  { file: 'kokum-cooler.svg', title: 'Kokum Cooler', bg1: '#FBE5EA', bg2: '#DDA0AE', accent: '#9E2A47', ring: '#1B4332', motif: 'glass' },
  { file: 'masala-chai.svg', title: 'Masala Chai', bg1: '#F3E8DD', bg2: '#D3B091', accent: '#7D4E2D', ring: '#1B4332', motif: 'cup' },
  { file: 'cold-coffee.svg', title: 'Cold Coffee', bg1: '#EEE6DF', bg2: '#C2A894', accent: '#4E342E', ring: '#1B4332', motif: 'glass' },
  { file: 'gulab-jamun.svg', title: 'Gulab Jamun', bg1: '#F8E8DA', bg2: '#DFB695', accent: '#6E351A', ring: '#B07D3B', motif: 'jamun' },
  { file: 'panna-cotta.svg', title: 'Panna Cotta', bg1: '#FAF3EC', bg2: '#E6CFC4', accent: '#B84A39', ring: '#1B4332', motif: 'dessert' },
];

function motifSvg(d) {
  switch (d.motif) {
    case 'skewer':
      return `
        <line x1="58" y1="158" x2="182" y2="82" stroke="#5C4033" stroke-width="4" stroke-linecap="round"/>
        <rect x="78" y="114" width="32" height="32" rx="8" fill="${d.accent}" transform="rotate(-31 94 130)"/>
        <rect x="108" y="96" width="32" height="32" rx="8" fill="#E07A3F" transform="rotate(-31 124 112)"/>
        <rect x="138" y="78" width="28" height="28" rx="8" fill="#4E7A5B" transform="rotate(-31 152 92)"/>
        <circle cx="88" cy="148" r="6" fill="#2D6A4F"/>
        <circle cx="160" cy="142" r="5" fill="#FBF2E1" opacity="0.8"/>`;
    case 'rings':
      return `
        <circle cx="102" cy="112" r="24" fill="${d.accent}" opacity="0.9"/>
        <circle cx="102" cy="112" r="8" fill="${d.bg1}"/>
        <circle cx="142" cy="128" r="24" fill="#C47A40" opacity="0.95"/>
        <circle cx="142" cy="128" r="8" fill="${d.bg1}"/>
        <circle cx="122" cy="96" r="20" fill="${d.accent}" opacity="0.78"/>
        <circle cx="122" cy="96" r="6" fill="${d.bg1}"/>`;
    case 'puri':
      return `
        <circle cx="96" cy="134" r="20" fill="#D59A54"/>
        <circle cx="144" cy="134" r="20" fill="#D59A54"/>
        <circle cx="120" cy="100" r="20" fill="#E0A960"/>
        <circle cx="96" cy="129" r="10" fill="#FFFDF8"/>
        <circle cx="144" cy="129" r="10" fill="#FFFDF8"/>
        <circle cx="120" cy="95" r="10" fill="#FFFDF8"/>
        <circle cx="96" cy="127" r="4" fill="${d.accent}"/>
        <circle cx="144" cy="127" r="4" fill="#B84A39"/>
        <circle cx="120" cy="93" r="4" fill="${d.accent}"/>`;
    case 'palak':
      return `
        <circle cx="120" cy="120" r="52" fill="${d.accent}"/>
        <rect x="92" y="96" width="22" height="22" rx="4" fill="#FAF7F2"/>
        <rect x="122" y="106" width="22" height="22" rx="4" fill="#FAF7F2"/>
        <rect x="104" y="128" width="22" height="22" rx="4" fill="#F3EEE5"/>
        <path d="M98 110 Q120 82 146 112" stroke="#FBF2E1" stroke-width="2.5" fill="none" opacity="0.65"/>`;
    case 'biryani':
      return `
        <ellipse cx="120" cy="122" rx="58" ry="44" fill="#F9F4E8"/>
        <ellipse cx="120" cy="116" rx="46" ry="30" fill="#E7C26E" opacity="0.6"/>
        <circle cx="102" cy="110" r="5" fill="#B84A39"/>
        <circle cx="136" cy="124" r="5" fill="#2D6A4F"/>
        <circle cx="126" cy="100" r="4" fill="#8E622A"/>
        <path d="M84 128 Q120 144 156 128" stroke="#B07D3B" stroke-width="3" fill="none"/>`;
    case 'naan':
      return `
        <path d="M68 134 C66 94 114 70 156 84 C178 92 178 132 146 150 C118 166 70 162 68 134Z" fill="#E8CE9C" stroke="${d.accent}" stroke-width="2"/>
        <ellipse cx="108" cy="106" rx="10" ry="6" fill="#C49A5C" opacity="0.7"/>
        <ellipse cx="140" cy="122" rx="12" ry="7" fill="#C49A5C" opacity="0.65"/>
        <ellipse cx="102" cy="134" rx="8" ry="5" fill="#B07D3B" opacity="0.5"/>
        <circle cx="124" cy="112" r="3" fill="#2D6A4F"/>
        <circle cx="132" cy="104" r="2.5" fill="#2D6A4F"/>
        <circle cx="116" cy="126" r="2.5" fill="#2D6A4F"/>`;
    case 'roti':
      return `
        <circle cx="120" cy="120" r="54" fill="#DCB98C" stroke="${d.accent}" stroke-width="2"/>
        <circle cx="102" cy="104" r="7" fill="#A67444" opacity="0.55"/>
        <circle cx="140" cy="112" r="9" fill="#A67444" opacity="0.5"/>
        <circle cx="114" cy="142" r="8" fill="#A67444" opacity="0.45"/>`;
    case 'rice':
      return `
        <circle cx="120" cy="120" r="54" fill="#FFFDF8" stroke="#D8CDBA" stroke-width="2"/>
        <rect x="96" y="102" width="8" height="2.5" rx="1.2" fill="${d.accent}" transform="rotate(24 100 103)"/>
        <rect x="132" y="108" width="8" height="2.5" rx="1.2" fill="${d.accent}" transform="rotate(-18 136 109)"/>
        <rect x="112" y="128" width="8" height="2.5" rx="1.2" fill="${d.accent}" transform="rotate(42 116 129)"/>
        <rect x="138" y="136" width="7" height="2.5" rx="1.2" fill="${d.accent}" transform="rotate(-35 141 137)"/>
        <circle cx="120" cy="112" r="4" fill="#2D6A4F"/>`;
    case 'glass':
      return `
        <path d="M90 74 L150 74 L140 166 C139 172 101 172 100 166 Z" fill="${d.accent}" opacity="0.9"/>
        <path d="M90 74 L150 74 L148 92 L92 92 Z" fill="#FFFDF8" opacity="0.82"/>
        <line x1="128" y1="54" x2="118" y2="140" stroke="#1B4332" stroke-width="4" stroke-linecap="round"/>
        <circle cx="112" cy="84" r="3" fill="#2D6A4F"/>
        <circle cx="130" cy="82" r="3.5" fill="#2D6A4F"/>`;
    case 'cup':
      return `
        <rect x="86" y="96" width="60" height="58" rx="12" fill="#FFFDFA" stroke="${d.ring}" stroke-width="2.5"/>
        <path d="M146 108 C166 108 166 140 146 140" fill="none" stroke="${d.ring}" stroke-width="4"/>
        <ellipse cx="116" cy="104" rx="25" ry="7" fill="${d.accent}"/>
        <path d="M104 82 Q108 70 104 60" stroke="${d.accent}" stroke-width="2.5" fill="none" opacity="0.55" stroke-linecap="round"/>
        <path d="M124 80 Q128 68 124 58" stroke="${d.accent}" stroke-width="2.5" fill="none" opacity="0.55" stroke-linecap="round"/>`;
    case 'jamun':
      return `
        <circle cx="100" cy="130" r="22" fill="${d.accent}"/>
        <circle cx="140" cy="128" r="22" fill="${d.accent}"/>
        <circle cx="120" cy="96" r="22" fill="#7E3E1F"/>
        <circle cx="94" cy="122" r="5" fill="#FBF2E1" opacity="0.35"/>
        <circle cx="134" cy="120" r="5" fill="#FBF2E1" opacity="0.35"/>
        <circle cx="114" cy="88" r="5" fill="#FBF2E1" opacity="0.35"/>
        <circle cx="120" cy="92" r="2.5" fill="#6BBF59"/>`;
    case 'dessert':
      return `
        <path d="M84 146 L94 98 C96 90 144 90 146 98 L156 146 Z" fill="#FFFDF8" stroke="#E8E0D2" stroke-width="2"/>
        <ellipse cx="120" cy="96" rx="26" ry="9" fill="${d.accent}"/>
        <circle cx="112" cy="92" r="6" fill="#8A2C22"/>
        <circle cx="128" cy="94" r="5" fill="#9E2A47"/>
        <path d="M120 82 Q132 76 134 86 Q124 88 120 82Z" fill="#2D6A4F"/>`;
    default:
      return `
        <circle cx="120" cy="120" r="52" fill="${d.accent}"/>
        <path d="M88 112 Q120 92 152 112" stroke="#FBF2E1" stroke-width="4" fill="none" opacity="0.5" stroke-linecap="round"/>
        <circle cx="112" cy="124" r="5" fill="#2D6A4F"/>
        <circle cx="130" cy="116" r="4" fill="#FBF2E1" opacity="0.75"/>`;
  }
}

for (const d of dishes) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <defs>
    <radialGradient id="bg" cx="50%" cy="40%" r="70%">
      <stop offset="0%" stop-color="${d.bg1}"/>
      <stop offset="100%" stop-color="${d.bg2}"/>
    </radialGradient>
  </defs>
  <rect width="240" height="240" fill="url(#bg)"/>
  <circle cx="120" cy="120" r="82" fill="#FFFDFA" opacity="0.88"/>
  <circle cx="120" cy="120" r="76" fill="none" stroke="${d.ring}" stroke-width="1.5" opacity="0.28"/>
  ${motifSvg(d)}
  <text x="120" y="218" text-anchor="middle" font-family="Georgia, serif" font-size="13" font-weight="600" fill="#1B4332">${d.title}</text>
</svg>`;
  fs.writeFileSync(path.join(outDir, d.file), svg, 'utf8');
}

console.log(`Generated ${dishes.length} dish illustrations in public/images/dishes/`);
