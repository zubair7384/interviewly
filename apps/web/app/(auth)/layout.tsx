import { Brand, Icon } from '@/components/icons';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main>
      <div className="split">
        <div className="split-form">
          <Brand />
          {children}
        </div>
        <aside className="split-art">
          <h2 className="display-l" style={{ maxWidth: '12em' }}>Walk into every interview already rehearsed.</h2>
          <ul>
            <li><Icon name="check" />Answers built from your own resume</li>
            <li><Icon name="check" />Hidden from screen sharing on Windows</li>
            <li><Icon name="check" />Audio is never stored</li>
          </ul>
        </aside>
      </div>
    </main>
  );
}
