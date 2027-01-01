// Two questions: does a name say that its value is a secret, and is there a reason to leave a value as it is?

// ---- names ----------------------------------------------------------------------------------------

/** "password" and "token" in the largest other languages, in two words, and "key". Chinese, Hindi, Spanish, Arabic, French, Bengali, Portuguese, Russian, Urdu, and some more. */
const WORDS =
    "密码|密碼|口令|令牌|पासवर्ड|टोकन|contraseña|contrasena|توكن|jeton|পাসওয়ার্ড|পাসওয়ার্ড|টোকেন|senha|пароль|токен|ٹوکن|passwort|kennwort|パスワード",
  PHRASES = "كلمة المرور|كلمة السر|mot de passe|palavra[ -]passe|پاس ورڈ|kata sandi",
  KEYS = "密钥|密鑰|कुंजी|clave|مفتاح|clé|কী|chave|ключ|کلید|schlüssel";
export const ELSEWHERE = `${WORDS}|${PHRASES}|${KEYS}`;
/** One of these in a name, and its value is a secret: DB_PASSWORD, accessToken, client-secret. */
const SECRET_WORD = new RegExp(
  `^(?:.*(?:passwords?|passwd|passphrases?|passcodes?|secrets?|tokens?|apikeys?|accesskeys?|secretkeys?|privatekeys?|credentials?|${WORDS})|pwd|pw|psk|jwt|otp|totp|cookies?|mnemonic)$`,
);
/** Two words that say it together: api key, signing_key, recovery codes. */
const SECRET_PAIR = new RegExp(
  `(?:^| )(?:(?:api|access|secret|private|signing|encryption|decryption|master|auth|account|storage|licen[cs]e|deploy|ssh|admin|shared|session|service|registration) keys?|(?:pass|seed|recovery|mnemonic|secret) (?:phrase|words?)|(?:verification|security|time|login|log in|sign in|signin|access|confirmation|device|backup|recovery|scratch|2fa|mfa|authentication|activation|pairing) codes?|session id|connect sid|${PHRASES})$`,
);
/** With these the value counts only when it also looks like a secret. */
const MAYBE_WORD = new RegExp(`^(?:keys?|pass|auth|pat|sid|sess|session|sig|signature|seed|salt|pin|creds?|${KEYS})$`);
/** The last word of a name that is about a secret and holds none: password_file, token_count. */
const ABOUT_WORD =
  /^(?:files?|paths?|dir|directory|folder|names?|ids?|counts?|limits?|length|len|size|types?|kind|expires|expiry|expiration|expired|ttl|age|usage|used|stdin|url|uri|endpoint|host|policy|policies|hint|field|labels?|refs?|version|prefix|suffix|format|algorithm|alg|provider|manager|store|storage|source|scopes?|status|state|enabled|disabled|required|updated|created|changed|change|at|in|on|per|max|min|rate|budget|window|class|index|errors?|tests?|accessor|duration|renewable|rotation|strength|only|cache|reset|requests?|response|env|vars?|variable|seconds|minutes|hours|days|bytes|secure|httponly|samesite|supported|methods?|mechanism|mode|mgmt|management|timeout|encryption|encrypted|options?|config|settings|handler|service|issuer|audience)$/;
/** Names with "key" that hold none. */
const OPEN_KEY =
  /\b(?:public|publishable|primary|foreign|sort|partition|cache|unique|composite|row|group|object|s3|shortcut|hot|arrow|index|restored from)\b/;

/** A cheap question before the dear ones. */
export const MAY_NAME = new RegExp(
  `pass|pwd|\\bpw|psk|secret|token|key|cred|auth|cookie|jwt|otp|pin|phrase|word|code|sid|sess|sig|seed|salt|dsn|pat|webhook|mnemonic|${ELSEWHERE}`,
  "i",
);

const wordsOf = name =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
const unnumbered = word => word.replace(/\d+$/, "");

/** "sure", "maybe" or null, for a name as it stands in code, in a file or at the end of some words. */
export function kindOf(name) {
  if (/\bsecret[ _-]?id$/i.test(name)) return "maybe"; // at some it is the secret, at others its name
  const last = name.trim().split(/\s+/).at(-1),
    words = wordsOf(name),
    parts = wordsOf(last); // in code every part of a name counts, in a sentence only its end
  if (
    !parts.length ||
    ABOUT_WORD.test(parts.at(-1)) ||
    /^(?:is|has|existing|load)[ _-]?(?=secret|credential|password|token)/i.test(last.split(".").at(-1))
  )
    return null;
  if (OPEN_KEY.test(words.join(" "))) return null;
  if (parts.some(part => SECRET_WORD.test(unnumbered(part)))) return "sure";
  for (let n = words.length - parts.length + 1; n <= words.length; n++)
    if (SECRET_PAIR.test(unnumbered(words.slice(0, n).join(" ")))) return "sure";
  if (/(?<!^BY|^COM|^SUR|^TRES|^OVER|^UNDER|^)PASS\d*$|_(?:PAT|CREDS)$/.test(last)) return "sure"; // SMTP_PASS, SSHPASS
  return parts.some(part => MAYBE_WORD.test(unnumbered(part))) ? "maybe" : null;
}
/** "password for anna", "new token is" */
export function saysOf(words) {
  const m = /^(.*?)\s(?:for|of|to|is|was|are)(?:\s|$)/i.exec(words);
  return Boolean(m) && kindOf(m[1]) === "sure" && !ABOUT_WORD.test(words.split(/\s/).at(-1).toLowerCase());
}

// ---- looks ----------------------------------------------------------------------------------------

/** How often a run changes between small letters, capitals and digits. Random text does it at more than half of its steps, words seldom. */
export function jumps(run) {
  let steps = 0,
    changes = 0,
    before = "";
  for (const c of run) {
    const now = /[a-z]/.test(c) ? "a" : /[A-Z]/.test(c) ? "A" : /\d/.test(c) ? "1" : "";
    if (now && before) {
      steps++;
      if (now !== before) changes++;
    }
    before = now;
  }
  return steps ? changes / steps : 0;
}
const count = (what, s) => (s.match(what) ?? []).length;
/** How much of it stands in runs of three small letters or more, as in someNameFromCode2. */
const inWords = s => (s.match(/[a-z]{3,}/g) ?? []).join("").length / s.length;
/** Long, with small letters, capitals and digits all through it. A hash or a UUID has only one kind of letters. */
export function isRandom(s, least = 24) {
  const digits = count(/\d/g, s);
  return (
    s.length >= least &&
    (digits > 0 || s.length >= 32) &&
    count(/[A-Z]/g, s) >= 2 &&
    count(/[a-z]/g, s) >= 2 &&
    inWords(s) < 0.5 &&
    jumps(s) >= (digits > 1 ? 0.35 : 0.45)
  );
}
/** May be short, but is no plain word, number, time or version. */
export const looksSecret = s =>
  s.length >= 6 &&
  !/^v?\d+(?:[.:/-]\d+)*$/.test(s) &&
  ((/\d/.test(s) && /[a-z]/i.test(s)) ||
    (s.length >= 8 && /[a-z]/.test(s) && /[A-Z]/.test(s) && jumps(s) >= 0.3 && !/^(?:[A-Z]{0,2}[a-z]{2,})+$/.test(s)) ||
    /\w[!@#$%^&*?]+\w/.test(s));

// ---- values that stay -----------------------------------------------------------------------------

const isPath = s =>
  (/^(?:[a-z]{2,8}:(?=\/[^/])|~|\.{1,2}|[A-Za-z]:|\$\w+|\$\{[\w.]+\})?(?:[\\/][\w.@+ -]*)+$/.test(s) ||
    /^[\w.-]+(?:\/[\w.-]+)*\.(?:pem|key|crt|cer|pub|json|ya?ml|toml|txt|env|ini|conf|js|ts|py|sh|go|rs)$/.test(s)) &&
  !s.split(/[\\/]/).some(part => isRandom(part, 16));
const isUrl = s => /^(?:jdbc:)?[a-z][a-z0-9+.-]*:\/\//i.test(s); // other rules look into it
/** A variable, stars, or words that stand where a secret will be. */
const PLACEHOLDER =
  /^(?:\[hidden\].*|\$\{?\w+\}?|\$\w+\{.*\}|\$\{[^}]*\}|\$\([^)]*\)?|System\.[\w.]+|%\w+%?|%\(\w+\)s|\{\{.*|\{\w*\}|<[^<>]*>|\(.*\)|\[?<?(?:redacted|masked|hidden|removed|sensitive|filtered)>?\]?|[*•●·.…xX_-]{3,}|[*•●…]+|your[-_ ].*|PASSWORD|PASS|PASSWD|TOKEN|SECRET|KEY|API_KEY|replace[-_ ]?me|todo|tbd|n\/a|\?+|-+|["'`]+)$/i;
/** "Bearer $TOKEN" */
const WITH_VARIABLE = /^(?:(?:bearer|basic|token)\s+)?(?:\$\{?\w+\}?|\$\{\{.*\}\}|<[^<>]*>|\{\w*\})$/i;
/** The type of a field, or a word that says how things stand with it. */
const NO_VALUE =
  /^&?(?:string|str|bytes?|numbers?|int(?:eger)?\d*|[uif]\d{1,3}|usize|float|boolean|bool|any|unknown|object|void|text|varchar.*|char.*|buffer|uint8array|secretstr|none|null|nil|undefined|private|true|false|yes|no|on|off|ok|set|unset|optional|required|missing|empty|present|valid|invalid|incorrect|wrong|expired|revoked|rotated|changed|updated|created|deleted|accepted|rejected|denied|failed|passed|success|error|enabled|disabled|not|default|opaque|basic|bearer|digest|negotiate)\W*$/i;
/** How an explanation begins: "password: must be at least 8 characters". */
export const EXPLAINS =
  /^(?:is|are|was|were|be|must|should|can|cannot|can't|could|may|will|has|have|had|not|no|the|a|an|this|that|your|our|their|for|from|to|in|on|of|at|by|with|without|if|when|and|or|only|please|enter|type|use|used|using|see|set|add|check|create|expired?|expires|invalid|incorrect|missing|required|unknown|failed|wrong|authentication|permission|found)\b/i;
/** Code that gets a secret from somewhere and holds none itself: a call, a place in a list, args.password, a word of the language. */
const CALL =
    /^[!&*]?[A-Za-z_$][\w$]*(?:(?:\?\.|\.|->|::)[\w$]+)*[!?]?(?:\?\.)?(?:\(.*\).*|\(.*\s.*|\(|\[.+\].*|\[|<[&\w[(].*>.*)$/,
  MEMBER =
    /^(?:self|this|req|request|res|response|config|cfg|conf|settings|args|argv|opts|options|params|props|process|os|env|ctx|data|body|state|user|auth|session|secrets|vars|var|local|module|inputs|github|event|payload|result)(?:\?\.|\.|->|::)[\w$.?[\]"']+[;,)]*$/,
  TYPE =
    /^&?(?:'\w+ )?(?:(?:mut|const|dyn|impl) \S|\*(?:mut|const) |\[?[A-Za-z_]\w*(?:::\w+)+|\[\w+\]|[A-Z]\w*<|vec!\[|(?:[A-Z][a-z]+){2,}(?:\[\])*[,;:)>]+$)/,
  WORD_OF_CODE =
    /^(?:Get|Import|Read|New|ConvertTo|ConvertFrom|Invoke)-[A-Z]\w+|^(?:await|new|typeof|return|async|function|lambda|import|require|yield|not)\s|^[A-Za-z_$]+(?:\.[a-z_]\w*)*[;,]$|^[a-z]+[A-Z][a-zA-Z]*[;,)]+$/;
export const isCode = s => CALL.test(s) || TYPE.test(s) || MEMBER.test(s) || WORD_OF_CODE.test(s);

/** No reason to hide this value. kind: what its name says. many: the name counts things, as in "tokens". */
export function harmless(value, kind, { quoted = false, many = false } = {}) {
  const v = value.trim().replace(/(?<=^\d+)[;,]$/, "");
  if (!v || PLACEHOLDER.test(v) || NO_VALUE.test(v) || WITH_VARIABLE.test(v)) return true;
  if (!/[\p{L}\p{N}]/u.test(v) && v.length < 4) return true; // "unexpected token: }"
  if (!quoted && isCode(v)) return true;
  if (many && quoted && /^[a-z]+$/i.test(v)) return true; // tokens: "keyword" and "comment"
  if (isName(v, many)) return true;
  if (/^\d+ bytes$|^\d+\/(?:tcp|udp)$/.test(v)) return true;
  if (isPath(v) || isUrl(v)) return true;
  if (many && /^\d[\d.,_]*(?![\w-])/.test(v)) return true; // "tokens: 1,200 of 4,096"
  if (/^[~≈]?\d[\d.,_]*\s?(?:[kKmMbB%]|ms|s|sec|min|m|h|d)?$/.test(v) && (/\D/.test(v) || v.length < 4)) return true;
  const constant = /^(?=.{1,15}$|.*_.*_)[A-Z][A-Z0-9]*(?:[-_][A-Z0-9]+)*$/.test(v); // AUTH=XOAUTH2, PASS_OP: STENCIL_OP_KEEP
  return kind === "maybe" && (/\s/.test(v) || !looksSecret(v) || constant);
}
/** Not the secret, but what it is called: passwordVariable: 'REGISTRY_PASSWORD', secrets: [db_password]. */
const isName = (v, many) =>
  /^[A-Za-z]+(?:[_-][A-Za-z]+)*$/.test(v) &&
  (/^[a-z]+(?:-[a-z]+)+$/.test(v) ||
    /^[A-Z]+_[A-Z_]+$/.test(v) ||
    /^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/.test(v) ||
    (many && /[_-]/.test(v))) &&
  kindOf(v) === "sure";

// ---- where a value ends ---------------------------------------------------------------------------

/** The first place from `from` on whose letter fits, or `end`. */
export const stop = (what, s, from, end) => {
  while (from < end && !what.test(s[from])) from++;
  return from;
};
const OPENS = /^(?:[brfuBRFU]{1,2}(?=["']))?("""|'''|\\*["'`“‘])/,
  CURLY = { "“": /”/, "‘": /’/ };
/** The quote that closes `mark`, or the end of the line. A mark like \" stands in a text inside JSON. */
function closing(s, from, end, mark) {
  for (let i = from; i < end; i++) {
    if (mark === "'" && s.startsWith("''", i))
      i++; // in SQL two of them are one letter
    else if (s.startsWith(mark, i)) return i;
    if (mark.length === 1 && s[i] === "\\" && mark !== "'") i++;
  }
  return end;
}
/** A sign that may end a word: before the next assignment, before the next command, or as the last one. */
const endsWord = (s, i, end) =>
  /^(?:[;,&]\s*[\w.$ -]{1,40}=|[;,|]\s|[;,|]$|&&|\|\|)/.test(s.slice(i, Math.min(end, i + 48)));

/**
 * The value that begins at `from` in a line that ends at `end`, as {from, to, text, quoted}.
 * It is what stands inside its quotes, or else one word, or with `whole` everything up to the end of the line.
 * inside: the quote around name and value together, as in -e "PASSWORD=two words".
 * until: a quote that ends the word, as in "https://api.example.com/?token=x&page=2".
 */
export function valueAt(s, from, end, { whole = false, inside = "", until = "" } = {}) {
  const open = OPENS.exec(s.slice(from, Math.min(end, from + 12))),
    mark = open?.[1];
  if (mark?.length === 3 && !mark.startsWith("\\")) {
    const begin = from + open[0].length, // """ may close some lines further down
      close = s.indexOf(mark, begin),
      to = close < 0 || close > begin + 2000 ? end : close;
    return { from: begin, to, text: s.slice(begin, to), quoted: true };
  }
  if (open && mark !== inside) {
    const begin = from + open[0].length,
      to = CURLY[mark] ? stop(CURLY[mark], s, begin, end) : closing(s, begin, end, mark),
      next = to + mark.length;
    // In a shell "abc"def is one word.
    const last =
      mark.length === 1 && !CURLY[mark] && next < end && /[\w"'$]/.test(s[next])
        ? stop(/[\s,;:)}\]>]/, s, next, end)
        : to;
    return { from: begin, to: last, text: s.slice(begin, last), quoted: true };
  }
  if (inside) {
    const to = closing(s, from, end, inside);
    return { from, to, text: s.slice(from, to), quoted: false };
  }
  let to = end;
  if (!whole)
    for (
      to = from;
      to < end && !/[\s"`│┃]/.test(s[to]) && s[to] !== until && !(/[;,&|]/.test(s[to]) && endsWord(s, to, end));
    )
      to++;
  let text = s.slice(from, to).replace(/[\s│┃]+$/, "");
  if (whole) text = text.replace(/\s+(?:#|\/\/|;)\s.*$/, ""); // a remark behind it
  text = withoutClosers(text, s.slice(s.lastIndexOf("\n", from - 1) + 1, from));
  return { from, to: from + text.length, text, quoted: false };
}
/** A bracket that was opened before the value closes behind it. */
function withoutClosers(text, before) {
  const OPENER = { ")": "(", "]": "[", "}": "{", ">": "<" };
  for (let last; (last = text.at(-1)) in OPENER; text = text.slice(0, -1)) {
    const opener = OPENER[last];
    if (text.includes(opener) || before.split(opener).length <= before.split(last).length) break;
  }
  return text;
}
