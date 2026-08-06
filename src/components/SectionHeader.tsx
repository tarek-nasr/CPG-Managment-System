import type { ReactNode } from 'react';

interface SectionHeaderProps {
  icon: ReactNode;
  iconClass: 'cis-gold' | 'cis-green' | 'cis-amber';
  title: string;
  caption?: string;
  action?: ReactNode;
}

export function SectionHeader({ icon, iconClass, title, caption, action }: SectionHeaderProps) {
  return (
    <div className="section-title-row">
      <div className="section-title-grp">
        <span className={`cis ${iconClass}`}>{icon}</span>
        <div className="section-title-text">
          <div className="heading">{title}</div>
          {caption && <div className="caption">{caption}</div>}
        </div>
      </div>
      {action}
    </div>
  );
}
