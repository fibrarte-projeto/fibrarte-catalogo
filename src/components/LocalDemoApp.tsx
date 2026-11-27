import { useEffect, useState } from 'react';
import { App } from '../App';
import type { Product } from '../types';

/** Somente demonstração solicitada para avaliar a grade; nunca grava ou sincroniza. */
export function LocalDemoApp() {
  const enabled = import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === '1';
  const [pieces, setPieces] = useState<Product[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetch('/output/catalog-demo/products.json').then(response => {
      if (!response.ok) throw Error('Demo unavailable');
      return response.json();
    }).then((data: Product[]) => {
      if (!Array.isArray(data) || data.length !== 11 || data.some(piece => !piece.id.startsWith('visual-demo-'))) throw Error('Invalid demo');
      if (active) setPieces(data.map((piece, index) => index % 4 === 3 ? piece : {
        ...piece, artisanId:`visual-demo-author-${index % 3 + 1}`, artisanName:`Artesã demonstrativa ${index % 3 + 1}`
      }));
    }).catch(() => {if (active) setFailed(true);});
    return () => {active = false;};
  }, [enabled]);
  return <App previewPieces={pieces} previewLoading={enabled && !failed && !pieces.length} previewFailed={failed} />;
}
