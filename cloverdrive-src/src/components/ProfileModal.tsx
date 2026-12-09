import { useEffect, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import type { DeviceInfo } from '../types/recording';

interface ProfileModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  device: DeviceInfo;
  onRename: (name: string) => Promise<boolean>;
  onOpenAdmin: () => void;
}

/** username 단추를 누르면 뜨는 창: 내 그룹, 이름 바꾸기, 관리자 들어가기 */
export function ProfileModal({ isOpen, onOpenChange, device, onRename, onOpenAdmin }: ProfileModalProps) {
  const [name, setName] = useState(device.username);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ status: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(device.username);
      setMsg(null);
    }
  }, [isOpen, device.username]);

  const save = async () => {
    if (busy || !name.trim() || name.trim() === device.username) return;
    setBusy(true);
    try {
      const ok = await onRename(name.trim());
      setMsg(ok ? { status: 'success', text: '이름을 바꿨어요.' } : { status: 'error', text: '이름을 바꾸지 못했어요.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={420} purpose="form" padding={0}>
      <div className="rec-modal-shell">
        <div className="rec-modal-header">
          <div className="rec-modal-title-group">
            <Heading level={2} weight="bold">
              {device.username}
            </Heading>
            <Text type="supporting" size="sm">
              {device.groupName} 그룹
            </Text>
          </div>
          <button
            type="button"
            className="rec-modal-close"
            aria-label="닫기"
            onClick={() => onOpenChange(false)}
          >
            ✕
          </button>
        </div>
        <div className="rec-modal-body">
          <VStack gap={3}>
            {msg && <Banner status={msg.status} title={msg.text} collapsible={false} />}
            <div className="rec-field">
              <label className="rec-field-label" htmlFor="rec-profile-name">
                이름
              </label>
              <input
                id="rec-profile-name"
                type="text"
                className="rec-native-input"
                value={name}
                maxLength={20}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) void save();
                }}
              />
            </div>
            <Text type="supporting" size="sm">
              {device.groupName} 그룹 녹음과 서민재 녹음이 보여요.
            </Text>
            <HStack gap={2} justify="between" align="center">
              <Button
                variant="ghost"
                size="sm"
                label="관리자"
                onClick={() => {
                  onOpenChange(false);
                  onOpenAdmin();
                }}
              />
              <Button
                variant="primary"
                size="sm"
                isLoading={busy}
                isDisabled={!name.trim() || name.trim() === device.username}
                label="이름 저장"
                onClick={() => void save()}
              />
            </HStack>
          </VStack>
        </div>
      </div>
    </Dialog>
  );
}
