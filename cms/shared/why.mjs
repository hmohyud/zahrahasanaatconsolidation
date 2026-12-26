/**
 * The checks say what is wrong in a few words (urls.mjs, validate.mjs and
 * format.ts). This is what stands behind the "?" beside them: why it is
 * refused, and what to do about it.
 */
const NOT_FROM_HERE = 'The editor itself does not make this. Reload it. If this is still here, take that part out, or bring back one of the "Earlier versions".';
const TOO_MUCH = 'Move part of it to another page: one with so much in it takes too long to publish.';
const FORMATTING =
  "The website's files cannot hold some of this formatting. Type a letter in the text and take it out again: that stores it afresh, and usually puts it right. If not, look at bold, italic and links near that place, at web addresses that touch other words, at empty table cells, and at list items that hold nothing but another list.";

/** What a message says, and the explanation that belongs to it. The first that fits is used. */
export const WHY = [
  // links (urls.mjs)
  ['has no link', 'Press it on the page, and choose where it leads. Or take it out.'],
  ['not http://', 'What is sent over http can be read and changed on its way to the visitor. Nearly every website answers at https:// as well.'],
  ["an unusual letter in the site's name", 'Letters of other alphabets can look exactly like a to z. That is how other websites are imitated, so only plain letters are accepted.'],
  ['a valid site name', 'It needs a name such as www.example.org: no number in place of it, and no ":8080" after it.'],
  ['like our own address', 'Our own addresses all end in zahrahasanaat.org. One that nearly does is how people are led to a copy of a website.'],
  ["an @ before the site's name", 'What stands before the @ is not where the link goes, although it looks like it. Take it out, with the @.'],
  ['one plain email address', 'One address and nothing else, such as info@zahrahasanaat.org.'],
  ["an email's subject and text", 'After the address, only ?subject=… and &body=… can follow. Anything else could send a copy to somebody the writer does not notice.'],
  ['leads to a program', 'It could harm the computer or phone of whoever opens it.'],
  ['https://, mailto: or tel:', 'That is: a website, an email address or a phone number. For a page of this website, type its name and choose it from the list.'],
  ['no page of this website', 'Type the name of a page and choose it from the list, or write the whole address of another website, such as www.example.org.'],
  ['a valid phone link', 'The number alone, such as +91 22 1234 5678. Codes with * or # are not accepted.'],
  ['must not contain "//"', 'A browser can read what follows it as the name of another website.'],
  ['must not contain ".."', 'It leads out of this website.'],
  ['characters that a link cannot have', "Copy the address again from the browser's own bar. It has no spaces, quotes or < > in it."],
  ['one YouTube video', 'Playlists, channels and live streams are not accepted: whoever owns them can change what they show. Our own two sites are apply.zahrahasanaat.org and contribute.zahrahasanaat.org.'],
  ['uploaded to this site', 'A picture that is kept on another website can be swapped there, and nobody here would notice.'],
  ['a video file of this site', 'Such as assets/video/name.mp4. One that is kept on another website can be swapped there, and nobody here would notice.'],
  ['in its file name', 'Such a name can break the page it is on. Rename the file, and add it again.'],

  // words and pages (validate.mjs)
  ['{ or }', "The website's files read these as orders, not as words. Use round brackets ( ) instead."],
  ['"import" or "export"', "At the beginning of a paragraph the website's files read these as orders, not as words. Begin with a capital letter: Import, Export."],
  ['still says "', 'These words only keep a place. Write your own there, or take that part out.'],
  ['not filled in yet', 'A photo, a link or something else is missing, and nothing would be seen there on the website. Add it, or take that part out.'],
  ['invisible characters', 'They usually come with something that was pasted. Delete the words around that place and type them again.'],
  ['one paragraph', 'Press Enter where a new paragraph can begin.'],
  ['too many line breaks', 'Begin a new paragraph instead of a new line, or move part of it to another page.'],
  ['signs (the limit', TOO_MUCH],
  ['document is too', TOO_MUCH],
  ['uploaded pictures', 'Move some of them to another page.'],
  ['nested too deeply', 'Too many things stand inside one another, such as lists in lists in lists. Move some of them out.'],
  ['damaged', NOT_FROM_HERE],
  ['does not understand', NOT_FROM_HERE],
  ['is not allowed (', NOT_FROM_HERE],

  // what would not come back from the page's file as it is now (format.ts)
  ['once published', FORMATTING],
  ['read back', FORMATTING],
  ['opened in the editor', FORMATTING],
];

/** The explanation of a problem found by one of the checks, or '' when its few words say it all. */
export const whyOf = (problem) => (WHY.find(([says]) => problem.includes(says)) || ['', ''])[1];
