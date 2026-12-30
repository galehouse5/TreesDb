// Rewrites coordinates as phones, GPS units and map sites print them into the
// "lat, lng" text legacy's parser reads. Used only when legacy's own rules
// reject the text (parse-coordinates.ts), so nothing legacy accepted changes.
//
//   41°29'57.6"N 81°41'39.7"W     N 41° 29.959 W 081° 41.662
//   41.49932° N, 81.69437° W      (41.49932, -81.69437)
//   41.49932 -81.69437            https://www.google.com/maps/@41.49932,-81.69437,15z

/** Straight quotes and minus signs for the typographic ones phones insert. */
export function straightenQuotes(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201B\u2032\u00B4\u02B9\u02BC]/g, "'")
    .replace(/[\u201C\u201D\u201F\u2033\u02BA]/g, '"');
}

const NUM = String.raw`([-+]?\d{1,3}(?:\.\d+)?)`;
const URL_PATTERNS = [
  // Google Maps: the pin (!3d..!4d..) is more exact than the view (@..).
  new RegExp(`!3d${NUM}!4d${NUM}`),
  new RegExp(String.raw`[?&](?:q|query|ll|sll|center|destination|daddr)=(?:loc:)?${NUM}\s*,\s*${NUM}`),
  new RegExp(`[?&]mlat=${NUM}&mlon=${NUM}`),
  new RegExp(String.raw`/(?:place|search|dir)/${NUM}\s*,\s*${NUM}`),
  new RegExp(`@${NUM},${NUM}`),
  new RegExp(`#map=[0-9.]+/${NUM}/${NUM}`),
  new RegExp(`^geo:${NUM},${NUM}`),
];

function fromUrl(url: string): string | null {
  let decoded = url;
  try {
    decoded = decodeURIComponent(url.replace(/\+/g, " "));
  } catch {
    // Not valid percent-encoding: use it as typed.
  }
  for (const pattern of URL_PATTERNS) {
    const match = decoded.match(pattern);
    if (match) return `${match[1]}, ${match[2]}`;
  }
  return null;
}

type Token = { kind: "number"; text: string } | { kind: "letter"; text: string } | { kind: "comma" };

/** Degrees, minutes and seconds may carry their marks, in that order only. */
const MARKS = ["\u00B0", "'", '"'];

function tokenize(text: string): Token[] | null {
  const pattern = /\s*(?:([-+]?\d+(?:\.\d+)?)\s*([\u00B0'"])?|([NSEW])(?![A-Z])|([,;]))\s*/y;
  const tokens: Token[] = [];
  let place = 0;
  while (pattern.lastIndex < text.length) {
    const match = pattern.exec(text);
    if (!match) return null;
    const [, number, mark, letter] = match;
    if (number !== undefined) {
      if (/^[-+]/.test(number) || mark === MARKS[0]) place = 0;
      if (mark && MARKS.indexOf(mark) !== place) return null;
      place++;
      tokens.push({ kind: "number", text: number });
    } else {
      place = 0;
      tokens.push(letter !== undefined ? { kind: "letter", text: letter } : { kind: "comma" });
    }
  }
  return tokens;
}

/** The numbers of each half, or null when it isn't clear where one ends. */
function splitNumbers(tokens: Token[]): [string[], string[]] | null {
  const separators = tokens.flatMap((t, i) => (t.kind === "number" ? [] : [i]));
  const numbers = (part: Token[]) => part.flatMap((t) => (t.kind === "number" ? [t.text] : []));
  const all = numbers(tokens);
  // One comma or hemisphere letter between two numbers divides them.
  const between = separators.filter(
    (i) => tokens.slice(0, i).some((t) => t.kind === "number") && tokens.slice(i).some((t) => t.kind === "number"),
  );
  if (between.length > 0) {
    const first = numbers(tokens.slice(0, between[0]));
    const last = numbers(tokens.slice(between.at(-1)!));
    return first.length + last.length === all.length ? [first, last] : null;
  }
  const signed = all.findIndex((n, i) => i > 0 && /^[-+]/.test(n));
  const at = signed > 0 ? signed : all.length % 2 === 0 ? all.length / 2 : 0;
  return at > 0 ? [all.slice(0, at), all.slice(at)] : null;
}

function axisText(numbers: string[], hemisphere: string | null): string | null {
  if (numbers.length < 1 || numbers.length > 3) return null;
  if (numbers.slice(1).some((n) => /^[-+]/.test(n))) return null;
  const negative = numbers[0].startsWith("-");
  if (negative && (hemisphere === "N" || hemisphere === "E")) return null;
  const sign = negative || hemisphere === "S" || hemisphere === "W" ? "-" : "";
  return sign + [numbers[0].replace(/^[-+]/, ""), ...numbers.slice(1)].join(" ");
}

/** `text` as "lat, lng" for legacy's parser, or null when it can't be read. */
export function toLegacyCoordinates(text: string): string | null {
  const trimmed = text.trim();
  if (/^(?:https?:|geo:)/i.test(trimmed)) return fromUrl(trimmed);

  const plain = straightenQuotes(trimmed)
    .toUpperCase()
    .replace(/''/g, '"')
    .replace(/[\u00BA\u02DA]/g, "\u00B0")
    .replace(/[\u2212\u2010-\u2014]/g, "-")
    .replace(/\b(?:LATITUDE|LONGITUDE|LAT|LONG|LNG|LON)\b[:=.]?/g, " ")
    .replace(/[()[\]]/g, " ")
    .trim();

  const tokens = tokenize(plain);
  const halves = tokens && splitNumbers(tokens);
  if (!tokens || !halves) return null;

  const letters = tokens.flatMap((t) => (t.kind === "letter" ? [t.text] : []));
  if (letters.length === 0) {
    const [lat, lng] = [axisText(halves[0], null), axisText(halves[1], null)];
    return lat && lng ? `${lat}, ${lng}` : null;
  }
  const isLatitude = (letter: string) => letter === "N" || letter === "S";
  if (letters.length !== 2 || isLatitude(letters[0]) === isLatitude(letters[1])) return null;
  // Both letters lead their numbers or both follow them.
  const leads = tokens.find((t) => t.kind !== "comma")!.kind === "letter";
  const trails = tokens.findLast((t) => t.kind !== "comma")!.kind === "letter";
  if (leads === trails) return null;

  const first = axisText(halves[0], letters[0]);
  const second = axisText(halves[1], letters[1]);
  if (!first || !second) return null;
  return isLatitude(letters[0]) ? `${first}, ${second}` : `${second}, ${first}`;
}
