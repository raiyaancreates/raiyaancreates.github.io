// Live sync between friends. Supabase Realtime is used only as a message relay: no tables, nothing stored.
// To move it to another project, change these two lines.
const URL = 'wss://tlenldvvdnrumwllwfkl.supabase.co/realtime/v1';
const KEY = 'sb_publishable_EjmqnDg41Gr2MmOUA1Gw4A_KQCFw_YA';

export async function connect(room, me, { onMessage, onPeople, onStatus }) {
  const { RealtimeClient } = await import('../vendor/realtime.js');
  const client = new RealtimeClient(URL, { params: { apikey: KEY } });
  const ch = client.channel(`para-${room}`, { config: { broadcast: { self: false, ack: false }, presence: { key: me } } });
  let up = false, closed = false;
  const seen = () => ch.track({ awake: !document.hidden });
  ch.on('broadcast', { event: 'm' }, ({ payload }) => onMessage(payload));
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState(), people = {};
    for (const id in st) people[id] = { awake: st[id].some((x) => x.awake) };
    onPeople(people);
  });
  ch.subscribe((status) => {
    up = status === 'SUBSCRIBED';
    if (up) seen();
    if (!closed) onStatus(up);
  });
  return {
    send: (m) => { if (up) ch.send({ type: 'broadcast', event: 'm', payload: m }); return up; },
    seen: () => up && seen(),
    close: () => { closed = true; client.removeChannel(ch); client.disconnect(); },
  };
}
