import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { APP_NAME, APP_SUBTITLE } from '../config/app';

interface HeaderProps {
  isAdmin: boolean;
  onOpenUpload: () => void;
  onOpenAdmin: () => void;
}

export function Header({ isAdmin, onOpenUpload, onOpenAdmin }: HeaderProps) {
  return (
    <header className="rec-header">
      <div className="rec-container rec-header-inner">
        <div className="rec-brand">
          <div className="rec-brand-row">
            <span className="rec-brand-mark" aria-hidden="true">
              P_
            </span>
            <Heading level={3} accessibilityLevel={1} weight="bold">
              {APP_NAME}
            </Heading>
            <span className="rec-brand-sub">{APP_SUBTITLE}</span>
          </div>
        </div>

        <div className="rec-header-controls">
          <Button
            variant="primary"
            size="sm"
            label="+ 녹음 올리기"
            tooltip="단축키 Cmd/Ctrl + K"
            onClick={onOpenUpload}
          />
          <Button
            variant="secondary"
            size="sm"
            label={isAdmin ? '관리자 중' : '관리자'}
            onClick={onOpenAdmin}
          />
        </div>
      </div>
    </header>
  );
}
