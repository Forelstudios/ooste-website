// De drie uitvoeringen uit Daans voorbeelden
export const COLORS = [
  { name: 'Bordeaux', leather: '#4a0f10', metal: '#d4a64a' },
  { name: 'Groen',    leather: '#0f2a1d', metal: '#d4a64a' },
  { name: 'Navy',     leather: '#101729', metal: '#c9ccd2' },
];

// URL-params voor screenshots: ?p=<0..1> vaste scrollstand, r=<rad> vaste rotatie, c=<0|1|2> kleur, menu=1
export const query = new URLSearchParams(location.search);
