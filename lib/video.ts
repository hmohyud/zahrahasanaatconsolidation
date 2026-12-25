/** The code of a YouTube video, from its player's address. Any other frame, such as a form, has none. */
export const youtubeId = (url?: string | null): string | undefined => /^https:[/][/]www[.]youtube(?:-nocookie)?[.]com[/]embed[/]([A-Za-z0-9_-]{11})$/.exec(url || '')?.[1];
