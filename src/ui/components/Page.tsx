import type { ReactNode } from 'react';

interface Props {
  title: string;
  children?: ReactNode;
}

/** A scrollable tab page with a title bar. Only this area scrolls; the shell never does. */
export function Page({ title, children }: Props) {
  return (
    <section className="kg-page">
      <header className="kg-page__header">
        <h1 className="kg-page__title">{title}</h1>
      </header>
      <div className="kg-page__body">{children}</div>
    </section>
  );
}
