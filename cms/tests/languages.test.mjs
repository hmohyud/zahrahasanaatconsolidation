/**
 * The page in another language (public/languages.js), which Google translates: what it is given to read, and what becomes
 * of its answer. Google itself is not asked here.
 *   1. the site, its editor and its check, and the file that does it know the same languages;
 *   2. names and letters of honour go through as signs, or as they are, and come back as the page wants them;
 *   3. God, the children of God, and in Urdu the polite "they";
 *   4. what the settings of the site have for it: clearer English, by itself or inside a sentence, and words that stay as
 *      they are; names, as each language writes them; and what is put right in Google's answers;
 *   5. no text of the site comes back with a sign in it, or without the letters behind a name;
 *   6. nothing that Google says is ever read as anything but words, and its cookie says nothing but the language.
 * Run: node cms/tests/languages.test.mjs
 */
import fs from 'node:fs';
import vm from 'node:vm';
import { LANGUAGES, LANGUAGE_CHOICES, lettersOf, offeredBy } from '../../lib/languages.mjs';
import { KINDS } from '../shared/schema.mjs';

let failures = 0;
const check = (ok, what) => {
  if (ok) return;
  failures++;
  console.log('  FAIL', what);
};
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const same = (got, wanted, what) => check(got === wanted, `${what}\n       got     ${got}\n       wanted  ${wanted}`);

const source = read('public/languages.js');
const site = JSON.parse(read('content/settings/site.json'));

/** What the file knows by itself, without a page */
const cookies = [];
const page = { documentElement: {}, querySelector: () => null, set cookie(one) { cookies.push(one); } };
const inside = vm.runInNewContext(
  `${source.replace('export default ', '').replaceAll('import.meta.url', "'https://who.site.test/zahra/languages.js?1'")}
  ;({
    LANGUAGES, LETTERS, cookie,
    use(code, settings) {
      language = code;
      learn({ clearer: [], names: [], corrections: [], ...settings });
      return names;
    },
    question: (words) => asItIs(forGoogle(words)),
    answer: fromGoogle,
    unusual(is) { isOlder = is; isLater = is; },
    another() { for (const one of Object.keys(kept)) delete kept[one]; },
  })`,
  { document: page, location: { hostname: 'who.site.test' }, URL },
);

// 1. the languages
const known = inside.LANGUAGES;
check(Object.keys(known).join() === Object.keys(LANGUAGES).join(), `the same ones (${Object.keys(known)} / ${Object.keys(LANGUAGES)})`);
for (const [code, { titles, letters }] of Object.entries(known)) {
  check(titles[0].startsWith(LANGUAGES[code].face), `${code}: its name is written with the letters of its titles (${titles[0]} / ${LANGUAGES[code].face})`);
  check(inside.LETTERS[letters]?.test(LANGUAGES[code].name), `${code}: its name is written in ${letters}`);
}
const field = (name) => KINDS.site.fields.find((one) => one.name === 'languages').fields.find((one) => one.name === name);
check(field('offered').fields[0].options === LANGUAGE_CHOICES, 'the editor offers all of them');
check(offeredBy(site).length > 0 && offeredBy(site).length === site.languages.offered.length, 'those of the settings are known');
check(!offeredBy({ languages: { title: '', offered: [{ language: 'hi' }] } }).length && !offeredBy({}).length && !lettersOf({}), 'without a title there is no globe');
check(offeredBy({ languages: { title: 'x', offered: [{ language: 'hi' }, { language: 'xx' }, { language: 'constructor' }, null, { language: 'hi' }] } }).length === 1, 'an unknown one and one that stands there twice are left out');
const [words, given] = [Object.keys(site.languages).sort().join(), KINDS.site.fields.find((one) => one.name === 'languages').fields.map(({ name }) => name).sort().join()];
check(words === given, `the editor knows all of their settings (${words} / ${given})`);

const sizeIn = (file, more) => Number(new RegExp(`\\.menu > li > a \\{[^}]*font-size: ([\\d.]+)rem;${more}`).exec(read(file))?.[1]);
const [row, larger] = [sizeIn('styles/shell.css', '[^}]*text-transform: uppercase'), sizeIn('public/languages.css', '')];
check(Math.abs(larger / row - 1.25) < 0.01, `the names of the menu in a row are larger by as much as its other small capitals (${row}, ${larger})`);
check(/\n:is\(\.in-other-letters, \.frame-other-letters\) \.sr-only \{ clip: auto; opacity: 0; \}/.test(read('public/languages.css')), 'Google only reads what it can see: a line that is there to be read aloud is not clipped away');
check(/\.sr-only[^{}]*\{ display: none; \}/.test(read('styles/print.css')), 'and on paper there is no such line');
// rules whose absence only a picture shows
for (const [rule, what] of [
  [/\n:is\(\.in-arabic, \.frame-arabic\) \[lang='en'\]\[lang\] \{ direction: ltr; \}/, 'what stays in English is read from the left, also where its place is one for words from the right'],
  [/\n:is\(\.in-arabic, \.frame-arabic\) a:is\(\[href\^='tel:'\], \[href\*='\/\/wa\.me\/'\]\) \{ direction: ltr; unicode-bidi: isolate; \}/, 'and so is a telephone number'],
  [/content: '\\2060\\200e'; content: '\\2060\\200e' \/ ' \(opens in a new tab\)';/, 'and its arrow stands behind it'],
  [/\n\.in-other-letters \.initial \.prose--first:not\(\.prose--timeline\) > p:first-child::after \{ content: none !important; \}/, 'the ground of a large first letter goes, and not the first bead of a line of years'],
  [/\n {2}\.in-arabic \.page-content \.part-words > \.fact-box \{ margin-inline: calc\(var\(--to-window\) \* -1\) calc\(var\(--out\) \* 0\.5 - var\(--left\)\); \}/, 'facts beside a drawing go out to the edge of the window that they go to in English'],
]) check(rule.test(read('public/languages.css')), what);
for (const name of new Set(read('public/languages.js').match(/\bwords-[a-z]+/g))) check(new RegExp(`\\.${name}\\b[^{}]*\\{`).test(read('public/languages.css') + read('styles/shell.css')), `the script sets ${name}, and the style sheets know it`);

// 2. names and letters of honour
/** What the settings of a site may have for it, as the build passes it on (scripts/finish-build.mjs) */
const SOME = {
  names: [
    ['Mazoon', { hi: 'माज़ून', mr: 'माझून', gu: 'માઝૂન', ur: 'ماذون' }],
    ['Zahra Hasanaat', { hi: 'ज़हरा हसनात', mr: 'झहरा हसनात', gu: 'ઝહરા હસનાત', ur: 'زہرا حسنات', ar: 'زهراء حسنات' }],
    ['Humrahe Khair', { hi: 'हमराहे ख़ैर', mr: 'हमराहे खैर', gu: 'હમરાહે ખૈર', ur: 'ہمراہِ خیر', ar: 'همراه خير' }],
    ['Taqreeb', { hi: 'तकरीब', ur: 'تقریب' }],
    ['Mazoon al-Mutlaq', { hi: 'माज़ून अल-मुतलक', ur: 'ماذون المطلق' }],
    ['Mansoos', { ur: 'منصوص' }],
  ],
  corrections: Object.entries({
    hi: 'ताहिर=ताहेर, फ़ख़रुद्दीन=फखरुद्दीन, फखरूद्दीन=फखरुद्दीन, सैफ़ुद्दीन=सैफुद्दीन, ख़ुज़ैमा=खुज़ैमा, तक़रीब=तकरीब, हारमनी=हार्मनी, हार्मनी पुरस्कार=हार्मनी प्राइज़, सद्भाव पुरस्कार=हार्मनी प्राइज़, Covid=कोविड, ५४वें दाई=चौवनवें दाई',
    mr: 'सैयदना=सय्यदना, सैय्यदना=सय्यदना, सय्यदना ताहिर=सय्यदना ताहेर, कुत्बुद्दीन=कुतुबुद्दीन, खुझैमा=खुजैमा, मजून=माझून, मझून=माझून, मुत्लाक=मुतलक, नियाझ=नियाज, रौझ=रौज, क्यूजेएसपी=QJSP, AMAN च्या=अमनच्या, AMAN=अमन',
    gu: 'કુત્બુદ્દીન=કુતુબુદ્દીન, મજાર-એ-=મઝાર-એ-, માજૂન=માઝૂન, ન્યાઝ=નિયાઝ, સલ્લલ્લાહુ અલયહિ વ સલ્લમ=SA, ક્યૂજેએસપી=QJSP, આપણો અભિગમ=અમારો અભિગમ',
    ur: 'صلی اللہ علیہ وسلم=SA, علی رضی اللہ عنہ=علی علیہ السلام, فخرالدین=فخر الدین, ہارمنی=ہارمونی, کیو جے ایس پی=QJSP, سلح کل=صلح کل, تھانے میں=تھانے شہر میں, Covid=کووڈ',
  }).flatMap(([code, pairs]) => pairs.split(', ').map((pair) => [code, ...pair.split('='), ...(/mr|gu/.test(code) ? [1] : [])])),
};
const ask = (code, text, clearer = []) => (inside.use(code, { ...SOME, clearer }), inside.question(text));
const open = (code, text, more) => (inside.use(code, { ...SOME, ...more }), inside.answer(text));
same(ask('ur', 'Syedna Taher Fakhruddin Saheb\u00a0TUS founded Humrahe\u00a0Khair'), 'Syedna Taher Fakhruddin Saheb ⓉⓊⓈ founded ⒽⓀ', 'letters of honour and a name as signs');
same(ask('mr', 'Zahra Hasanaat’s work, by Syedna Qutbuddin’s RA wish'), 'Zahra Hasanaat’s work, by Syedna Qutbuddin ⓇⒶ’s wish', 'a language with endings gets the name as it is; the letters stay with their name');
same(ask('hi', 'DARUS SAKINA, USA, RAIN and Taqreebi'), 'DARUS SAKINA, USA, RAIN and Taqreebi', 'letters inside other words are left alone');
const long = `These are for the conference: how can one define harmony${' as well as its aims'.repeat(20)}; the second part is${' no question'.repeat(20)}; what is the third.`;
same(ask('hi', long), long.replace('; the', '? The').replace('; what', '. What'), 'a sentence of half a page is divided at its semicolons');
same(ask('hi', `Is it so? Where${long.slice(28)}`), `Is it so? Where${long.slice(28)}`.replace('; the', '? The').replace('; what', '. What'), 'also where it stands behind another');
same(ask('hi', 'How is one; what are two; three.'), 'How is one; what are two; three.', 'and an ordinary one is not');
same(ask('ur', 'Muhammed is ill. Syedna Mohammed Burhanuddin and the Prophet Mohammed SA'), 'ⓂⒹ is ill. Syedna Mohammed Burhanuddin and the Prophet Mohammed ⓈⒶ', 'a Muhammed of our day is not the Prophet');
same(ask('hi', 'Muhammed is ill'), 'Muhammed is ill', 'and where Google knows that, it gets his name');
same(open('ur', 'سیدنا ⓉⓊⓈ نے ⓏⒽ کی بنیاد رکھی.'), 'سیدنا TUS نے زہرا حسنات کی بنیاد رکھی۔', 'signs are names and letters again, and a full stop is the one of the language');
same(open('ur', 'ⓂⓂ اورⓂⓃ تھے'), 'ماذون المطلق اور منصوص تھے', 'a word close to a sign keeps its distance');
same(open('ur', 'سیدنا ⓇⒶ ⓇⒶ کی'), 'سیدنا RA کی', 'what it says twice stands there once');
same(open('ur', 'مولانا علی رضی اللہ عنہ اور مولانا علی ؓ'), 'مولانا علی علیہ السلام اور مولانا علی', 'after Maulana Ali what the page has');
same(open('ur', 'رسول اللہ صلی اللہ علیہ وسلم نے فرمایا'), 'رسول اللہ SA نے فرمایا', 'and after the Prophet too');
// numbers between letters that are read from the right
same(open('ur', 'اتوار 10:00 AM – 1:00 PM پر +91 786 786 5354'), 'اتوار \u200e۱۰:۰۰ AM – \u200e۱:۰۰ PM پر \u200e+91 786 786 5354', 'a time of day and a telephone number keep their order');
same(open('ur', '\u200e+91 786 786 5354'), '\u200e+91 786 786 5354', 'once is enough');
same(open('ur', 'سیدنا قطب الدین ⓇⒶ 52ویں داعی'), 'سیدنا قطب الدین RA\u200f ۵۲ویں داعی', 'the 52nd stays apart from the letters of honour before it');
same(open('ur', 'سیدنا خزیمہ قطب الدین ⓇⒶ، 53 ویں داعی'), 'سیدنا خزیمہ قطب الدین RA\u200f، ۵۳ ویں داعی', 'behind a comma too');
same(open('ur', '25k، 50k، 1 لاکھ'), '25k\u200f، 50k\u200f، ۱ لاکھ', 'and so do sums in a row');
same(open('ur', '25k\u200f، 50k\u200f، 1 لاکھ'), '25k\u200f، 50k\u200f، ۱ لاکھ', 'for which once is enough');
same(open('ur', '24-48 گھنٹے، 10,000 روپے'), '۲۴-۴۸ گھنٹے، ۱۰,۰۰۰ روپے', 'and other numbers need no mark');
// the figures of the language
same(open('hi', '8 जुलाई 2016 को 60% लोन, ₹1,59,280, रोड #1, 2019/2020'), '८ जुलाई २०१६ को ६०% लोन, ₹१,५९,२८०, रोड #१, २०१९/२०२०', 'numbers have the figures of the language');
same(open('mr', '21 रमजान 1443H (22 एप्रिल 2022)'), '२१ रमजान १४४३ हिजरी (२२ एप्रिल २०२२)', 'also the years of the Hijra');
same(open('gu', '૨૦૧૬ માં 54મા દાઈ, 30 રૂપિયા'), '૨૦૧૬ માં ૫૪મા દાઈ, ૩૦ રૂપિયા', 'all of them in Gujarati, where Google has both');
same(open('ur', 'جمعہ، 22 اپریل 2022، 1443H.'), 'جمعہ، ۲۲ اپریل ۲۰۲۲، ۱۴۴۳ھ۔', 'and in Urdu');
same(open('mr', 'कार्यालय: ०२२ २५८५ ६०७६, सकाळी ९'), 'कार्यालय: 022 2585 6076, सकाळी ९', 'a telephone number that Google has in Marathi figures gets those of the keys');
same(open('gu', '૦૨૨ ૨૫૮૫ ૬૦૭૬ પર, ૨૦૨૬'), '022 2585 6076 પર, ૨૦૨૬', 'and in Gujarati');
for (const kept of ['+91 786 786 5354', '022 2585 6076', '+91 8828227864', '+91\u20119819824138', '80G', '7kg', '1/2Kg', '50-60k', 'E 24221 M', 'a1@b2.org']) for (const code of ['hi', 'gu']) same(open(code, `1: ${kept}, 2`), `${code === 'hi' ? '१' : '૧'}: ${kept}, ${code === 'hi' ? '२' : '૨'}`, 'what one may have to dial or to type stays');
// letters that Google mostly leaves as they are
same(open('ur', 'کیو جے ایس پی کمیٹی'), 'QJSP کمیٹی', 'QJSP stays QJSP');
same(open('mr', 'क्यूजेएसपी २, क्यूजेएसपीला'), 'QJSP २, QJSP ला', 'also with an ending');
same(open('gu', 'રસુલુલ્લાહ સલ્લલ્લાહુ અલયહિ વ સલ્લમએ, રસુલુલ્લાહ સલ્લલ્લાહુ અલયહિ વ સલ્લમ '), 'રસુલુલ્લાહ SA એ, રસુલુલ્લાહ SA ', 'the letters of honour of the Prophet stay the two that the page has');
same(open('ur', '’’امن۔‘‘اور سلح کل، مسلح کل'), '’’امن۔‘‘ اور صلح کل، مسلح کل', 'in Urdu there is a space after what was said, and a correction begins where a word does');
same(open('mr', 'क्यूजेएसपीने (QJSP) तिला') + open('hi', 'कार्यक्रम (QJSP) और QJSP (QJSP) में'), 'QJSP ने तिलाकार्यक्रम (QJSP) और QJSP में', 'letters that it says twice stand there once');
same(open('mr', 'झाहरा हसनातच्या, ज़हरा हसानतला आणि हमरहे खैर'), 'झहरा हसनातच्या, झहरा हसनातला आणि हमराहे खैर', 'the spelling of a name is put right, its ending stays');
same(open('mr', 'Zahra Hasanaatच्या आणि Humrahe Khair'), 'झहरा हसनातच्या आणि हमराहे खैर', 'also where Google has left it in English');
same(open('hi', 'लेख “Glimpses from the Taqreeb Conference” में'), 'लेख “Glimpses from the Taqreeb Conference” में', 'but a title that stays English stays so as a whole, where the names go through as signs');
same(open('hi', 'ⓉⓆ 2016'), 'तकरीब २०१६', 'also where nobody is asked, because it stands by itself');
same(open('gu', 'ઝાહરા હસનાતે, હમરાહ ખેરની'), 'ઝહરા હસનાતે, હમરાહે ખૈરની', 'in Gujarati too');
same(open('mr', 'मजून अल-मुत्लाकचे आणि मझूनने'), 'माझून अल-मुतलकचे आणि माझूनने', 'the title of the Mazoon is spelled as it should be');
same(open('mr', 'हे समजून आणि मोजून घेतात'), 'हे समजून आणि मोजून घेतात', 'but the words for understanding and for measuring, which have the same letters in them, stay');
same(open('gu', 'ન્યાઝના'), 'નિયાઝના', 'Niyaaz in Gujarati');
same(open('mr', 'रौझाच्या नियाझ'), 'रौजाच्या नियाज', 'Niyaaz and Rauza in Marathi');
// a sign that comes back in part, or as stars
same(open('mr', 'इमाम ★★ यांचे, इमाम Ⓢ म्हणाले'), 'इमाम AS यांचे, इमाम AS म्हणाले', 'behind an Imam the letters can only be these');
same(open('ur', 'مولانا علیⓈ کا علم'), 'مولانا علی AS کا علم', 'and behind Maulana Ali');
same(open('hi', 'सैयदना कुतुबुद्दीन ★★ ने, सैयदना फखरुद्दीन ⓉⓊ ने और Ⓢ उन्होंने कहा').replace(/ +/g, ' '), 'सैयदना कुतुबुद्दीन ने, सैयदना फखरुद्दीन ने और उन्होंने कहा', 'elsewhere nothing stands there rather than that');
// the names of the Syednas, which it spells now one way and now another
same(open('hi', 'सैयदना ताहिर फ़ख़रुद्दीन, सैयदना ताहिर सैफ़ुद्दीन, ताहिरा और सैयदना ख़ुज़ैमा का तक़रीब'), 'सैयदना ताहेर फखरुद्दीन, सैयदना ताहेर सैफुद्दीन, ताहिरा और सैयदना खुज़ैमा का तकरीब', 'in Hindi; but Tahira is somebody else');
same(open('mr', 'सैयदना ताहिर, सैय्यदनांनी, ताहिरा आणि खुझैमा कुत्बुद्दीनचे'), 'सय्यदना ताहेर, सय्यदनांनी, ताहिरा आणि खुजैमा कुतुबुद्दीन यांचे', 'in Marathi, with its endings');
same(open('gu', 'કુત્બુદ્દીનના મજાર-એ-કુત્બી'), 'કુતુબુદ્દીનના મઝાર-એ-કુત્બી', 'in Gujarati');
same(open('ur', 'سیدنا طاہر فخرالدین، ہارمنی پرائز'), 'سیدنا طاہر فخر الدین، ہارمونی پرائز', 'and in Urdu');
same(open('hi', 'सैयदना कुतुबुद्दीन ⓇⒶ , ने ( 1996 ) कहा “ नमस्ते ”'), 'सैयदना कुतुबुद्दीन RA, ने (१९९६) कहा “नमस्ते”', 'no spaces before a comma or inside brackets');
for (const code of Object.keys(known)) for (const { name = 'Muhammed', own, sign } of inside.use(code, SOME)) {
  const asked = ask(code, `It is ${name}.`);
  same(asked, `It is ${known[code].hasEndings ? name : sign}.`, `${code}: what Google gets for ${name}`);
  check(/^[Ⓐ-Ⓩ]{2}$/.test(sign), `${code}: ${name} has a sign (${sign})`);
  same(open(code, asked).replace(/[.۔]$/, ''), `It is ${own}`, `${code}: ${name} there and back`);
  same(open(code, sign), own, `${code}: and by itself`);
}
same(open('hi', 'सैयदना कुतुबुद्दीन साहब ⓇⒶ ने अतिथि ⓉⓊⓈ से कहा'), 'सैयदना कुतुबुद्दीन साहब RA ने अतिथि से कहा', 'letters of honour that Google moved behind a guest are not his');
same(open('ur', 'سیدنا برہان الدین ⓇⒶ اور مہمان ⓇⒶ'), 'سیدنا برہان الدین RA اور مہمان', 'in Urdu neither');
same(open('ur', 'یہ سیدنا خزیمہ قطب الدین کی ⓇⒶ خواہش تھی'), 'یہ سیدنا خزیمہ قطب الدین RA کی خواہش تھی', 'those of the Syedna stand with his name again');
same(open('hi', 'सैयदना ताहेर फखरुद्दीन साहब, राष्ट्रपति के बगल में ⓉⓊⓈ.'), 'सैयदना ताहेर फखरुद्दीन साहब TUS, राष्ट्रपति के बगल में.', 'also from the end of the sentence');
same(open('gu', 'સૈયદના ફખરુદ્દીન ⓉⓊⓈ અને સૈયદના કુતુબુદ્દીનની બરકત ⓇⒶ.'), 'સૈયદના ફખરુદ્દીન TUS અને સૈયદના કુતુબુદ્દીનની RA બરકત.', 'behind the last of them that is named');
same(open('hi', 'इमाम-उज़-ज़मान ⒶⓈ की, बदरुद्दीन बावा ⓇⒶ और साहेबांनी ⓉⓊⓈ'), 'इमाम-उज़-ज़मान AS की, बदरुद्दीन बावा RA और साहेबांनी TUS', 'where they are right they stay');
// each to whom they are said of: RA never to Syedna Fakhruddin, TUS to nobody but him, and neither to a Shehzada
for (const [code, asked, wanted] of [
  ['hi', 'सैयदना ताहेर फखरुद्दीन ने सभा को संबोधित किया, और सैयदना खुज़ैमा कुतुबुद्दीन पुरस्कार दिया गया ⓉⓊⓈ.', 'सैयदना ताहेर फखरुद्दीन TUS ने सभा को संबोधित किया, और सैयदना खुज़ैमा कुतुबुद्दीन पुरस्कार दिया गया.'],
  ['hi', 'सैयदना कुतुबुद्दीन पुरस्कार की शुरुआत सैयदना फखरुद्दीन साहब द्वारा की गई थी ⓇⒶ.', 'सैयदना कुतुबुद्दीन RA पुरस्कार की शुरुआत सैयदना फखरुद्दीन साहब द्वारा की गई थी.'],
  ['hi', 'शहज़ादा डॉ. अज़ीज़ भाईसाहब कुतुबुद्दीन ने अपने भाषण में ⓉⓊⓈ बताया', 'शहज़ादा डॉ. अज़ीज़ भाईसाहब कुतुबुद्दीन ने अपने भाषण में बताया'],
  ['hi', 'शहज़ादा डॉ. अज़ीज़ भाईसाहब कुतुबुद्दीन ने अपने भाषण में ⓇⒶ बताया', 'शहज़ादा डॉ. अज़ीज़ भाईसाहब कुतुबुद्दीन ने अपने भाषण में बताया'],
  ['gu', 'સૈયદના કુતુબુદ્દીન અને સૈયદના ફખરૂદ્દીન ⓇⒶ', 'સૈયદના કુતુબુદ્દીન RA અને સૈયદના ફખરૂદ્દીન'],
  ['ur', 'سیدنا فخر الدین ⓇⒶ اور سیدنا قطب الدین ⓇⒶ', 'سیدنا فخر الدین اور سیدنا قطب الدین RA'],
  ['ur', 'سیدنا طاہر فخر الدین ⓉⓊⓈ نے کہا', 'سیدنا طاہر فخر الدین TUS نے کہا'],
  ['hi', 'सैयदना ताहिर फखरूद्दीन ⓉⓊⓈ ने कहा', 'सैयदना ताहेर फखरुद्दीन TUS ने कहा'],
  ['mr', 'सय्यदना ताहेर फखरुद्दिन ⓉⓊⓈ यांनी', 'सय्यदना ताहेर फखरुद्दिन TUS यांनी'],
  ['hi', 'सैयदना ⓉⓊⓈ ने कुतुबुद्दीन मौला ⓇⒶ की नियत बताई', 'सैयदना TUS ने कुतुबुद्दीन मौला RA की नियत बताई'],
]) same(open(code, asked), wanted, `letters of honour to the right one (${code}): ${wanted}`);
ask('hi', 'Syedna Qutbuddin\u00a0TUS had invited the Governor');
same(open('hi', 'सैयदना कुतुबुद्दीन ⓉⓊⓈ ने राज्यपाल को बुलाया था'), 'सैयदना कुतुबुद्दीन TUS ने राज्यपाल को बुलाया था', 'a story from the time of Syedna Qutbuddin says TUS of him');
ask('ur', 'Syedna Taher Fakhruddin Saheb\u00a0RA');
same(open('ur', 'سیدنا فخر الدین ⓇⒶ نے'), 'سیدنا فخر الدین RA نے', 'the page knows better which letters are somebody’s');
inside.unusual(false);
same(open('ur', 'سیدنا فخر الدین ⓇⒶ نے'), 'سیدنا فخر الدین نے', 'and Google does not');
same(open('mr', 'सय्यदना कुतुबुद्दीनच्या ⓇⒶ इच्छेने'), 'सय्यदना कुतुबुद्दीन RA यांच्या इच्छेने', 'in Marathi before the polite ending');
same(open('mr', 'सय्यदना कुतुबुद्दीनच्या आणि बुरहानुद्दीनची'), 'सय्यदना कुतुबुद्दीन यांच्या आणि बुरहानुद्दीन यांची', 'in Marathi the polite ending for the Syednas');

// 3. God, and the polite form
same(ask('hi', 'All humans are children of God. God’s children.'), 'All humans are the family of Allah. Allah’s creation.', 'God is Allah, and the children of God His family');
same(ask('ur', 'He said that his sister helps him. His Holiness said: “He is his own man.”'), 'They said that their sister helps them. His Holiness said: “They is their own man.”', 'in Urdu he is they');
same(ask('ur', 'his/her family, his or her mentor; if she/he is 12'), 'their family, their mentor; if they is 12', 'and so are he and she');
same(ask('ur', 'Allah loves him who helps His family'), 'Allah loves them who helps His family', 'but not God');
same(ask('gu', 'He said that his sister helps him'), 'He said that his sister helps him', 'the others are polite by themselves');

// 4. clearer English
const pairs = [['Home', 'Home page'], ['Dai', "Da'i", 1], ['the office of Dai al-Mutlaq', 'the position of Dai al-Mutlaq', 1], ['1417H (1996) in light of', '1417H (1996). In light of', 1]];
same(ask('hi', ' Home ', pairs), ' Home page ', 'a word by itself');
same(ask('hi', 'Home and school', pairs), 'Home and school', 'which is left alone in a sentence');
same(ask('hi', 'to the office of Dai al-Mutlaq. Each Dai, daily', pairs), "to the position of Da'i al-Mutlaq. Each Da'i, daily", 'one that counts in a sentence too, after what has more words');
same(ask('hi', 'in 1417H (1996) in light of it', pairs), 'in 1417H (1996). In light of it', 'whatever signs are in it');
same(ask('hi', 'It is not "lying down" for him', [['"lying down"', 'accepting it', 1]]), 'It is not accepting it for him', 'one that begins and ends with a mark');
same(ask('hi', 'Her wish', [['wish', 'niyat', 1], ['niyat', 'aim', 1]]).concat(ask('hi', 'Her great wish', [['great wish', 'niyat', 1], ['niyat', 'aim', 1]])), 'Her niyatHer aim', 'and a shorter one counts in what a longer one has put there');
const kept = [["hasbonallaho wa ne'mal wakeel", '', 1]];
const said = ask('hi', "Say “Hasbonallaho wa ne'mal wakeel” often", kept);
check(/^Say “Ⓧ[Ⓐ-Ⓩ]{2}” often$/.test(said), `words without clearer English are a sign for Google (${said})`);
same(inside.answer(said), "Say “Hasbonallaho wa ne'mal wakeel” often", 'and stay as they are');
same(ask('hi', 'Niyaaz and Niyaaz', [['Niyaaz', 'Niyaaz blessed food', 1]]) + ask('hi', 'Niyaaz', [['Niyaaz', 'Niyaaz blessed food', 1]]), 'Niyaaz blessed food and Niyaaz blessed foodNiyaaz blessed food', 'clearer English with the same word in it is put in once, also where that stands by itself');
const counted = [['5 active loan cases', '5 active loans', 1], ['30 for 2,000 per month', '2,000 a month for 30', 1], ['1 lakh', '100,000', 1]];
same(ask('hi', 'Now 7 active loan cases, 45 for 2,500 per month, 1 lakh and 2 lakh', counted), 'Now 7 active loans, 2,500 a month for 45, 100,000 and 2 lakh', 'a number that changes on the page needs no new entry, unless the clearer English is about that number');
same(ask('hi', '7 active loan cases', counted), '7 active loans', 'also by itself');
for (const [from, to, text, wanted] of [
  ['300 families', 'more than 300 families', 'We help 2,000 families', 'We help more than 2,000 families'],
  ['5 lakh meals', 'a total of 5 lakh meals', '1.5 lakh meals', 'a total of 1.5 lakh meals'],
  ['more than 50', '50 or more', 'more than 2,500 loans, more than 1.5k', '2,500 or more loans, more than 1.5k'],
  ['Rs 2,000 per month', '2,000 rupees a month', 'Rs 500 per month', '500 rupees a month'],
  ['between 2,000 and 3,000 rupees', 'from 2,000 to 3,000 rupees', 'between 1,500 and 4,000 rupees', 'from 1,500 to 4,000 rupees'],
  ['10 schools and 10 teachers', '10 teachers in 10 schools', '12 schools and 12 teachers, 12 schools and 30 teachers', '12 teachers in 12 schools, 12 schools and 30 teachers'],
  ['2026 event site', '2026 event website', '2027 event site', '2027 event website'],
  ['54th Dai', '54th Dai, Syedna Taher Fakhruddin,', 'the 48th Dai and the 54th Dai', 'the 48th Dai and the 54th Dai, Syedna Taher Fakhruddin,'],
  ['1 student', 'a single student (1)', '12 student, 1 student, 2.1 student', '12 student, a single student (1), 2.1 student'],
]) same(ask('hi', text, [[from, to, 1]]), wanted, `of ${from} in another number`);
for (const both of [[['Apply', 'Send an application'], ['apply', 'fill in the form', 1]], [['apply', 'fill in the form', 1], ['Apply', 'Send an application']]])
  same(ask('hi', 'Apply', both) + ask('hi', ', or apply here', both), 'Send an application, or fill in the form here', 'an entry for a word by itself, and one for it in sentences');
same(ask('hi', '7 loan cases', [['5 loan cases', '5 loans'], ['5 loan cases', '5 loans', 1]]), '7 loans', 'which may well have a number');
same(ask('hi', 'Camp 2025, Camp 2026, Camp 2027', [['Camp 2025', 'The camp was in 2025', 1], ['Camp 2026', 'The camp is in 2026', 1]]), 'The camp was in 2025, The camp is in 2026, Camp 2027', 'where two entries differ in nothing else, the number is what they are about');
same(ask('hi', "It isn't “so”, it isn’t \"so\"", [['isn’t "so"', 'is otherwise', 1]]), 'It is otherwise, it is otherwise', 'a mark may be a straight one or a curly one');
same(ask('hi', 'Get Involved', [['Get Involved', 'Take part'], ['get involved', 'Join us']]), 'Join us', 'of two for the same words the later one counts');
inside.use('hi', { clearer: [['E 24221 (M)', '', 1]] });
same(inside.answer(inside.question('No. E 24221 (M), 12')), 'No. E 24221 (M), १२', 'a number in words that stay as they are does so too');
const letters = [...'abcdefghijklmnopqrstuvwxyz'];
const unknown = letters.flatMap((a) => letters.map((b) => `Qu${a}${b}x`)).concat('Quaaax', 'Quaabx');
inside.use('hi', { clearer: unknown.map((one) => [one, '', 1]) });
same(inside.answer(inside.question(unknown.join(' '))), unknown.join(' '), 'and where there are more of them than signs the rest is for Google');
inside.another(); // page
same(open('ur', 'اس کا عنوان تھا " '), 'اس کا عنوان تھا "', 'a mark that opens a quotation stays with the link behind it');
same(open('hi', `कॉन्फ्रेंस, 'अच्छे रिश्तों का प्रचार 'में और " सेवा " या "दान "।`), `कॉन्फ्रेंस, 'अच्छे रिश्तों का प्रचार' में और "सेवा" या "दान"।`, 'and one that closes it with the word before it');
same(open('gu', `કહ્યું. "હું અહીં છું, અને અરબીમાં 'મજલિસ' છે. ઝબાન 'અરબી`), `કહ્યું. "હું અહીં છું, અને અરબીમાં 'મજલિસ' છે. ઝબાન 'અરબી`, 'but the next quotation is left alone');
same(open('gu', "ઝ'બાન અને અરબીમાં 'મજલિસ' નામની"), "ઝ'બાન અને અરબીમાં 'મજલિસ' નામની", 'and nothing is moved where the number of marks is uneven');
same(open('ur', 'لفظ "قریب لانا" '), 'لفظ "قریب لانا" ', 'and one that closes it does not');
same(open('mr', "विकसित झाली आहे. ' तकरीब' या शब्दाचा"), "विकसित झाली आहे. 'तकरीब' या शब्दाचा", 'nor is there a space behind it within one piece');
same(open('mr', 'ते म्हणाले "होय " आणि " नाही"'), 'ते म्हणाले "होय" आणि "नाही"', 'which of them opens one is told by their number');
same(open('mr', '" असे ते म्हणाले'), '" असे ते म्हणाले', 'one that a piece begins with may close what the piece before it has opened');
inside.use('hi', { clearer: kept });
same(inside.answer(ask('ur', "Say “Hasbonallaho wa ne'mal wakeel” often", kept)), "Say “\u2066Hasbonallaho wa ne'mal wakeel\u2069” often", 'in Urdu as one piece, with the quotation marks on either side of it');
// words that are not English: the title of a Marathi article
const title = 'महाराष्ट्रात रामबाग, लोकमान्यनगर आदी भागातील कुटुंबांसाठी ज़ाहरा हसनात मज़ार-ए-कुतबी कल्याण केंद्र, नियाझ';
for (const code of Object.keys(known)) {
  const one = ask(code, `Read more on the website: ${title} (archived copy)`);
  check(/^Read more on the website: Ⓧ[Ⓐ-Ⓩ]{2} \(archived copy\)$/.test(one), `${code}: words in other letters are one sign for Google (${one})`);
  same(inside.answer(one).replace(/[\u2066\u2069]/g, ''), `Read more on the website: ${title} (archived copy)`, `${code}: and stay as they are, letter by letter`);
  check(ask(code, title) === ask(code, title), `${code}: the same words have the same sign`);
}
same(inside.answer(ask('ur', 'It says “بسم الله” there')), 'It says “بسم الله” there', 'Arabic words read in the same direction as Urdu');
same(open('gu', 'આપણો અભિગમ, આપણો અભિગમ'), 'અમારો અભિગમ, અમારો અભિગમ', 'wherever it stands');
same(open('ur', 'یہ تھانے میں ہوا، تھانے کے، تھانے میںاور'), 'یہ تھانے شہر میں ہوا، تھانے کے، تھانے میںاور', 'a correction counts up to the end of a word');
same(open('hi', 'Covid-19 और COVID'), 'कोविड-१९ और कोविड', 'and in Hindi');
same(open('hi', 'सद्भाव पुरस्कार की पट्टिका, हारमनी प्राइज़, हार्मनी पुरस्कार के बारे में'), 'हार्मनी प्राइज़ की पट्टिका, हार्मनी प्राइज़, हार्मनी प्राइज़ के बारे में', 'one name for the prize in Hindi');
same(open('mr', 'AMAN च्या, पहिल्या AMAN गटात, AMANDA'), 'अमनच्या, पहिल्या अमन गटात, AMANDA', 'one after the other, in the order of the settings');
same(ask('ur', 'Mohd has two children'), 'ⓂⒹ has two children', 'a name that is cut short');
// a correction counts for whole words, and with endings only where it says so; and never for a name from the list of names
const hasan = (...more) => ({ corrections: [['mr', 'हसन', 'हस्सान', ...more], ['gu', 'તે', 'તેઓ', ...more]] });
same(open('mr', 'झहरा हसनातच्या कामाला मदत करा. हसन राहतो, हसनला', hasan()), 'झहरा हसनातच्या कामाला मदत करा. हस्सान राहतो, हसनला', 'a correction counts for whole words');
same(open('mr', 'झाहरा हसनातच्या कामाला मदत करा. हसन राहतो, हसनला', hasan(1)), 'झहरा हसनातच्या कामाला मदत करा. हस्सान राहतो, हस्सानला', 'with a tick also for those with an ending, but not for the name of somebody else');
same(open('gu', 'તેમણે તેમના પિતા પાસેથી તાલીમ લીધી. તે સ્થાપક છે.', hasan()), 'તેમણે તેમના પિતા પાસેથી તાલીમ લીધી. તેઓ સ્થાપક છે.', 'nor for other words that begin like it');
const thane = { corrections: [['ur', 'تھانے', 'تھانے شہر'], ['hi', 'ताहेर', 'सैयदना ताहेर']] };
same(open('ur', 'تھانے شہر میں، تھانے میں', thane), 'تھانے شہر میں، تھانے شہر میں', 'what is right already stays, also where it has the wrong words in it');
same(open('hi', inside.answer('ताहेर ने कहा'), thane), 'सैयदना ताहेर ने कहा', 'and so it does when it is read twice');
same(open('hi', 'ⓉⓆ कॉन्फ्रेंस, तक़रीब', { names: [['Taqreeb', { hi: 'तक़रीब' }]] }), 'तक़रीब कॉन्फ्रेंस, तक़रीब', 'whoever changes the spelling of a name need not look for old corrections');
same(open('mr', 'हमराहे खैर २०२५ मध्ये, खैर', { names: [['Humrahe Khair 2025', { mr: 'हमराहे खैर २०२५' }]], corrections: [['mr', 'खैर', 'दान']] }), 'हमराहे खैर २०२५ मध्ये, दान', 'nor is one meant for a name with a number');
same(open('hi', 'COVID के "अच्छे" दिन', { corrections: [['hi', 'Covid', 'कोविड'], ['hi', '“अच्छे” दिन', 'भले दिन']] }), 'कोविड के भले दिन', 'small letters or capitals, and one mark or the other are the same');
same(open('hi', 'तकरीब की बैठक', { corrections: [['hi', 'तकरीब की बैठक', 'तकरीब सभा']] }), 'तकरीब सभा', 'a correction may have a name in it');
same(open('ur', 'ہارمنی پرائز', { corrections: [['ur', 'ہارمنی', 'ہارمونی'], ['ur', 'ہارمنی', 'ہم آہنگی']] }), 'ہم آہنگی پرائز', 'of two for the same words the later one counts');
// copied from the page, where all of it has been put right
same(open('mr', 'सय्यदना कुतुबुद्दीनच्या ⓇⒶ रौझाला', { corrections: [['mr', 'कुतुबुद्दीन RA यांच्या रौझाला', 'त्यांच्या रौजाला']] }), 'सय्यदना त्यांच्या रौजाला', 'a correction is found with the polite ending');
same(open('mr', '21 रमजान 1443H रोजी', { corrections: [['mr', 'रमजान १४४३ हिजरी', 'रमझान १४४३ हिजरी']] }), '२१ रमझान १४४३ हिजरी रोजी', 'with a year');
same(open('ur', 'اور نہیں تھا. پھر', { corrections: [['ur', 'نہیں تھا۔', 'نہ تھا۔']] }), 'اور نہ تھا۔ پھر', 'and with its full stop');
same(open('ur', 'اور نہیں تھا. پھر', { corrections: [['ur', 'نہیں تھا.', 'نہ تھا.']] }), 'اور نہ تھا۔ پھر', 'whichever of the two somebody has typed');
// names of short words
const short = { names: [['Dr. Ali', { mr: 'डॉ. अली', gu: 'ડૉ. અલી' }], ['Maulana Ali', { mr: 'मौलाना अली' }], ['Moiz Bhai', { mr: 'मोईज भाई' }], ['Aman Centre', { mr: 'अमन केंद्र' }], ['AI', { gu: 'એ આઈ' }]] };
for (const [code, text] of [['mr', 'आचार्य डॉ. लोकेश मुनी, मुलांना लस दिली जाते, माझे भविष्य, मन केंद्रित करायला शिका'], ['gu', 'આ બધું. અમે અહીં છીએ, અને ડૉ. લોકેશ મુનિને']]) same(open(code, text, short), text, 'a name of short words, or with a vowel by itself, is not found in others');
same(open('mr', 'डॉ. अलीचे आणि आमन केंद्रात', short), 'डॉ. अलीचे आणि अमन केंद्रात', 'but where it stands');
for (const [name, text] of [['मोना बेन', 'त्यांनी मन बनवले'], ['फखरुद्दीन भाई', 'फखरुद्दीन भविष्यात']]) same(open('mr', text, { names: [['Somebody', { mr: name }]] }), text, `nor is ${name}, of few consonants or with one short word`);
// people with letters of honour
const people = { names: [['Syedna', { hi: 'सैयदना', ur: 'سیدنا' }], ['Prophet Ibrahim', { mr: 'प्रेषित इब्राहिम' }], ['Syedna Hatim', { gu: 'સૈયદના હાતિમ' }], ['Syedna Khuzaima Qutbuddin', { mr: 'सय्यदना खुजैमा कुतुबुद्दीन' }], ['Taqreeb', { ur: 'تقریب' }]] };
for (const [code, text, answer, wanted] of [
  ['ur', "Syedna Burhanuddin's family", 'ⓈⓎ برہان الدین کا خاندان ⓇⒶ شہر میں ہے', 'سیدنا برہان الدین RA کا خاندان شہر میں ہے'],
  ['hi', 'next to Syedna Taher Fakhruddin TUS', 'ⓈⓎ ताहेर फखरुद्दीन के बगल में ⓉⓊⓈ', 'सैयदना ताहेर फखरुद्दीन TUS के बगल में'],
  ['mr', 'the story of Prophet Ibrahim AS', 'प्रेषित इब्राहिम ⒶⓈ यांची कथा', 'प्रेषित इब्राहिम AS यांची कथा'],
  ['gu', 'Syedna Hatim RA said', 'સૈયદના હાતિમ ⓇⒶ એ કહ્યું', 'સૈયદના હાતિમ RA એ કહ્યું'],
  ['mr', 'in memory of Syedna Khuzaima Qutbuddin RA', 'Syedna Khuzaima Qutbuddinच्या ⓇⒶ आठवणीत, सय्यदना खुजैमा कुत्बोद्दीनच्या ⓇⒶ आठवणीत', 'सय्यदना खुजैमा कुतुबुद्दीन RA यांच्या आठवणीत, सय्यदना खुजैमा कुतुबुद्दीन RA यांच्या आठवणीत'],
]) {
  inside.use(code, people);
  inside.question(text);
  same(inside.answer(answer), wanted, `whoever has them on the page and is in the list of names keeps them (${code})`);
}
inside.use('ur', people);
inside.question('At Taqreeb in memory of Syedna Qutbuddin RA');
same(inside.answer('سیدنا قطب الدین کی تقریب ⓇⒶ میں سب آئے۔'), 'سیدنا قطب الدین RA کی تقریب میں سب آئے۔', 'but not a name of something else');
same(open('mr', 'सय्यदना ताहेर फखरोद्दीनच्या ⓉⓊⓈ मार्गदर्शनाखाली', { corrections: [['mr', 'फखरोद्दीन', 'फखरुद्दीन', 1]] }), 'सय्यदना ताहेर फखरुद्दीन TUS यांच्या मार्गदर्शनाखाली', 'the polite ending comes after a correction too');
const doctor = { names: [['Dr.', { hi: 'डॉ.', mr: 'डॉ.' }], ['Abdeali', { hi: 'अब्देअली', mr: 'अब्देअली' }]] };
for (const code of ['hi', 'mr']) same(open(code, 'डॉ.अब्देअली आले', doctor), 'डॉ.अब्देअली आले', `two names without a space between them are two (${code})`);
const whole = { names: [['Syedna Taher Fakhruddin TUS', { hi: 'सैयदना ताहेर फखरुद्दीन TUS' }]] };
inside.use('hi', whole);
same(inside.question('Founded by Syedna Taher Fakhruddin TUS in 2025.'), 'Founded by ⓈⓉ ⓉⓊⓈ in 2025.', 'a name may be copied with them');
same(inside.answer('ⓈⓉ ⓉⓊⓈ ने'), 'सैयदना ताहेर फखरुद्दीन TUS ने', 'and has them once');
inside.use('hi', { names: [['Raudat-un-Noor', { hi: 'रौज़त-उन-नूर' }], ['Nu’man', { hi: 'नुमान' }], ['Mazoon', { hi: 'क' }], ['mazoon', { hi: 'माज़ून' }]], clearer: [['Raudat', 'Rauzat', 1]] });
same(inside.answer(inside.question("Raudat-un-Noor; Nu'man; Mazoon")), 'रौज़त-उन-नूर; नुमान; माज़ून', 'a name is known when one of its words has clearer English, and with either mark; and the later one counts');
// clearer English for a word is not meant for a name with this word in it, and nobody else has that name
const opening = { names: [['Iftitah', { hi: 'इफ़्तिताह' }], ['iftitah', { mr: 'इफ्तिताह' }], ['Raudat Tahera', { hi: 'रौज़त ताहेरा', mr: 'रौजत ताहेरा' }], ['Hazrat', { hi: 'हज़रत' }]], clearer: [['Iftitah', 'inauguration', 1], ['Raudat', 'Rauzat', 1], ['Hazrat', 'Home'], ['Iftitah of the school', 'opening of the school', 1]] };
const invitation = 'At home: the inauguration, the Iftitah of Raudat Tahera and a Raudat, the Iftitah of the school';
inside.use('hi', opening);
same(inside.question(invitation), 'At home: the inauguration, the ⒾⒻ of ⓇⓉ and a Rauzat, the opening of the school', 'what is clearer for a word is not meant for a name');
same(inside.question('Hazrat') + inside.question(' Iftitah '), 'ⒽⓏ ⒾⒻ ', 'also by itself');
inside.use('mr', opening);
same(inside.question(invitation), 'At home: the inauguration, the iftitah of Rauzat Tahera and a Rauzat, the opening of the school', 'where it goes there as it is, it has the spelling that Google knows');
same(inside.answer('Rauzat Taheraला, रौझत ताहेराला'), 'रौजत ताहेराला, रौजत ताहेराला', 'and is known by that');
inside.use('gu', { names: [['Rosie’s Place', { gu: 'રોઝીઝ પ્લેસ' }]], clearer: [["Rosie's Place", '', 1]] });
const place = inside.question("At Rosie's Place");
check(/^At Ⓧ[Ⓐ-Ⓩ]{2}$/.test(place), `if it stays as it is in English, it goes there as a sign (${place})`);
same(inside.answer(place.replace('At', 'ખાતે')), 'ખાતે રોઝીઝ પ્લેસ', 'and gets its own spelling');
inside.use('mr', { names: [['Iqra School', { mr: 'इक्रा स्कूल' }]], clearer: [['Iqra', '', 1]] });
check(/^Iqra School and Ⓧ[Ⓐ-Ⓩ]{2}$/.test(inside.question('Iqra School and Iqra')), `but not with a sign in it (${inside.question('Iqra School and Iqra')})`);
same(inside.answer('सय्यदना कुतुबुद्दीन यांच्या इब्राहिम ⓇⒶ'), 'सय्यदना कुतुबुद्दीन RA यांच्या इब्राहिम', 'whoever had letters of honour on another page has them no more');
// the corrections are words, and nothing else
const odd = { names: [['C.A. (India) + Co', { hi: 'सी.ए. $&' }]], corrections: [['hi', 'क(ख)*', '$& [ग]'], ['hi', 'ङ', 'ङ Ⓡ'], ['mr', 'च', 'छ']] };
same(open('hi', 'ⒸⒶ ने क(ख)* और क(ख), ङ, च', odd), 'सी.ए. $& ने $& [ग] और क(ख), ङ , च', 'signs in them mean nothing, and those of another language are not for this one');
inside.use('hi', { ...odd, clearer: [] });
same(inside.question('With C.A. (India) + Co, CXA. India'), 'With ⒸⒶ, CXA. India', 'nor do they in a name');
same(open('hi', '54वें दाई'), 'चौवनवें दाई', 'a number in one is found in any figures');
same(open('mr', 'झहरा हसनातचे केंद्र, जाहीर हसून, झहरा हसन', { names: [['Zahra Hasanaat', { mr: 'ज़ेहरा हसानात' }]] }), 'ज़ेहरा हसानातचे केंद्र, जाहीर हसून, झहरा हसन', 'whoever spells a name in another way has it so in every sentence');
same(open('gu', 'અમન સેન્ટરે, આમન સેન્ટારની', { names: [['Aman Centre', { gu: 'અમન સેન્ટર' }]] }), 'અમન સેન્ટરે, અમન સેન્ટરની', 'with a vowel at its beginning as well');
check(new Set(inside.use('hi', { names: ['Zahra Hasanaat', 'Zainab Hospital', 'Zohra Hall', 'Syedna Ahmed', 'taqreeb', 'Muhammadi Dawakhana'].map((name) => [name, { hi: 'क' }]) }).map(({ sign }) => sign)).size === 6, 'every name has a sign of its own');
check(!inside.use('hi', { names: [['Syedna Ahmed', { hi: 'क' }]] }).some(({ sign }) => sign === 'ⓈⒶ'), 'and none that means something already');
check(new Set(inside.use('hi', { names: Array.from({ length: 60 }, (_, i) => [`Sana ${i}`, { hi: 'क' }]) }).map(({ sign }) => sign)).size === 60, 'however many there are');
check(!inside.use('gu', { names: [['Taqreeb', { hi: 'तकरीब' }], ['', { gu: 'ક' }], ['تقریب', { gu: 'ક' }]] }).length, 'a name that the language has no way of its own to write is for Google');
const many = Array.from({ length: 999 }, (_, i) => [`Number ${i}`, 'A number']);
const final = ask('hi', 'Last of all', [...many, ['Last of all', '']]);
check(/^Ⓧ[Ⓐ-Ⓩ]{2}$/.test(final) && inside.answer(final) === 'Last of all', `the last one of a list as long as it may be has a sign too (${final})`);
check(new Set(site.languages.clearer.map(({ from }) => from)).size === site.languages.clearer.length, 'nothing stands in the settings twice');

// 5. every text of the site, with a translator that changes nothing
const files = ['content/pages', 'content/stories'].flatMap((dir) => fs.readdirSync(dir).map((file) => `${dir}/${file}`));
const texts = files.flatMap((file) => read(file).split(/\n+|(?<=[.!?]) /));
const ours = {
  clearer: site.languages.clearer.map(({ from, to, inside: isInside }) => [from, to, ...(isInside ? [1] : [])]),
  names: site.languages.names.map(({ name, ...own }) => [name, own]),
  corrections: site.languages.corrections.map(({ language, from, to, endings }) => [language, from, to, ...(endings ? [1] : [])]),
};
check(new Set(ours.corrections.map(([code, from]) => `${code} ${from}`)).size === ours.corrections.length && ours.corrections.every(([, from, to]) => from !== to), 'nor is anything put right twice, or for nothing');
for (const code of Object.keys(known)) for (const { name, own, sign } of inside.use(code, ours)) same(inside.answer(sign), own, `${code}: no correction spoils the name ${name}`);
const LETTERS_OF_HONOUR = /\b(?:RA|TUS|AAB|QR|SAW|SA|AS)\b/g;
const SIGNS_OF_HONOUR = /(?<![Ⓐ-Ⓩ])(?:ⓇⒶ|ⓉⓊⓈ|ⒶⒶⒷ|ⓆⓇ|ⓈⒶⓌ|ⓈⒶ|ⒶⓈ)(?![Ⓐ-Ⓩ])/g;
for (const code of Object.keys(known)) {
  inside.use(code, ours);
  for (const text of texts) {
    const asked = inside.question(text);
    const back = inside.answer(asked);
    check(!/[Ⓐ-Ⓩ]/.test(back), `${code}: no sign is left of ${text}`);
    // (clearer English may have some of its own)
    const [was, signs, is] = [text.match(LETTERS_OF_HONOUR), asked.match(SIGNS_OF_HONOUR), back.match(LETTERS_OF_HONOUR)].map((found) => found?.length || 0);
    check(was <= signs && signs === is, `${code}: ${was} times letters of honour, ${signs} for Google and ${is} in the end: ${text}`);
  }
}
const { languages, ...others } = site;
const drawn = ['components', 'components/blocks'].flatMap((dir) => fs.readdirSync(dir).filter((file) => file.endsWith('.tsx')).map((file) => `${dir}/${file}`));
const all = [...files, ...drawn, 'content/settings/home.json', 'public/site.js'].map(read).join('\n').concat(JSON.stringify(others)).replaceAll('\u00a0', ' ').toLowerCase();
for (const { from } of languages.clearer) if (!all.includes(from.replace(/\s+/g, ' ').trim().toLowerCase())) console.log(`  (nowhere on the site any more: "${from}". The list of the languages in the settings can do without it)`);

// 6. words, and nothing else
check(!/innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|DOMParser|srcdoc|setHTML|document\.write|\beval\(|new Function|import\(/.test(source), 'nothing is read as HTML or as a script');
inside.cookie('ur');
const [last, ...before] = cookies.reverse();
same(last, 'googtrans=/en/ur; path=/zahra/; samesite=lax', 'the cookie names the language, for this site only');
check(before.length === 6 && before.every((one) => /^googtrans=; path=\/(zahra\/)?(; domain=(who\.)?site\.test)?; max-age=0$/.test(one)), `what Google had set itself is gone before that:\n       ${before.join('\n       ')}`);
check(/localStorage\.getItem\(LANGUAGE\)/.test(read('public/view.js')) && /\^\[a-z\]\{2,3\}\$/.test(read('public/view.js')), 'what the browser remembered counts only if it looks like a language');

console.log(failures ? `${failures} failed` : `ok: ${Object.keys(known).length} languages, ${texts.length} texts there and back`);
process.exit(failures ? 1 : 0);
