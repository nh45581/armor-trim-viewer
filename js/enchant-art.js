// Stylised item artwork for the Enchanting tab showcase. Each icon is a
// compact 48×48 vector silhouette coloured through the .tool-art-svg classes.

const ICONS = {
  helmet: `
    <path class="art-base" d="M9 36V23C9 13 16 7 24 7s15 6 15 16v13h-8V25H17v11z"/>
    <path class="art-hi" d="M13 24c0-7 4-12 11-13-5 2-8 6-8 13v4h-3z"/>
    <path class="art-shadow" d="M17 30h14v3H17z"/>
    <path class="art-shine" d="M22 11h4v3h-4z"/>`,
  chestplate: `
    <path class="art-base" d="M15 12l7-3 2 4 2-4 7 3 6 7-6 4v13H15V23l-6-4z"/>
    <path class="art-hi" d="M19 12l3-1 2 4-4 2zM29 12l-3-1-2 4 4 2z"/>
    <path class="art-shadow" d="M15 32h18v4H15z"/>
    <path class="art-shine" d="M23 14h2v11h-2z"/>`,
  leggings: `
    <path class="art-base" d="M13 10h22l2 30h-9l-3-17-3 17h-9z"/>
    <path class="art-hi" d="M16 12h6l-1 24h-4z"/>
    <path class="art-shadow" d="M13 10h22v4H13z"/>
    <path class="art-shine" d="M22 14h4v4h-4z"/>`,
  boots: `
    <path class="art-base" d="M8 14h11v16h7v8H8zM29 14h11v16h7v8H29z"/>
    <path class="art-hi" d="M9 15h4v15h-4zM30 15h4v15h-4z"/>
    <path class="art-shadow" d="M8 34h9v4H8zM29 34h9v4h-9z"/>
    <path class="art-shine" d="M19 18h3v9h-3zM40 18h3v9h-3z"/>`,
  sword: `
    <g transform="rotate(45 24 24)">
      <rect class="art-wood" x="21" y="29" width="6" height="12" rx="1"/>
      <rect class="art-wood-hi" x="21" y="29" width="2" height="12"/>
      <rect class="art-base" x="13" y="26" width="22" height="4" rx="1.5"/>
      <path class="art-base" d="M20 5h8v23l-4 4-4-4z"/>
      <path class="art-hi" d="M20 5h3v22l-3 1z"/>
      <path class="art-shine" d="M22 9h2v10h-2z"/>
    </g>`,
  spear: `
    <g transform="rotate(38 24 24)">
      <rect class="art-wood" x="22" y="16" width="4" height="28" rx="1.5"/>
      <rect class="art-wood-hi" x="22" y="18" width="1.5" height="24"/>
      <path class="art-base" d="M24 3l5 11-5 3-5-3z"/>
      <path class="art-hi" d="M24 3l2 11h-2z"/>
      <rect class="art-base" x="19" y="16" width="10" height="3" rx="1"/>
    </g>`,
  axe: `
    <rect class="art-wood" x="22" y="13" width="4" height="30" rx="1.5"/>
    <rect class="art-wood-hi" x="22" y="15" width="1.5" height="26"/>
    <path class="art-base" d="M17 7h15c4 4 4 10 1 14H17c4-4 4-10 0-14z"/>
    <path class="art-hi" d="M19 9h5c2 3 2 7 0 11h-5c2-4 2-8 0-11z"/>
    <path class="art-shine" d="M28 9h3c2 3 2 7 0 11h-3c1-4 1-8 0-11z"/>`,
  pickaxe: `
    <rect class="art-wood" x="22" y="16" width="4" height="27" rx="1.5"/>
    <rect class="art-wood-hi" x="22" y="18" width="1.5" height="23"/>
    <path class="art-base" d="M7 16C13 7 35 7 41 16l-4 4c-5-5-21-5-26 0z"/>
    <path class="art-hi" d="M12 14c6-3 18-3 24 0l2 2c-6-4-22-4-28 0z"/>
    <path class="art-shine" d="M21 8h6v3h-6z"/>`,
  shovel: `
    <g transform="rotate(28 24 24)">
      <rect class="art-wood" x="22" y="18" width="4" height="25" rx="1.5"/>
      <rect class="art-wood-hi" x="22" y="20" width="1.5" height="21"/>
      <path class="art-base" d="M24 4c6 2 8 8 7 15l-7 5-7-5c-1-7 1-13 7-15z"/>
      <path class="art-hi" d="M21 7c-2 2-3 6-3 11l3 2z"/>
      <path class="art-shine" d="M24 6c2 1 3 3 4 6h-4z"/>
    </g>`,
  hoe: `
    <g transform="rotate(28 24 24)">
      <rect class="art-wood" x="22" y="14" width="4" height="29" rx="1.5"/>
      <rect class="art-wood-hi" x="22" y="16" width="1.5" height="25"/>
      <path class="art-base" d="M13 8h18v5H19v5h-6z"/>
      <path class="art-hi" d="M15 9h13v2H17v5h-2z"/>
    </g>`,
  mace: `
    <g transform="rotate(35 24 24)">
      <rect class="art-wood" x="22" y="22" width="4" height="22" rx="1.5"/>
      <rect class="art-wood-hi" x="22" y="24" width="1.5" height="18"/>
      <rect class="art-base" x="13" y="4" width="22" height="21" rx="5"/>
      <rect class="art-hi" x="16" y="7" width="7" height="7" rx="2"/>
      <rect class="art-shadow" x="25" y="16" width="7" height="7" rx="2"/>
      <rect class="art-base" x="19" y="24" width="10" height="4" rx="1"/>
      <path class="art-shine" d="M19 10h2v2h-2z"/>
    </g>`,
  bow: `
    <path class="art-line-wood" d="M14 7c19 7 19 27 0 34"/>
    <path class="art-string" d="M14 7c-3 11-3 23 0 34"/>
    <rect class="art-wood" x="11" y="4" width="5" height="7" rx="1.5"/>
    <rect class="art-wood" x="11" y="37" width="5" height="7" rx="1.5"/>
    <path class="art-steel-hi" d="M13 24h25" stroke="#dbe4ed" stroke-width="2" stroke-linecap="round"/>
    <path class="art-steel-hi" d="M40 24l-7-4v8z"/>
    <path class="art-accent" d="M13 20l5 4-5 4z"/>`,
  crossbow: `
    <path class="art-line-wood" d="M7 21C11 10 37 10 41 21"/>
    <path class="art-string" d="M8 21L24 27l16-6"/>
    <rect class="art-wood" x="21" y="14" width="6" height="28" rx="2"/>
    <rect class="art-wood-hi" x="22" y="18" width="1.5" height="21"/>
    <rect class="art-steel" x="22" y="9" width="4" height="10" rx="1"/>
    <path class="art-steel-hi" d="M24 4l3 6h-6z"/>
    <rect class="art-base" x="20" y="35" width="8" height="5" rx="2"/>`,
  trident: `
    <g transform="rotate(32 24 24)">
      <rect class="art-accent-2" x="22" y="18" width="4" height="26" rx="1.5"/>
      <path class="art-accent" d="M12 5v11c0 4 3 7 8 7h8c5 0 8-3 8-7V5h-5v10c0 2-1 3-3 3h-8c-2 0-3-1-3-3V5z"/>
      <rect class="art-accent" x="21" y="2" width="6" height="13" rx="1"/>
      <rect class="art-accent-2" x="19" y="20" width="10" height="3" rx="1"/>
    </g>`,
  shears: `
    <g transform="rotate(-20 24 24)">
      <path class="art-steel" d="M21 25L11 6l5-2 8 18z"/>
      <path class="art-steel-hi" d="M27 25L37 6l-5-2-8 18z"/>
      <path class="art-steel" d="M22 25l-6 11" stroke="#aeb8c4" stroke-width="3" stroke-linecap="round"/>
      <path class="art-steel-hi" d="M26 25l6 11" stroke="#dbe4ed" stroke-width="3" stroke-linecap="round"/>
      <circle cx="15" cy="38" r="5" fill="none" stroke="#dbe4ed" stroke-width="3"/>
      <circle cx="33" cy="38" r="5" fill="none" stroke="#aeb8c4" stroke-width="3"/>
      <circle class="art-dark" cx="24" cy="25" r="2"/>`,
  fishing_rod: `
    <path class="art-line-wood" d="M9 41L36 7"/>
    <path class="art-string" d="M36 7c4 8 3 21-7 29"/>
    <path class="art-line-accent" d="M29 36c0 5 6 5 6 0"/>
    <rect class="art-wood-hi" x="8" y="37" width="8" height="4" rx="2" transform="rotate(-52 12 39)"/>`,
  flint_and_steel: `
    <path class="art-steel" d="M10 10h24a8 8 0 0 1 0 16h-7v-4h7a4 4 0 0 0 0-8H10z"/>
    <path class="art-steel-hi" d="M10 10h15v4H10z"/>
    <path class="art-dark" d="M15 25l13 2 9 12-14 5-9-8z"/>
    <path class="art-base" d="M18 28l7 1-2 6z"/>
    <path class="art-shine" d="M29 35l5 1 2 4-5 1z"/>`,
  brush: `
    <g transform="rotate(38 24 24)">
      <rect class="art-wood" x="22" y="20" width="4" height="24" rx="1.5"/>
      <rect class="art-steel" x="19" y="19" width="10" height="4" rx="1"/>
      <path class="art-accent" d="M14 5h20v10c0 4-4 6-10 6s-10-2-10-6z"/>
      <path class="art-accent-2" d="M16 7h16v3H16z"/>
      <path class="art-wood-hi" d="M23 12v6h2v-6z" opacity=".5"/>
    </g>`,
  shield: `
    <path class="art-base" d="M10 8h28v14c0 10-8 16-14 20-6-4-14-10-14-20z"/>
    <path class="art-accent" d="M14 12h20v10c0 7-5 11-10 14-5-3-10-7-10-14z"/>
    <circle class="art-steel-hi" cx="24" cy="22" r="4"/>
    <circle class="art-steel" cx="24" cy="22" r="1.8"/>`,
  elytra: `
    <path class="art-base" d="M23 10C16 10 7 15 6 26c4 4 9 5 13 2 3-3 4-8 4-12z"/>
    <path class="art-base" d="M25 10c7 0 16 5 17 16-4 4-9 5-13 2-3-3-4-8-4-12z"/>
    <path class="art-hi" d="M21 13c-5 1-10 5-12 12 3 2 6 3 9 2 2-3 3-8 3-14zM27 13c5 1 10 5 12 12-3 2-6 3-9 2-2-3-3-8-3-14z"/>
    <path class="art-shadow" d="M22 10h4v14h-4z"/>
    <path class="art-shine" d="M23 8h2v16h-2z"/>`,
  compass: `
    <circle class="art-base" cx="24" cy="24" r="18"/>
    <circle class="art-steel" cx="24" cy="24" r="14"/>
    <circle class="art-dark" cx="24" cy="24" r="10"/>
    <path class="art-red" d="M24 13l5 11-5 2z"/>
    <path class="art-steel-hi" d="M24 35l-5-11 5-2z"/>
    <circle class="art-steel-hi" cx="24" cy="24" r="2"/>`,
  recovery_compass: `
    <circle class="art-base" cx="24" cy="24" r="18"/>
    <circle class="art-accent" cx="24" cy="24" r="14" opacity=".35"/>
    <circle class="art-dark" cx="24" cy="24" r="10"/>
    <path class="art-accent" d="M24 13l5 11-5 2z"/>
    <path class="art-steel-hi" d="M24 35l-5-11 5-2z"/>
    <path class="art-accent" d="M24 17v14M17 24h14" stroke="#7fe9d6" stroke-width="1" opacity=".55"/>
    <circle class="art-accent" cx="24" cy="24" r="2"/>`,
  carrot_on_a_stick: `
    <g transform="rotate(35 24 24)">
      <rect class="art-wood" x="22" y="17" width="4" height="27" rx="1.5"/>
      <rect class="art-wood-hi" x="22" y="19" width="1.5" height="23"/>
      <path class="art-orange" d="M24 6c6 2 8 9 5 15l-5 6-5-6C16 15 18 8 24 6z"/>
      <path class="art-shadow" d="M21 11c-2 3-2 7 0 11l3 3v-6z"/>
      <path class="art-green" d="M24 6c-3-2-6-2-8 0 3 2 6 2 8 1zm0 0c3-2 6-2 8 0-3 2-6 2-8 1z"/>
    </g>`,
  warped_fungus_on_a_stick: `
    <g transform="rotate(35 24 24)">
      <rect class="art-wood" x="22" y="18" width="4" height="26" rx="1.5"/>
      <rect class="art-wood-hi" x="22" y="20" width="1.5" height="22"/>
      <path class="art-accent" d="M12 17c0-8 6-13 12-13s12 5 12 13c-3 2-6 1-8 0-2 2-6 2-8 0-2 1-5 2-8 0z"/>
      <path class="art-accent-2" d="M16 12c2-4 5-5 8-5s6 1 8 5c-3 1-5 0-8 0s-5 1-8 0z"/>
      <rect class="art-steel-hi" x="21" y="17" width="6" height="8" rx="2"/>
    </g>`,
  carved_pumpkin: `
    <rect class="art-green" x="22" y="5" width="4" height="6" rx="1.5"/>
    <path class="art-accent" d="M9 23c0-8 6-13 15-13s15 5 15 13-6 14-15 14S9 31 9 23z"/>
    <path class="art-accent-2" d="M11 21c1-6 5-9 11-9-5 2-8 5-9 10z"/>
    <path class="art-dark" d="M16 21l7-4-2 6zM32 21l-7-4 2 6z"/>
    <path class="art-dark" d="M15 28c4 1 5 2 9 2s5-1 9-2c-2 5-5 6-9 6s-7-1-9-6z"/>`,
};

export function toolArt(kind) {
  return `<svg class="tool-art-svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${ICONS[kind] ?? ICONS.sword}</svg>`;
}
