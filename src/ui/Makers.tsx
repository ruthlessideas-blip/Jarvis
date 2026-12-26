import { useState } from 'react';
import data from '../data/makers.json';
export function Makers() {
  const [g, setG] = useState(''), list = data.makers.filter((m) => !g || m.group === g);
  return <main className="page"><header className="head"><h1>Who is best at what</h1></header><p>The big names in merch, printing, blanks and selling: what they are known for, what to watch for, and what this app does in the same spirit. Checked {data.checked}. Much of it is each company describing itself, so confirm terms before you commit.</p>
    <div className="chips" role="group" aria-label="Type">{['', ...new Set(data.makers.map((m) => m.group))].map((x) => <button key={x} aria-pressed={g === x} onClick={() => setG(x)}>{x || 'All'}</button>)}</div>
    <ul className="makers">{list.map((m) => <li key={m.name}><h3><a href={m.url} target="_blank" rel="noopener">{m.name}</a></h3><small>{m.group}</small><p>{m.known}</p>{m.watch && <p><b>Watch:</b> {m.watch}</p>}{m.here && <p><b>In this app:</b> {m.here}</p>}</li>)}</ul>
  </main>;
}
