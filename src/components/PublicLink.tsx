import type { AnchorHTMLAttributes, MouseEvent } from 'react';
export function PublicLink({href, navigate, children, ...props}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string; navigate?: (path: string) => void;
}) {
  const click = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!navigate || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); navigate(href);
  };
  return <a {...props} href={href} onClick={click}>{children}</a>;
}
