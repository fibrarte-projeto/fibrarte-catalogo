import bananaLeaf from '../assets/banana-leaf-decoration.png';

/** Recurso decorativo compartilhável, sem conteúdo ou interação. */
export function BananaLeafDecoration({variant = 'intro'}: {variant?: 'intro' | 'corner'}) {
  return <div className={`d1-leaf-decoration d1-leaf-decoration-${variant}`} aria-hidden="true">
    <img src={bananaLeaf} alt="" width="1200" height="398" decoding="async" loading={variant === 'corner' ? 'lazy' : 'eager'} />
  </div>;
}
