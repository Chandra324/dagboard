// A fetch of files by URL, for the libraries' files the monoserver reads from the assets.

/** A fetch of `files` by URL, which records the URLs it's asked for. */
export function fakeFetch(files: Record<string, unknown>, asked: string[] = []) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    return Object.hasOwn(files, url) ? Response.json(files[url]) : new Response('', { status: 404, statusText: 'Not Found' });
  };
}
