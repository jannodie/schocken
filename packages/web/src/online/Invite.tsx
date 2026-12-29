import { useMemo, useState } from 'react';
import { encode } from 'uqr';
import { inviteLink } from './invite.ts';

function QrCode({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const { data, size } = encode(text, { border: 3 });
    return { size, path: data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('') };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="QR-Code zum Beitreten">
      <rect width={size} height={size} fill="white" /><path d={path} fill="black" />
    </svg>
  );
}

/** Andere in den Raum holen: Link teilen oder QR-Code abscannen. */
export function Invite({ code, name }: { code: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState('');
  const [scan, setScan] = useState(false);
  const url = inviteLink(code);
  const share = async () => {
    if (navigator.share) { await navigator.share({ title: `Schocken: ${name}`, url }).catch(() => {}); return; }
    // Ohne https (z. B. im eigenen WLAN) gibt es keine Zwischenablage, dann zeigen wir den Link.
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setLink(url); }
  };
  return (
    <div className="stack">
      <div className="pair">
        <button onClick={() => void share()}>{copied ? 'Link kopiert' : 'Freunde einladen'}</button>
        <button aria-expanded={scan} onClick={() => setScan(!scan)}>{scan ? 'QR-Code zu' : 'QR-Code'}</button>
      </div>
      {link && <input className="field" readOnly aria-label="Einladungslink" value={link} onFocus={(e) => e.target.select()} />}
      {scan && <figure className="qr-card"><QrCode text={url} /><figcaption>Mit der Handykamera scannen<br />oder Code {code} eingeben</figcaption></figure>}
    </div>
  );
}
