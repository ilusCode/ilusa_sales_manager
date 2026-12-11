/**
 * Widths of the bars and spaces of each Code 128 symbol, by value, in modules: it starts with a
 * bar. 103 to 105 start the code in sets A, B and C; 106 ends it.
 */
const PATTERNS = [
  '212222',
  '222122',
  '222221',
  '121223',
  '121322',
  '131222',
  '122213',
  '122312',
  '132212',
  '221213',
  '221312',
  '231212',
  '112232',
  '122132',
  '122231',
  '113222',
  '123122',
  '123221',
  '223211',
  '221132',
  '221231',
  '213212',
  '223112',
  '312131',
  '311222',
  '321122',
  '321221',
  '312212',
  '322112',
  '322211',
  '212123',
  '212321',
  '232121',
  '111323',
  '131123',
  '131321',
  '112313',
  '132113',
  '132311',
  '211313',
  '231113',
  '231311',
  '112133',
  '112331',
  '132131',
  '113123',
  '113321',
  '133121',
  '313121',
  '211331',
  '231131',
  '213113',
  '213311',
  '213131',
  '311123',
  '311321',
  '331121',
  '312113',
  '312311',
  '332111',
  '314111',
  '221411',
  '431111',
  '111224',
  '111422',
  '121124',
  '121421',
  '141122',
  '141221',
  '112214',
  '112412',
  '122114',
  '122411',
  '142112',
  '142211',
  '241211',
  '221114',
  '413111',
  '241112',
  '134111',
  '111242',
  '121142',
  '121241',
  '114212',
  '124112',
  '124211',
  '411212',
  '421112',
  '421211',
  '212141',
  '214121',
  '412121',
  '111143',
  '111341',
  '131141',
  '114113',
  '114311',
  '411113',
  '411311',
  '113141',
  '114131',
  '311141',
  '411131',
  '211412',
  '211214',
  '211232',
  '2331112',
];

const START_B = 104;
const START_C = 105;
const TO_B = 100;
const STOP = 106;

/** The values to draw: digits go in pairs, in set C, so the code is shorter. */
export function code128Values(text: string): number[] {
  if (!/^[\x20-\x7E]+$/.test(text)) throw new Error('Only printable ASCII can be encoded.');
  const pairs = /^\d{4,}$/.test(text) ? text.length - (text.length % 2) : 0;
  const values = pairs ? [START_C] : [START_B];
  for (let i = 0; i < pairs; i += 2) values.push(Number(text.slice(i, i + 2)));
  if (pairs && pairs < text.length) values.push(TO_B);
  for (const character of text.slice(pairs)) values.push(character.charCodeAt(0) - 32);
  const checksum = values.reduce((sum, value, i) => sum + value * Math.max(i, 1), 0) % 103;
  return [...values, checksum, STOP];
}

/** Widths of the bars and spaces, in modules, starting with a bar. */
export function code128(text: string): number[] {
  return code128Values(text).flatMap((value) => [...PATTERNS[value]].map(Number));
}
