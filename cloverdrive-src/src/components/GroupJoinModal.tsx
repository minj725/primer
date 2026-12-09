import { useEffect, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';

interface GroupJoinModalProps {
  isOpen: boolean;
  groupName: string;
  defaultName: string;
  /** 이미 다른 그룹에 들어가 있으면 그 그룹 이름 */
  currentGroupName?: string | null;
  busy: boolean;
  error: string;
  onSubmit: (username: string) => void;
}

/** 그룹 링크로 처음 들어왔을 때 이름을 정하는 창. 닫기 없이 이름을 정해야 넘어간다 */
export function GroupJoinModal({
  isOpen,
  groupName,
  defaultName,
  currentGroupName,
  busy,
  error,
  onSubmit,
}: GroupJoinModalProps) {
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    if (isOpen) setName(defaultName);
  }, [isOpen, defaultName]);

  const submit = () => {
    if (!busy && name.trim()) onSubmit(name.trim());
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={() => {}} width={440} purpose="form" padding={0}>
      <div className="rec-modal-shell">
        <div className="rec-modal-header">
          <div className="rec-modal-title-group">
            <Heading level={2} weight="bold">
              {groupName} 그룹으로 들어왔어요
            </Heading>
            <Text type="supporting" size="sm">
              녹음을 올릴 때 쓸 이름을 정해 주세요
            </Text>
          </div>
        </div>
        <div className="rec-modal-body">
          <VStack gap={3}>
            {currentGroupName && currentGroupName !== groupName && (
              <Banner
                status="info"
                title={`지금은 ${currentGroupName} 그룹이에요. 이름을 정하면 ${groupName} 그룹으로 바뀌어요`}
                collapsible={false}
              />
            )}
            {error && <Banner status="error" title={error} collapsible={false} />}
            <div className="rec-field">
              <label className="rec-field-label" htmlFor="rec-join-name">
                이름 (카톡 이름과 같게 적으면 좋아요)
              </label>
              <input
                id="rec-join-name"
                type="text"
                className="rec-native-input"
                value={name}
                maxLength={20}
                autoFocus
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit();
                }}
                placeholder="예: 서민재"
              />
            </div>
            <Text type="supporting" size="sm">
              폰과 컴퓨터에서 같은 이름을 쓰면 같은 사람으로 보여요.
            </Text>
            <HStack justify="end">
              <Button
                variant="primary"
                size="sm"
                isLoading={busy}
                isDisabled={!name.trim()}
                label="시작하기 ↵"
                onClick={submit}
              />
            </HStack>
          </VStack>
        </div>
      </div>
    </Dialog>
  );
}
