import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { APP_NAME, APP_SUBTITLE } from '../config/app';
import { GroupMenu } from './GroupMenu';
import primerLogo from '../../favicon.png';

interface HeaderProps {
  isAdmin: boolean;
  /** 그룹 링크로 들어온 기기의 이름. 관리자 단추 자리에 보인다 */
  username: string | null;
  onOpenUpload: () => void;
  onOpenAdmin: () => void;
  /** 지금 그룹 이름. 있으면 'a Primer project' 자리에 그룹 메뉴 */
  groupName?: string | null;
  onLeaveGroup?: () => void;
}

export function Header({ isAdmin, username, onOpenUpload, onOpenAdmin, groupName, onLeaveGroup }: HeaderProps) {
  return (
    <header className="rec-header">
      <div className="rec-container rec-header-inner">
        <div className="rec-brand">
          <div className="rec-brand-row">
            {/* Primer 로고를 누르면 Primer 첫 화면(서비스 고르기)으로 간다. 누르는 자리는 로고보다 넓다(::before) */}
            <a className="rec-brand-home" href="/primer/" aria-label="Primer 첫 화면으로" title="Primer 첫 화면">
              <img className="rec-brand-mark" src={primerLogo} alt="" width={30} height={30} />
            </a>
            <Heading level={3} accessibilityLevel={1} weight="bold">
              {APP_NAME}
            </Heading>
            {groupName && onLeaveGroup ? (
              <GroupMenu groupName={groupName} onLeave={onLeaveGroup} />
            ) : (
              <span className="rec-brand-sub">{APP_SUBTITLE}</span>
            )}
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
            label={isAdmin ? '관리자 ON' : username || '관리자'}
            onClick={onOpenAdmin}
          />
        </div>

        {/* Primer 서비스 전환 버튼: 모양과 목록은 저장소 맨 위 primer-nav.js 에서 그린다 */}
        <div className="rec-header-switcher">
          <primer-switcher current="cloverdrive" theme-toggle=""></primer-switcher>
        </div>
      </div>
    </header>
  );
}
