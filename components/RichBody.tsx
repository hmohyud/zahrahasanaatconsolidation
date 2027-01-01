/**
 * Draws a page's text inside .page-content: RichText does the plain elements,
 * the files in blocks/ the site's own blocks (lib/blocks.mjs lists them).
 */
import React from 'react';
import RichText, { Around, type Blocks } from './RichText';
import Contents from './Contents';
import { CoverCard, Topics } from './blocks/cards';
import { ButtonRow, ContactCard, TextLink } from './blocks/links';
import { CaptionedPhoto, Carousel, Gallery, MediaText, TextPhoto } from './blocks/photos';
import { Timeline } from './blocks/timeline';
import { Embed, PortalEmbed, VideoFile } from './blocks/video';
import { compose, composeStory, isArabic, isBrief, isDrawn, isOnward, textOf, type Part, type Run } from '../lib/compose';
import { BESIDE_ON_TABLETS, DARK_GROUNDS, drawsGold, MEDALLIONS, MOMENTS } from '../lib/looks.mjs';
import { ornamentFor } from '../lib/ornament';
import { copyOf } from '../lib/picture';
import { anchorOf, cssUrl } from '../lib/url';
import { endsTogether } from '../lib/words';
import type { SiteSettings } from './Layout';

/** Slug ids for headings so in-page anchors like #food work. */
function textOfNode(node: any): string {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOfNode).join('');
  if (typeof node === 'object') {
    // a piece of text
    if (typeof node.text === 'string') return node.text;
    // an element of the tree
    if (node.children) return textOfNode(node.children);
    // a React element: its children, or the piece of the tree RichText was given
    if (node.props) return textOfNode(node.props.children ?? node.props.content);
  }
  return '';
}
const slugId = (children: any): string | undefined => anchorOf(textOfNode(children)) || undefined;

/** A page's own sections, its h2 headings, for the list of contents at the top of a long page */
export const sectionsOf = (content: any): { id: string; title: string }[] =>
  (content?.children || [])
    .filter((n: any) => n?.type === 'h2')
    .map((n: any) => ({ id: slugId(n.children) || '', title: textOfNode(n.children).trim() }))
    .filter((s: any) => s.id);

/** A heading as long as a sentence is set as one, and in italics where it is a quotation */
const isSentence = (words: string) => words.length > 90;

/** Its looks go by its size, screen readers by its place among the headings of the page (lib/compose.ts) */
const heading =
  (Tag: any) =>
  ({ level, children }: any) => {
    const words = textOfNode(children).trim();
    const look = isSentence(words) ? `sentence${/^["“‘«]/.test(words) ? ' sentence--quoted' : ''}` : undefined;
    return (
      <Tag id={slugId(children)} className={look} aria-level={level === +Tag[1] ? undefined : level}>
        {children}
      </Tag>
    );
  };
/** With the look someone chose for the lists of its section, and its columns (lib/compose.ts); in large words it is a plain
 *  list. (role: without bullets some browsers would not call it a list) */
const list = (Tag: any) => ({ look, cols, beside, mark, children }: any) =>
  look ? (
    <Tag className={classes([look !== 'large' && 'list', `list--${look}`, `by-${cols}`, beside && 'list--beside'])} style={{ '--cols': cols } as React.CSSProperties} role="list">
      {children}
    </Tag>
  ) : (
    <Tag className={mark}>{children}</Tag>
  );

const components: Blocks = {
  h1: heading('h1'),
  h2: heading('h2'),
  h3: heading('h3'),
  h4: heading('h4'),
  h5: heading('h5'),
  h6: heading('h6'),
  ol: list('ol'),
  ul: list('ul'),
  li: ({ places, children }: any) => <li style={places && ({ '--places': places } as React.CSSProperties)}>{children}</li>,
  /* Arabic is cursive, so the drop cap on the opening paragraph mangles it —
     ::first-letter detaches the leading letter and it loses its joined form.
     Mark those paragraphs so the CSS can opt them out and set them in the
     display size used for scripture elsewhere on the site. */
  p: (props: any) => {
    if (props?.caption) return <CaptionedPhoto {...props} />;
    const text = textOfNode(props?.children);
    const onward = isOnward({ type: 'p', children: props?.children?.props?.content });
    // bold words that are the whole paragraph are a label, and stay with what it is about (styles/page.css)
    const said = [props?.children?.props?.content ?? []].flat().filter((n: any) => n?.type !== 'text' || n.text?.trim());
    const label = said.length === 1 && said[0].bold && 'label';
    const arabic = isArabic({ text });
    // what the first letter of a text needs to know of itself, if it is a large one (styles/page.css)
    const [first] = said;
    const letter = [/^["“‘'(]*J/.test(text) && 'hangs', /^["“‘']/.test(text) && 'quoted', /^“/.test(text) && 'quoted--wide', first?.italic && /^[VWY]/.test(first.text || '') && 'leans'];
    const mark = classes([arabic ? 'arabic-line' : onward ? 'onward' : classes([props?.mark, ...letter]), label]);
    return <p className={mark || undefined} {...(arabic && { lang: 'ar', dir: 'rtl' })} translate={arabic || props?.verse ? 'no' : undefined} data-year={props?.year} data-day={props?.day}>{props?.children}</p>;
  },
  // pieces that lib/compose.ts sees in the text: a line of a heading, what one says in one breath in a line of Arabic, the thing to do in a list
  line: ({ children }: any) => <span className="line">{children}</span>,
  phrase: ({ children }: any) => <span className="phrase">{children}</span>,
  action: ({ children }: any) => <div className="action">{children}</div>,
  img: TextPhoto,
  a: TextLink,
  MediaText,
  Gallery,
  Carousel,
  Topics,
  Timeline,
  CoverCard,
  Embed,
  VideoFile,
  PortalEmbed,
  ButtonRow,
  ContactCard,
  // Raw HTML in content is never rendered. No page uses it, the editor cannot
  // produce it, and the publish check refuses it; this is the last line of defence.
  html: () => null,
  html_inline: () => null,
};

const classes = (names: any[]) => names.filter(Boolean).join(' ');

/** A paragraph that starts with a large letter doesn't end in a single word: browsers don't see to it themselves there */
const endTied = ([opening, ...others]: any[]) => {
  const last = opening?.children?.[opening.children.length - 1];
  return typeof last?.text === 'string' && opening.type === 'p'
    ? [{ ...opening, children: [...opening.children.slice(0, -1), { ...last, text: endsTogether(last.text, 24) }] }, ...others]
    : [opening, ...others];
};

/** The runs of a part, in its order. The page's opening words start with a large letter */
const Runs = ({ runs, first }: { runs: Run[]; first?: boolean }) => (
  <>
    {runs.map((run, i) =>
      run.look === 'whole' ? (
        <RichText content={run.nodes} key={i} />
      ) : (
        <div
          key={i}
          className={
            /^(cells|cards|videos|titled)$/.test(run.look)
              ? `${run.look} ${run.look}--${run.nodes.length}`
              : `prose prose--${run.look}${first && i === 0 ? ' prose--first' : ''}`
          }
        >
          <RichText content={first && i === 0 ? endTied(run.nodes) : run.nodes} />
        </div>
      ),
    )}
  </>
);

/** A page that opens with a few words, or with contact details, has room beside them on a wide screen: for the list of its
 *  sections, or a drawing */
const opensWithWords = ({ heading, look, runs }: Part) =>
  !heading &&
  !look.text &&
  runs.every((run) => /centre|lead|columns/.test(run.look) || /^(ButtonRow|ContactCard)$/.test(run.nodes[0].name) || run.nodes[0].type === 'blockquote') &&
  !/"type":"img"/.test(JSON.stringify(runs)) &&
  textOf(runs.map((run) => run.nodes)).length < 1100;

const partsOf = (kind: 'page' | 'story', content: any, drawn: boolean): Part[] => (kind === 'story' ? composeStory : compose)(content?.children || [], drawn);
/** A long page has a list of its sections */
const listed = (kind: 'page' | 'story', content: any) => {
  const sections = kind === 'page' ? sectionsOf(content) : [];
  return sections.length > 6 ? sections : null;
};
/** The site editor asks: can a drawing stand beside the first words of this page? */
export function hasRoomForDrawing(kind: 'page' | 'story', content: any): boolean {
  const [first] = partsOf(kind, content, true);
  return !!first && opensWithWords(first) && !listed(kind, content);
}

/** The text of a page or a story. What nobody chose a look for (lib/looks.mjs) is decided here */
export default function RichBody({ content, kind = 'page', doc, site }: { content: any; kind?: 'page' | 'story'; doc?: any; site?: SiteSettings }) {
  const drawn = drawsGold(site?.look);
  const parts = partsOf(kind, content, drawn);
  const sections = listed(kind, content);
  const contents = sections && <Contents sections={sections} />;
  const chosen = doc?.look || {};
  // the medallions over the headings, and the drawing, start from a different one on each page
  let turn = Array.from(String(doc?.title || '')).reduce((n, c) => n + c.charCodeAt(0), 0);
  const overTitle = ornamentFor(kind, doc || {}).replace(/^story-.*/, 'vine');
  const drawings = ['rosette', 'roundel', 'vine', 'keel'].filter((d) => doc?.heroImage || d !== overTitle);
  const drawing = !drawn ? 'none' : chosen.drawing || (kind === 'page' && !isDrawn(parts[0]?.look) ? drawings[turn % drawings.length] : 'none');
  const many = parts.filter((p) => p.heading).length > 1;

  return (
    <Around.Provider value={components}>
      {/* a heading comes first in its section, or its looks go to the list: there the list has a section of its own */}
      {contents && parts[0].heading && <div className="part part--ivory">{contents}</div>}
      {parts.map((part, i) => {
        const { background, image, picture, focus, text, heading = chosen.headings } = part.look;
        const art = part.look.art !== 'none' && part.look.art;
        const opening = i === 0 && (drawing !== 'none' || contents) && opensWithWords(part);
        const title = textOf(part.heading).trim();
        const medal = heading || (isSentence(title) || art ? 'none' : many ? MEDALLIONS[turn++ % MEDALLIONS.length] : 'line');
        const over = site?.look?.gold === 'none' && MEDALLIONS.includes(medal) ? 'line' : medal;
        const ground = background || (image ? 'green' : i % 2 ? 'sand' : 'ivory');
        // on whatever the heading is the first piece of: the part, or the words that stand on one side of it
        const headed = part.heading && ['part--headed', over !== 'none' && (over === 'line' ? 'ruled' : `medal medal--${over}`), isBrief(title) && 'part--brief'];
        const look = [
          'part',
          `part--${ground}`,
          DARK_GROUNDS.includes(ground) && 'on-dark',
          image && 'part--photo',
          art && `art art--${art}`,
          ...(part.beside ? [`part--${text}`, art && BESIDE_ON_TABLETS.includes(art) && 'part--tablet', part.with && `part--with-${part.with}`] : headed || []),
          opening && 'part--opening',
        ];
        const behind = image && ({ '--behind': cssUrl(copyOf(image, picture, 1600)), '--focus': focus || undefined } as React.CSSProperties);
        // the sprig goes round a heading in very large letters: they get smaller for a long line (styles/looks/arabesque.css)
        const longest = art === 'sprig' && ({ '--longest': Math.max(...title.split(' ').map((line) => line.length)) } as React.CSSProperties);
        const words = (
          <>
            {i === 0 && !part.heading && contents}
            {part.heading && <RichText content={[part.heading]} />}
            <Runs runs={part.beside || part.runs} first={i === 0 && !part.heading} />
          </>
        );
        return (
          <div className={classes(look)} style={{ ...behind, ...longest }} data-moment={(art && MOMENTS.includes(art)) || undefined} key={i}>
            {opening ? (
              <>
                <div className="opening-words">
                  <Runs runs={part.runs} first />
                </div>
                {contents || <div className={`opening-art opening-art--${drawing}`} style={{ backgroundImage: cssUrl(`assets/emblems/${drawing}.svg`) }} aria-hidden="true" />}
              </>
            ) : part.beside ? (
              <>
                <div className={classes(['part-words', ...(headed || [])])}>{words}</div>
                <Runs runs={part.runs} />
              </>
            ) : (
              words
            )}
          </div>
        );
      })}
    </Around.Provider>
  );
}
