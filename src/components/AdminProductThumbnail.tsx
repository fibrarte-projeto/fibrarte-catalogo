import { useState } from 'react';
import { ImageOff } from 'lucide-react';
export function AdminProductThumbnail({src, name}: {src: string; name: string}) {
  const [failed, setFailed] = useState('');
  return <div className="a3-thumbnail">{src && failed !== src ? <img src={src} alt={name} loading="lazy" width="72" height="72" onError={() => setFailed(src)} /> : <span role="img" aria-label={`Fotografia indisponível de ${name}`}><ImageOff size={22} aria-hidden="true" /></span>}</div>;
}
