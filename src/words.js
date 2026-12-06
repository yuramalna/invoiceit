// Wording helpers for the bilingual (English / Ukrainian) invoice format:
// amounts spelled out in both languages and long-form dates.

const EN_ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_SCALES = ['', 'thousand', 'million', 'billion'];

const UK_ONES_MASCULINE = ['', 'один', 'два', 'три', 'чотири', 'пʼять', 'шість', 'сім', 'вісім', 'девʼять'];
const UK_ONES_FEMININE = ['', 'одна', 'дві', 'три', 'чотири', 'пʼять', 'шість', 'сім', 'вісім', 'девʼять'];
const UK_TEENS = [
  'десять', 'одинадцять', 'дванадцять', 'тринадцять', 'чотирнадцять',
  'пʼятнадцять', 'шістнадцять', 'сімнадцять', 'вісімнадцять', 'девʼятнадцять',
];
const UK_TENS = ['', '', 'двадцять', 'тридцять', 'сорок', 'пʼятдесят', 'шістдесят', 'сімдесят', 'вісімдесят', 'девʼяносто'];
const UK_HUNDREDS = ['', 'сто', 'двісті', 'триста', 'чотириста', 'пʼятсот', 'шістсот', 'сімсот', 'вісімсот', 'девʼятсот'];
// Each scale: grammatical gender and the [one, few, many] forms of its name.
const UK_SCALES = [
  null,
  { feminine: true, forms: ['тисяча', 'тисячі', 'тисяч'] },
  { feminine: false, forms: ['мільйон', 'мільйони', 'мільйонів'] },
  { feminine: false, forms: ['мільярд', 'мільярди', 'мільярдів'] },
];

const CURRENCY_WORDS = {
  USD: {
    en: { major: ['dollar', 'dollars'], minor: ['cent', 'cents'] },
    uk: { feminine: false, major: ['долар США', 'долари США', 'доларів США'], minor: ['цент', 'центи', 'центів'] },
    nameEn: 'USD',
    nameUk: 'Долар США',
  },
  EUR: {
    en: { major: ['euro', 'euros'], minor: ['cent', 'cents'] },
    uk: { feminine: false, major: ['євро', 'євро', 'євро'], minor: ['євроцент', 'євроценти', 'євроцентів'] },
    nameEn: 'EUR',
    nameUk: 'Євро',
  },
  GBP: {
    en: { major: ['pound sterling', 'pounds sterling'], minor: ['penny', 'pence'] },
    uk: { feminine: false, major: ['фунт стерлінгів', 'фунти стерлінгів', 'фунтів стерлінгів'], minor: ['пенс', 'пенси', 'пенсів'] },
    nameEn: 'GBP',
    nameUk: 'Фунт стерлінгів',
  },
  UAH: {
    en: { major: ['hryvnia', 'hryvnias'], minor: ['kopiika', 'kopiikas'] },
    uk: { feminine: true, major: ['гривня', 'гривні', 'гривень'], minor: ['копійка', 'копійки', 'копійок'] },
    nameEn: 'UAH',
    nameUk: 'Гривня',
  },
};

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const UK_MONTHS_GENITIVE = [
  'Січня', 'Лютого', 'Березня', 'Квітня', 'Травня', 'Червня',
  'Липня', 'Серпня', 'Вересня', 'Жовтня', 'Листопада', 'Грудня',
];

function threeDigitGroups(value) {
  const groups = [];
  let rest = Math.floor(Math.abs(Number(value) || 0));
  do {
    groups.push(rest % 1000);
    rest = Math.floor(rest / 1000);
  } while (rest > 0);
  return groups;
}

function englishGroup(value) {
  const words = [];
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  if (hundreds) words.push(EN_ONES[hundreds], 'hundred');
  if (rest >= 20) {
    const ones = rest % 10;
    words.push(ones ? `${EN_TENS[Math.floor(rest / 10)]}-${EN_ONES[ones]}` : EN_TENS[Math.floor(rest / 10)]);
  } else if (rest) {
    words.push(EN_ONES[rest]);
  }
  return words;
}

export function integerToEnglish(value) {
  const groups = threeDigitGroups(value);
  if (groups.length > EN_SCALES.length) return String(Math.floor(Math.abs(Number(value) || 0)));
  if (groups.length === 1 && groups[0] === 0) return EN_ONES[0];
  const words = [];
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    if (!groups[index]) continue;
    words.push(...englishGroup(groups[index]));
    if (EN_SCALES[index]) words.push(EN_SCALES[index]);
  }
  return words.join(' ');
}

// Ukrainian nouns take one of three forms after a number: 1 → one, 2–4 → few, the rest → many.
export function ukrainianPlural(value, forms) {
  const number = Math.floor(Math.abs(Number(value) || 0));
  const lastTwo = number % 100;
  const last = number % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}

function ukrainianGroup(value, feminine) {
  const words = [];
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  if (hundreds) words.push(UK_HUNDREDS[hundreds]);
  if (rest >= 10 && rest <= 19) {
    words.push(UK_TEENS[rest - 10]);
  } else {
    const tens = Math.floor(rest / 10);
    const ones = rest % 10;
    if (tens) words.push(UK_TENS[tens]);
    if (ones) words.push((feminine ? UK_ONES_FEMININE : UK_ONES_MASCULINE)[ones]);
  }
  return words;
}

export function integerToUkrainian(value, { feminine = false } = {}) {
  const groups = threeDigitGroups(value);
  if (groups.length > UK_SCALES.length) return String(Math.floor(Math.abs(Number(value) || 0)));
  if (groups.length === 1 && groups[0] === 0) return 'нуль';
  const words = [];
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    if (!groups[index]) continue;
    const scale = UK_SCALES[index];
    words.push(...ukrainianGroup(groups[index], scale ? scale.feminine : feminine));
    if (scale) words.push(ukrainianPlural(groups[index], scale.forms));
  }
  return words.join(' ');
}

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function splitAmount(amount) {
  const cents = Math.round((Math.abs(Number(amount) || 0) + Number.EPSILON) * 100);
  return { major: Math.floor(cents / 100), minor: cents % 100 };
}

function currencyWords(currency) {
  return CURRENCY_WORDS[currency] || CURRENCY_WORDS.USD;
}

export function amountInEnglish(amount, currency = 'USD') {
  const { major, minor } = splitAmount(amount);
  const words = currencyWords(currency).en;
  return `${capitalize(integerToEnglish(major))} ${major === 1 ? words.major[0] : words.major[1]} `
    + `${String(minor).padStart(2, '0')} ${minor === 1 ? words.minor[0] : words.minor[1]}`;
}

export function amountInUkrainian(amount, currency = 'USD') {
  const { major, minor } = splitAmount(amount);
  const words = currencyWords(currency).uk;
  return `${capitalize(integerToUkrainian(major, { feminine: words.feminine }))} ${ukrainianPlural(major, words.major)} `
    + `${String(minor).padStart(2, '0')} ${ukrainianPlural(minor, words.minor)}`;
}

export function currencyNameEnglish(currency = 'USD') {
  return CURRENCY_WORDS[currency]?.nameEn || currency;
}

export function currencyNameUkrainian(currency = 'USD') {
  return CURRENCY_WORDS[currency]?.nameUk || currency;
}

// Accepts a YYYY-MM-DD key or any date value and returns local calendar parts.
function dateParts(value) {
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return { day: date.getDate(), month: date.getMonth(), year: date.getFullYear() };
}

export function longDateEnglish(value) {
  const parts = dateParts(value);
  return parts ? `${EN_MONTHS[parts.month]} ${parts.day} ${parts.year}` : '';
}

export function longDateUkrainian(value) {
  const parts = dateParts(value);
  return parts ? `${parts.day}-го ${UK_MONTHS_GENITIVE[parts.month]} ${parts.year} р.` : '';
}

export function monthYearEnglish(value) {
  const parts = dateParts(value);
  return parts ? `${EN_MONTHS[parts.month]} ${parts.year}` : '';
}
