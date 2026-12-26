import { useState } from 'react';
import { FINISH, kitFor, type Kit as K } from '../lib/pod.ts';
import type { Design } from '../lib/types.ts';
/** What someone needs on the table. Only opened when asked for. */
export function Kit({ d, printed }: { d?: Design; printed?: boolean }) {
  const [hand, setHand] = useState(!printed), kit: K = hand && d ? kitFor(d) : [['Handy to have', FINISH]];
  return <div className="kit">{printed && d && <div className="chips" role="group" aria-label="Who makes it"><button aria-pressed={!hand} onClick={() => setHand(false)}>The site makes it</button><button aria-pressed={hand} onClick={() => setHand(true)}>I make one by hand</button></div>}
    {!hand && <p>You need nothing to sew or print. The site makes, packs and ships each order.</p>}
    {kit.map(([n, items]) => <section key={n}><h3>{n}</h3><ul>{items.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul></section>)}</div>;
}
