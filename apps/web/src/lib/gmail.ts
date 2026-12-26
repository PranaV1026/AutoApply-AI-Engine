type Token = { access_token?: string };
type Google = {
  accounts: {
    oauth2: {
      initTokenClient: (x: {
        client_id: string;
        scope: string;
        callback: (r: Token) => void;
        error_callback: () => void;
      }) => { requestAccessToken: () => void };
    };
  };
};
export type Header = { key: string; sender: string; subject: string; received: string };
export async function gmail(clientId: string): Promise<Header[]> {
  const sdk = (window as Window & { google?: Google }).google;
  if (!sdk)
    throw Error('Google sign-in is unavailable. Check browser settings or add an update manually.');
  const token = await new Promise<string>((resolve, reject) => {
    const cancel = () => reject(Error('Gmail access cancelled or unavailable.'));
    sdk.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/gmail.readonly',
        callback: (r) => (r.access_token ? resolve(r.access_token) : cancel()),
        error_callback: cancel,
      })
      .requestAccessToken();
  });
  async function get(path: string) {
    const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages' + path, {
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw Error('Gmail could not load messages. Check permissions and try again.');
    return r.json();
  }
  const query =
    'newer_than:30d -in:sent {subject:application subject:interview subject:assessment subject:recruiter subject:offer subject:hiring}';
  const list = await get('?maxResults=15&q=' + encodeURIComponent(query));
  return Promise.all(
    (list.messages || []).map(async ({ id }: { id: string }) => {
      const m = await get(
        '/' + encodeURIComponent(id) + '?format=metadata&metadataHeaders=From&metadataHeaders=Subject',
      );
      const header = (key: string) =>
        m.payload.headers.find((h: { name: string }) => h.name.toLowerCase() === key)?.value ||
        'Unknown';
      return {
        key: 'gmail-' + id,
        subject: header('subject').slice(0, 400),
        sender: header('from').slice(0, 250),
        received: new Date(+m.internalDate).toISOString(),
      };
    }),
  );
}
