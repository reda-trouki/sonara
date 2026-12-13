/**
 * YouTube links are recognised for metadata only. Sonara never extracts or
 * downloads YouTube audio (against YouTube's terms); instead the video title
 * is used to look for the same song on sources that allow listening/saving.
 */
const YT = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;

export const isYouTubeLink = (text: string): boolean => YT.test(text.trim());

/** Drops "(Official Video)", "[HD]", "ft. …" and similar noise from a video title. */
export function cleanVideoTitle(title: string): string {
  return title
    .replace(/[\[(][^\])]*(official|video|audio|lyrics?|hd|4k|remaster|visuali[sz]er|mv)[^\])]*[\])]/gi, '')
    .replace(/\s+(ft\.?|feat\.?|featuring)\s+.*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Looks up the public title of the video through YouTube's oEmbed endpoint (no key). */
export async function lookupYouTubeTitle(url: string, signal?: AbortSignal): Promise<string | null> {
  const full = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(full)}`, { signal });
  if (!res.ok) return null;
  const data = (await res.json()) as { title?: string; author_name?: string };
  if (!data.title) return null;
  const title = cleanVideoTitle(data.title);
  // "Artist - Title" is already a good query; otherwise add the channel name.
  return title.includes(' - ') || !data.author_name ? title : `${data.author_name.replace(/ - Topic$/i, '')} ${title}`;
}
