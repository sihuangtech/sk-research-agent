import type { AnchorHTMLAttributes } from 'react';
import { openExternal } from '../../api';
import { linkTarget } from '../../state/links';
import { useWorkbench } from '../../state/WorkbenchContext';

/** Links in answers: never followed inside the app window (see `linkTarget`). */
export default function MarkdownLink({
  href,
  children,
}: AnchorHTMLAttributes<HTMLAnchorElement> & { node?: unknown }) {
  const { project, openFile, setError } = useWorkbench();
  const target = linkTarget(href, project?.path);
  if (target.kind === 'none') return <span className="inert-link">{children}</span>;
  const title = target.kind === 'web' ? target.url : target.path;
  return (
    <a
      href={href}
      title={title}
      rel="noreferrer"
      onClick={(event) => {
        event.preventDefault();
        if (target.kind === 'file') openFile(target.path, target.page);
        else void openExternal(target.url).catch(setError);
      }}
    >
      {children}
    </a>
  );
}
